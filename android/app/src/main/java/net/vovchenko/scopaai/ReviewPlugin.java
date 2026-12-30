package net.vovchenko.scopaai;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.play.core.review.ReviewManager;
import com.google.android.play.core.review.ReviewManagerFactory;

/**
 * Asks Google Play for its rating card. Google decides whether it appears, and
 * does not say; a copy that is not from the store never shows it. When to ask
 * is the web layer's decision (src/platform/review.ts).
 */
@CapacitorPlugin(name = "Review")
public class ReviewPlugin extends Plugin {

    @PluginMethod
    public void request(PluginCall call) {
        ReviewManager manager = ReviewManagerFactory.create(getContext());
        manager
            .requestReviewFlow()
            .addOnCompleteListener((request) -> {
                if (!request.isSuccessful() || getActivity() == null || getActivity().isFinishing()) {
                    answer(call, false);
                    return;
                }
                manager.launchReviewFlow(getActivity(), request.getResult()).addOnCompleteListener((flow) -> answer(call, flow.isSuccessful()));
            });
    }

    private static void answer(PluginCall call, boolean requested) {
        JSObject result = new JSObject();
        result.put("requested", requested);
        call.resolve(result);
    }
}
