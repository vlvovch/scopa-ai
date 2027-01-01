package net.vovchenko.scopaai;

import android.content.Intent;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** The system's share sheet with the invitation to an online game (src/platform/invitePlugin.ts). */
@CapacitorPlugin(name = "Invite")
public class InvitePlugin extends Plugin {

    @PluginMethod
    public void share(PluginCall call) {
        String text = call.getString("text");
        String url = call.getString("url");
        if (text == null || url == null) {
            call.reject("text and url are needed");
            return;
        }
        Intent send = new Intent(Intent.ACTION_SEND);
        send.setType("text/plain");
        send.putExtra(Intent.EXTRA_TEXT, text + " " + url);
        getActivity().startActivity(Intent.createChooser(send, null));
        call.resolve();
    }
}
