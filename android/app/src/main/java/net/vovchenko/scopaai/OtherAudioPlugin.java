package net.vovchenko.scopaai;

import android.content.Context;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.media.AudioPlaybackConfiguration;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import androidx.annotation.RequiresApi;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/**
 * Whether the player listens to something of their own: the table music then
 * stays silent (src/platform/otherAudio.ts).
 *
 * Android lists what is playing, but not whose it is. So the list is read when
 * nothing of ours can be in it: before the page is there, and when the app comes
 * back to the screen, without which the page makes no sound (src/hooks/useSound.ts).
 * From then on it is known when those players stop. One that starts while the
 * game is on the screen, from the notification shade say, is noticed at the
 * next return.
 */
@CapacitorPlugin(name = "OtherAudio")
public class OtherAudioPlugin extends Plugin {

    private AudioManager audio;
    private boolean playing = false;
    private Others others;

    @Override
    public void load() {
        audio = (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            others = new Others();
            audio.registerAudioPlaybackCallback(others, new Handler(Looper.getMainLooper()));
        }
        look();
    }

    @PluginMethod
    public void isPlaying(PluginCall call) {
        call.resolve(new JSObject().put("playing", playing));
    }

    @Override
    protected void handleOnStart() {
        look();
    }

    @Override
    protected void handleOnDestroy() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) audio.unregisterAudioPlaybackCallback(others);
    }

    private void look() {
        boolean now;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) now = others.find(audio.getActivePlaybackConfigurations());
        else now = audio.isMusicActive();
        tell(now);
    }

    private void tell(boolean now) {
        if (now == playing) return;
        playing = now;
        notifyListeners("change", new JSObject().put("playing", now));
    }

    /** The players that were there before ours, for as long as they play. */
    @RequiresApi(Build.VERSION_CODES.O)
    private class Others extends AudioManager.AudioPlaybackCallback {

        private final Set<AudioPlaybackConfiguration> players = new HashSet<>();

        boolean find(List<AudioPlaybackConfiguration> active) {
            players.clear();
            for (AudioPlaybackConfiguration player : active) {
                int usage = player.getAudioAttributes().getUsage();
                // Not the click of a key, a notification or the voice of an assistant
                if (usage == AudioAttributes.USAGE_MEDIA || usage == AudioAttributes.USAGE_UNKNOWN) players.add(player);
            }
            return !players.isEmpty();
        }

        @Override
        public void onPlaybackConfigChanged(List<AudioPlaybackConfiguration> active) {
            if (players.isEmpty()) return;
            players.retainAll(new HashSet<>(active));
            if (players.isEmpty()) tell(false);
        }
    }
}
