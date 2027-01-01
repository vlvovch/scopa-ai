package net.vovchenko.scopaai;

import android.content.Context;
import android.os.Vibrator;
import android.view.HapticFeedbackConstants;
import android.view.View;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * What a player feels in the hand. When that is so is the web layer's decision
 * (src/platform/vibration.ts). The touches are the system's own ones: they
 * need no permission, each phone has them tuned to its motor, and they stay
 * away where the player has turned touch feedback off.
 */
@CapacitorPlugin(name = "Vibration")
public class VibrationPlugin extends Plugin {

    @PluginMethod
    public void isAvailable(PluginCall call) {
        Vibrator vibrator = (Vibrator) getContext().getSystemService(Context.VIBRATOR_SERVICE);
        JSObject result = new JSObject();
        result.put("available", vibrator != null && vibrator.hasVibrator());
        call.resolve(result);
    }

    @PluginMethod
    public void feel(PluginCall call) {
        String what = call.getString("what", "card");
        View view = getBridge().getWebView();
        view.post(() -> {
            touch(view, "strong".equals(what));
            if (!"win".equals(what)) return;
            // Two light ones and a strong one
            view.postDelayed(() -> touch(view, false), 130);
            view.postDelayed(() -> touch(view, true), 300);
        });
        call.resolve();
    }

    /** A tick, or the heaviest click the system has. */
    private static void touch(View view, boolean strong) {
        view.performHapticFeedback(strong ? HapticFeedbackConstants.LONG_PRESS : HapticFeedbackConstants.CONTEXT_CLICK);
    }
}
