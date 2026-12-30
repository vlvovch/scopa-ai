package net.vovchenko.scopaai;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyPermanentlyInvalidatedException;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.KeyStore;
import java.util.Arrays;
import javax.crypto.AEADBadTagException;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import org.json.JSONObject;

/**
 * Keeps the player's LLM API keys encrypted (src/platform/keychain.ts): AES-GCM
 * with a key that the Android Keystore made and never hands out, the encrypted
 * values in preferences of their own, which no backup contains.
 *
 * The web layer tells "nothing saved" (null) from "could not be read" (an
 * error): after an error it writes nothing for that key, so that what is saved
 * survives (src/platform/storage.ts). A value whose key is gone for good can
 * never be read again and therefore counts as nothing: as an error it would
 * keep the player from ever saving a new one.
 */
@CapacitorPlugin(name = "SecureStorage")
public class SecureStoragePlugin extends Plugin {

    private static final String KEYSTORE = "AndroidKeyStore";
    private static final String ALIAS = "scopa-secure-storage";
    private static final String PREFERENCES = "ScopaSecureStorage";
    private static final String CIPHER = "AES/GCM/NoPadding";
    private static final int IV_BYTES = 12;
    private static final int TAG_BITS = 128;

    @PluginMethod
    public void get(PluginCall call) {
        String key = requireKey(call);
        if (key == null) return;
        try {
            String value = read(key);
            JSObject result = new JSObject();
            result.put("value", value == null ? JSONObject.NULL : value);
            call.resolve(result);
        } catch (Exception e) {
            call.reject("Secure storage read failed (" + e.getClass().getSimpleName() + ")", e);
        }
    }

    @PluginMethod
    public void set(PluginCall call) {
        String key = requireKey(call);
        if (key == null) return;
        try {
            String stored;
            try {
                stored = encrypt(call.getString("value", ""), encryptionKey());
            } catch (KeyPermanentlyInvalidatedException e) {
                keyStore().deleteEntry(ALIAS);
                stored = encrypt(call.getString("value", ""), encryptionKey());
            }
            if (!preferences().edit().putString(key, stored).commit()) throw new java.io.IOException("not written");
            call.resolve();
        } catch (Exception e) {
            call.reject("Secure storage write failed (" + e.getClass().getSimpleName() + ")", e);
        }
    }

    @PluginMethod
    public void remove(PluginCall call) {
        String key = requireKey(call);
        if (key == null) return;
        if (!preferences().contains(key) || preferences().edit().remove(key).commit()) {
            call.resolve();
        } else {
            call.reject("Secure storage delete failed");
        }
    }

    private static String requireKey(PluginCall call) {
        String key = call.getString("key");
        if (key == null || key.isEmpty()) {
            call.reject("key is required");
            return null;
        }
        return key;
    }

    private SharedPreferences preferences() {
        return getContext().getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE);
    }

    /** Null when nothing is saved, or nothing that could ever be read again. */
    private String read(String key) throws Exception {
        String stored = preferences().getString(key, null);
        if (stored == null) return null;
        SecretKey secret = (SecretKey) keyStore().getKey(ALIAS, null);
        if (secret == null) return null;
        try {
            byte[] data = Base64.decode(stored, Base64.NO_WRAP);
            Cipher cipher = Cipher.getInstance(CIPHER);
            cipher.init(Cipher.DECRYPT_MODE, secret, new GCMParameterSpec(TAG_BITS, Arrays.copyOf(data, IV_BYTES)));
            return new String(cipher.doFinal(data, IV_BYTES, data.length - IV_BYTES), StandardCharsets.UTF_8);
        } catch (KeyPermanentlyInvalidatedException | AEADBadTagException | IllegalArgumentException e) {
            return null;
        }
    }

    private static String encrypt(String value, SecretKey secret) throws GeneralSecurityException {
        Cipher cipher = Cipher.getInstance(CIPHER);
        cipher.init(Cipher.ENCRYPT_MODE, secret);
        byte[] iv = cipher.getIV();
        byte[] encrypted = cipher.doFinal(value.getBytes(StandardCharsets.UTF_8));
        byte[] data = Arrays.copyOf(iv, iv.length + encrypted.length);
        System.arraycopy(encrypted, 0, data, iv.length, encrypted.length);
        return Base64.encodeToString(data, Base64.NO_WRAP);
    }

    private static KeyStore keyStore() throws Exception {
        KeyStore store = KeyStore.getInstance(KEYSTORE);
        store.load(null);
        return store;
    }

    /** The four API keys are saved at the same moment; only one of them may make the key. */
    private static synchronized SecretKey encryptionKey() throws Exception {
        SecretKey existing = (SecretKey) keyStore().getKey(ALIAS, null);
        if (existing != null) return existing;
        KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, KEYSTORE);
        generator.init(
            new KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .build()
        );
        return generator.generateKey();
    }
}
