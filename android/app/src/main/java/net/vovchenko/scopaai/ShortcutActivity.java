package net.vovchenko.scopaai;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;

/**
 * Hands a choice in the menu of the app's icon (src/main/iconMenu) to the
 * app as it runs. Android closes everything in the task such a choice is opened in,
 * which for MainActivity itself would be the game on screen.
 */
public class ShortcutActivity extends Activity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        startActivity(new Intent(Intent.ACTION_VIEW, getIntent().getData(), this, MainActivity.class));
        finish();
    }
}
