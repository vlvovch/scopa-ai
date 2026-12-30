package net.vovchenko.scopaai;

import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Bundle;
import android.util.Base64;
import android.util.Log;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.SecureRandom;
import java.util.zip.GZIPInputStream;
import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

/**
 * Brings over what the first Android app left behind. That one was playscopa.net in
 * a browser (a Trusted Web Activity), so statistics, settings, API keys and the saved
 * match are the browser's data for that site, which no other app can read. The site
 * itself can: this opens its page public/move-to-app.html in the same browser, and
 * the page answers with playscopa://import/DATA, addressed to this app alone.
 *
 * The data is encrypted with a key made here for this one time. It reaches the page
 * in the fragment of the address, which browsers do not send to servers. A link that
 * anybody else made up does not decrypt, and is refused.
 *
 * JavaScript: src/platform/previousAppStart.ts.
 */
@CapacitorPlugin(name = "PreviousApp")
public class PreviousAppPlugin extends Plugin {

    private static final String PAGE = "https://playscopa.net/move-to-app.html";
    /** As SEAL in the page. */
    private static final String SEAL = "scopa-move-1";
    private static final int IV_BYTES = 12;
    private static final int MAX_BYTES = 32 * 1024 * 1024;
    private static final long VALID_MS = 60 * 60 * 1000;

    /** Written by the first app (androidbrowserhelper), and still there after the update. */
    private static final String FIRST_APP = "TrustedWebActivityLauncherPrefs";
    private static final String FIRST_APP_BROWSER = "KEY_PROVIDER_PACKAGE";

    private static final String PREFS = "ScopaPreviousApp";
    private static final int URL_SAFE = Base64.URL_SAFE | Base64.NO_WRAP | Base64.NO_PADDING;

    /** What came, until JavaScript takes it: the page may have to load first, or once more. */
    private static String arrived;

    /** Whether the intent is the page's answer. It must then not go any further: see receive. */
    static boolean isAnswer(Intent intent) {
        Uri link = intent.getData();
        return link != null && "playscopa".equals(link.getScheme()) && "import".equals(link.getHost());
    }

    /**
     * Keeps the answer for JavaScript. False, and nothing kept, if nothing was asked:
     * any website can open such a link, and must not get as far as disturbing a match.
     */
    static boolean receive(Context context, Intent intent) {
        if (!isAwaited(context.getSharedPreferences(PREFS, Context.MODE_PRIVATE))) return false;
        arrived = intent.getData().getLastPathSegment();
        return true;
    }

    /** An answer is good for an hour after the player asked. */
    private static boolean isAwaited(SharedPreferences prefs) {
        long age = System.currentTimeMillis() - prefs.getLong("since", 0);
        return prefs.contains("key") && age >= 0 && age <= VALID_MS;
    }

    void announce() {
        notifyListeners("arrived", new JSObject());
    }

    @PluginMethod
    public void status(PluginCall call) {
        JSObject result = new JSObject();
        result.put("updated", !getContext().getSharedPreferences(FIRST_APP, Context.MODE_PRIVATE).getAll().isEmpty());
        call.resolve(result);
    }

    @PluginMethod
    public void open(PluginCall call) {
        byte[] key = new byte[32];
        new SecureRandom().nextBytes(key);
        String text = Base64.encodeToString(key, URL_SAFE);
        // On disk at once: Android may close this app while the browser is in front
        prefs().edit().putString("key", text).putLong("since", System.currentTimeMillis()).commit();

        String language = "it".equals(call.getString("language")) ? "it" : "en";
        Intent page = new Intent(Intent.ACTION_VIEW, Uri.parse(PAGE + "#k=" + text + "&l=" + language));
        // A Custom Tab: over the app, and gone when the page calls the app back
        Bundle tab = new Bundle();
        tab.putBinder("android.support.customtabs.extra.SESSION", null);
        tab.putInt("android.support.customtabs.extra.TOOLBAR_COLOR", 0xFF1B5E20);
        page.putExtras(tab);
        // Only the browser that ran the first app has the data
        page.setPackage(getContext().getSharedPreferences(FIRST_APP, Context.MODE_PRIVATE).getString(FIRST_APP_BROWSER, null));
        try {
            getActivity().startActivity(page);
        } catch (ActivityNotFoundException gone) {
            try {
                getActivity().startActivity(page.setPackage(null));
            } catch (ActivityNotFoundException none) {
                call.reject("no browser");
                return;
            }
        }
        call.resolve();
    }

    @PluginMethod
    public void take(PluginCall call) {
        String sealed = arrived;
        arrived = null;
        JSObject result = new JSObject();
        if (sealed != null) {
            try {
                result.put("data", unseal(sealed));
                prefs().edit().clear().apply();
            } catch (GeneralSecurityException | IOException | IllegalArgumentException e) {
                Log.w("PreviousApp", "What arrived could not be read: " + e.getClass().getSimpleName());
                result.put("failed", true);
            }
        }
        call.resolve(result);
    }

    private String unseal(String sealed) throws GeneralSecurityException, IOException {
        if (!isAwaited(prefs())) throw new GeneralSecurityException("nothing was asked for");
        String key = prefs().getString("key", null);
        byte[] bytes = Base64.decode(sealed, URL_SAFE);
        if (bytes.length <= IV_BYTES) throw new GeneralSecurityException("too short");
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(
            Cipher.DECRYPT_MODE,
            new SecretKeySpec(Base64.decode(key, URL_SAFE), "AES"),
            new GCMParameterSpec(128, bytes, 0, IV_BYTES)
        );
        cipher.updateAAD(SEAL.getBytes(StandardCharsets.UTF_8));
        return unzip(cipher.doFinal(bytes, IV_BYTES, bytes.length - IV_BYTES));
    }

    private static String unzip(byte[] packed) throws IOException {
        ByteArrayOutputStream text = new ByteArrayOutputStream();
        byte[] buffer = new byte[16 * 1024];
        try (InputStream in = new GZIPInputStream(new ByteArrayInputStream(packed))) {
            for (int n; (n = in.read(buffer)) > 0; ) {
                text.write(buffer, 0, n);
                if (text.size() > MAX_BYTES) throw new IOException("too much data");
            }
        }
        return new String(text.toByteArray(), StandardCharsets.UTF_8);
    }

    private SharedPreferences prefs() {
        return getContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }
}
