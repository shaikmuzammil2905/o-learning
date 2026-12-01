package com.olearning.app;

import android.os.Bundle;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private int topInset = 36;
    private int bottomInset = 48;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        // Ensure status bar and navigation bar icons are dark on light backgrounds
        WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView())
            .setAppearanceLightStatusBars(true);
        WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView())
            .setAppearanceLightNavigationBars(true);

        // Add JavascriptInterface so web app can query real insets anytime
        if (getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().addJavascriptInterface(new InsetsBridge(), "AndroidInsets");
        }

        // Measure native system bars (status bar + navigation bar / gestures)
        ViewCompat.setOnApplyWindowInsetsListener(getWindow().getDecorView(), (v, windowInsets) -> {
            Insets insets = windowInsets.getInsets(
                WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()
            );
            float density = getResources().getDisplayMetrics().density;
            topInset = Math.max(24, Math.round(insets.top / density));
            bottomInset = Math.max(16, Math.round(insets.bottom / density));

            injectCssInsets();
            return windowInsets;
        });
    }

    @Override
    public void onResume() {
        super.onResume();
        injectCssInsets();
    }

    private void injectCssInsets() {
        if (getBridge() != null && getBridge().getWebView() != null) {
            WebView webView = getBridge().getWebView();
            webView.post(() -> {
                String js = "document.documentElement.style.setProperty('--safe-area-inset-top', '" + topInset + "px');" +
                            "document.documentElement.style.setProperty('--safe-area-inset-bottom', '" + bottomInset + "px');";
                webView.evaluateJavascript(js, null);
            });
        }
    }

    public class InsetsBridge {
        @JavascriptInterface
        public int getTop() {
            return topInset;
        }

        @JavascriptInterface
        public int getBottom() {
            return bottomInset;
        }
    }
}

