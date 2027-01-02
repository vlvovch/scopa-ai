package net.vovchenko.scopaai;

import android.content.Intent;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.PluginHandle;

/** Registers the project's own plugins, those that no package brings (as MainViewController.swift does on iOS). */
public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Android repeats the intent of the first launch when it brings back an app
        // it had closed in the background: an invitation from days ago.
        boolean fromHistory = (getIntent().getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0;
        boolean old = savedInstanceState != null || fromHistory;
        boolean answer = !old && PreviousAppPlugin.isAnswer(getIntent());
        if (answer) PreviousAppPlugin.receive(this, getIntent());
        if (old || answer) setIntent(new Intent(Intent.ACTION_MAIN));

        registerPlugin(SecureStoragePlugin.class);
        registerPlugin(BuildInfoPlugin.class);
        registerPlugin(KeepAwakePlugin.class);
        registerPlugin(ReviewPlugin.class);
        registerPlugin(VibrationPlugin.class);
        registerPlugin(OtherAudioPlugin.class);
        registerPlugin(InvitePlugin.class);
        registerPlugin(PreviousAppPlugin.class);
        super.onCreate(savedInstanceState);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        if (!PreviousAppPlugin.isAnswer(intent)) {
            super.onNewIntent(intent);
            return;
        }
        if (!PreviousAppPlugin.receive(this, intent)) return;
        PluginHandle handle = getBridge() == null ? null : getBridge().getPlugin("PreviousApp");
        if (handle != null) ((PreviousAppPlugin) handle.getInstance()).announce();
    }
}
