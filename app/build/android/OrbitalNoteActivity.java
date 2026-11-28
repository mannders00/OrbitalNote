package com.wails.app;

import android.os.Bundle;
import android.os.Build;
import android.content.res.Configuration;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.LayerDrawable;
import android.view.Gravity;
import android.net.Uri;
import android.view.RoundedCorner;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.graphics.Insets;

/** Keep the editor and its controls clear of Android's system bars and keyboard. */
public class OrbitalNoteActivity extends MainActivity {
    private int tabColor, ribbonColor;
    private static WorkspaceDocuments documents;
    public static void initializeDocuments(MainActivity activity) {
        documents = new WorkspaceDocuments(activity);
    }
    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (documents != null && documents.result(requestCode, resultCode, data)) return;
        super.onActivityResult(requestCode, resultCode, data);
    }
    @Override
    protected void onDestroy() {
        if (documents != null) documents.cancelPicker();
        super.onDestroy();
    }
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        WebView webView = findViewById(R.id.webview);
        webView.getSettings().setSupportZoom(false);
        webView.getSettings().setBuiltInZoomControls(false);
        webView.getSettings().setDisplayZoomControls(false);
        webView.addJavascriptInterface(new AndroidBridge(), "OrbitalNoteAndroid");
        boolean systemDark = (getResources().getConfiguration().uiMode
            & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
        boolean dark = getPreferences(MODE_PRIVATE).getBoolean("dark", systemDark);
        int fallback = dark ? Color.rgb(38, 38, 38) : Color.rgb(238, 238, 238);
        applyTheme(dark, getPreferences(MODE_PRIVATE).getInt("tabColor", fallback),
            getPreferences(MODE_PRIVATE).getInt("ribbonColor", fallback));
        View content = findViewById(android.R.id.content);
        ViewCompat.setOnApplyWindowInsetsListener(content, (view, windowInsets) -> {
            Insets insets = windowInsets.getInsets(
                WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.ime()
                    | WindowInsetsCompat.Type.displayCutout());
            int top = insets.top;
            int bottom = insets.bottom;
            // System bars alone can be smaller than the physical corner radius.
            // Keep full-width controls inside the straight portion of the display.
            if (Build.VERSION.SDK_INT >= 31) {
                WindowInsets nativeInsets = windowInsets.toWindowInsets();
                if (nativeInsets != null) {
                    for (int position : new int[] { RoundedCorner.POSITION_TOP_LEFT, RoundedCorner.POSITION_TOP_RIGHT }) {
                        RoundedCorner corner = nativeInsets.getRoundedCorner(position);
                        if (corner != null) top = Math.max(top, corner.getRadius());
                    }
                    for (int position : new int[] { RoundedCorner.POSITION_BOTTOM_LEFT, RoundedCorner.POSITION_BOTTOM_RIGHT }) {
                        RoundedCorner corner = nativeInsets.getRoundedCorner(position);
                        if (corner != null) bottom = Math.max(bottom, corner.getRadius());
                    }
                }
            }
            if (top != view.getPaddingTop()) paintInsets(view, top);
            view.setPadding(insets.left, top, insets.right, bottom);
            return WindowInsetsCompat.CONSUMED;
        });
        ViewCompat.requestApplyInsets(content);
    }

    private void paintInsets(View content, int top) {
        LayerDrawable bands = new LayerDrawable(new Drawable[]{
            new ColorDrawable(ribbonColor), new ColorDrawable(tabColor)
        });
        bands.setLayerHeight(1, top);
        bands.setLayerGravity(1, Gravity.TOP | Gravity.FILL_HORIZONTAL);
        content.setBackground(bands);
    }

    private void applyTheme(boolean dark, int tab, int ribbon) {
        tabColor = tab;
        ribbonColor = ribbon;
        int color = dark ? Color.rgb(30, 30, 30) : Color.WHITE;
        View content = findViewById(android.R.id.content);
        paintInsets(content, content.getPaddingTop());
        getWindow().getDecorView().setBackgroundColor(ribbon);
        ((WebView) findViewById(R.id.webview)).setBackgroundColor(color);
        getWindow().setStatusBarColor(tab);
        getWindow().setNavigationBarColor(ribbon);
        if (Build.VERSION.SDK_INT >= 29) {
            getWindow().setStatusBarContrastEnforced(false);
            getWindow().setNavigationBarContrastEnforced(false);
        }
        androidx.core.view.WindowInsetsControllerCompat controller =
            WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        controller.setAppearanceLightStatusBars(Color.luminance(tab) > 0.179);
        controller.setAppearanceLightNavigationBars(Color.luminance(ribbon) > 0.179);
    }

    private final class AndroidBridge {
        @JavascriptInterface
        public String openURL(String raw) {
            Uri uri = Uri.parse(raw);
            String scheme = uri.getScheme();
            if (!"http".equalsIgnoreCase(scheme) && !"https".equalsIgnoreCase(scheme)
                    && !"mailto".equalsIgnoreCase(scheme)) {
                return "Unsupported link scheme";
            }
            try {
                startActivity(new Intent(Intent.ACTION_VIEW, uri)
                    .addCategory(Intent.CATEGORY_BROWSABLE));
                return "";
            } catch (ActivityNotFoundException e) {
                return "No app is available to open this link";
            } catch (SecurityException e) {
                return "Android could not open this link";
            }
        }

        @JavascriptInterface
        public void setTheme(boolean dark, int tabRgb, int ribbonRgb) {
            runOnUiThread(() -> {
                int tab = tabRgb | Color.BLACK, ribbon = ribbonRgb | Color.BLACK;
                getPreferences(MODE_PRIVATE).edit().putBoolean("dark", dark)
                    .putInt("tabColor", tab).putInt("ribbonColor", ribbon).apply();
                applyTheme(dark, tab, ribbon);
            });
        }
    }
}
