package net.vovchenko.scopaai;

import android.content.pm.ApplicationInfo;
import android.os.Build;
import android.os.LocaleList;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.Locale;

/**
 * How this copy was built and where it runs, for the analytics gate
 * (src/analytics/gate.ts), and the language the system chose for the app
 * (src/platform/buildInfo.ts). The Android twin of BuildInfoPlugin.swift.
 */
@CapacitorPlugin(name = "BuildInfo")
public class BuildInfoPlugin extends Plugin {

    /** The languages of the interface, as in res/xml/locales_config.xml. */
    private static final String[] LANGUAGES = { "en", "it" };

    @PluginMethod
    public void get(PluginCall call) {
        boolean debuggable = (getContext().getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0;
        // Gradle says "release", the gate knows Xcode's "Release"
        String type = BuildConfig.BUILD_TYPE;
        JSObject info = new JSObject();
        info.put("configuration", type.substring(0, 1).toUpperCase(Locale.ROOT) + type.substring(1));
        info.put("debug", debuggable || BuildConfig.DEBUG);
        info.put("simulator", isEmulator());
        call.resolve(info);
    }

    @PluginMethod
    public void language(PluginCall call) {
        // The player's order of languages, or the one picked for this app alone (Android 13+)
        LocaleList wanted = LocaleList.getDefault();
        String chosen = "";
        for (int i = 0; i < wanted.size() && chosen.isEmpty(); i++) {
            for (String language : LANGUAGES) {
                if (language.equals(wanted.get(i).getLanguage())) chosen = language;
            }
        }
        JSObject result = new JSObject();
        result.put("language", chosen.isEmpty() ? LANGUAGES[0] : chosen);
        call.resolve(result);
    }

    private static boolean isEmulator() {
        String hardware = Build.HARDWARE.toLowerCase(Locale.ROOT);
        return (
            hardware.contains("ranchu") ||
            hardware.contains("goldfish") ||
            Build.PRODUCT.startsWith("sdk_") ||
            Build.PRODUCT.contains("emulator") ||
            Build.FINGERPRINT.startsWith("generic")
        );
    }
}
