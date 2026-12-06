package com.englishhero.app;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.util.Log;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import androidx.webkit.WebViewAssetLoader;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.Set;

/**
 * 极简 WebView 外壳：把仓库里的静态网页以 https 源加载，
 * 顺带提供全屏沉浸、常亮、返回键接管、存档导入/导出。
 */
public class MainActivity extends Activity {

    private static final String BASE_URL = "https://appassets.androidplatform.net/assets/www/index.html";
    private static final String TAG = "EnglishHero";
    private static final int REQ_EXPORT = 1001;
    private static final int REQ_IMPORT = 1002;
    private static final int REQ_FILE = 1003;

    private WebView web;
    private String pendingExport;
    private long lastBackAt;
    private ValueCallback<Uri[]> fileCallback;
    private TextToSpeech tts;
    private boolean ttsReady;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // 玩的时候不要息屏
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        web = new WebView(this);
        web.setBackgroundColor(0xFF14121F);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setLongClickable(false);
        web.setOnLongClickListener(v -> true);
        web.setHapticFeedbackEnabled(false);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setTextZoom(100);              // 忽略系统字体放大，避免布局被撑坏
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        s.setMediaPlaybackRequiresUserGesture(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setGeolocationEnabled(false);

        if ((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0) {
            WebView.setWebContentsDebuggingEnabled(true);
        }

        final WebViewAssetLoader loader = new WebViewAssetLoader.Builder()
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();

        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return loader.shouldInterceptRequest(request.getUrl());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                // 只允许加载包内资源，其余导航一律拦下
                return !request.getUrl().toString().startsWith("https://appassets.androidplatform.net/");
            }
        });

        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (fileCallback != null) {
                    fileCallback.onReceiveValue(null);
                }
                fileCallback = callback;
                Intent intent = new Intent(Intent.ACTION_GET_CONTENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType("*/*");
                try {
                    startActivityForResult(intent, REQ_FILE);
                } catch (Exception e) {
                    fileCallback = null;
                    return false;
                }
                return true;
            }
        });

        web.addJavascriptInterface(new Bridge(), "EHNative");
        setContentView(web);
        web.loadUrl(BASE_URL);
        goImmersive();

        // WebView 里没有 window.speechSynthesis，英文朗读交给系统 TTS
        tts = new TextToSpeech(this, status -> {
            ttsReady = false;
            if (status != TextToSpeech.SUCCESS) {
                Log.w(TAG, "TTS init failed, status=" + status);
                return;
            }
            // 找一个英文音色；有的国产引擎只装中文音色，那就退回默认
            Locale best = null;
            try {
                Set<Locale> langs = tts.getAvailableLanguages();
                Log.i(TAG, "TTS languages: " + langs);
                for (Locale l : langs) {
                    if (l == null || l.getLanguage() == null) continue;
                    if (!l.getLanguage().equalsIgnoreCase("en")) continue;
                    if ("US".equalsIgnoreCase(l.getCountry())) { best = l; break; }
                    if (best == null) best = l;
                }
            } catch (Exception e) {
                Log.w(TAG, "TTS languages unavailable: " + e.getMessage());
            }
            Locale target = best != null ? best : Locale.US;
            int r = tts.setLanguage(target);
            Log.i(TAG, "TTS setLanguage(" + target + ") -> " + r);
            if (r == TextToSpeech.LANG_MISSING_DATA || r == TextToSpeech.LANG_NOT_SUPPORTED) {
                if (best != null) {
                    // 有英文音色就一定能读英文
                    ttsReady = true;
                } else {
                    Log.w(TAG, "TTS has no English voice");
                    return;
                }
            } else {
                ttsReady = true;
            }
            tts.setSpeechRate(0.85f);
            tts.setPitch(1.0f);
        });
    }

    @Override
    protected void onDestroy() {
        if (tts != null) {
            tts.stop();
            tts.shutdown();
            tts = null;
        }
        if (web != null) {
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }

    /** 全屏沉浸：隐藏状态栏与导航栏，从边缘滑动可临时唤出 */
    private void goImmersive() {
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController c = getWindow().getInsetsController();
            if (c != null) {
                c.hide(WindowInsets.Type.systemBars());
                c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            }
        } else {
            getWindow().getDecorView().setSystemUiVisibility(
                    View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                            | View.SYSTEM_UI_FLAG_FULLSCREEN
                            | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                            | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                            | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                            | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        }
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) {
            goImmersive();
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        goImmersive();
    }

    /** 返回键先交给网页处理，未处理时再双击退出 */
    @Override
    public void onBackPressed() {
        if (web == null) {
            super.onBackPressed();
            return;
        }
        web.evaluateJavascript("(window.EHBack ? String(window.EHBack()) : 'false')", value -> {
            if ("true".equals(value)) {
                return;
            }
            long now = System.currentTimeMillis();
            if (now - lastBackAt < 2000) {
                finish();
            } else {
                lastBackAt = now;
                toast("再按一次返回键退出");
            }
        });
    }

    private void toast(String msg) {
        runOnUiThread(() -> Toast.makeText(this, msg, Toast.LENGTH_SHORT).show());
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);

        if (requestCode == REQ_FILE) {
            Uri[] result = null;
            if (resultCode == RESULT_OK && data != null && data.getData() != null) {
                result = new Uri[]{data.getData()};
            }
            if (fileCallback != null) {
                fileCallback.onReceiveValue(result);
                fileCallback = null;
            }
            return;
        }

        if (requestCode == REQ_EXPORT) {
            if (resultCode == RESULT_OK && data != null && data.getData() != null && pendingExport != null) {
                try (OutputStream os = getContentResolver().openOutputStream(data.getData())) {
                    os.write(pendingExport.getBytes(StandardCharsets.UTF_8));
                    toast("存档已导出");
                } catch (Exception e) {
                    toast("导出失败：" + e.getMessage());
                }
            }
            pendingExport = null;
            return;
        }

        if (requestCode == REQ_IMPORT) {
            if (resultCode == RESULT_OK && data != null && data.getData() != null) {
                try (InputStream in = getContentResolver().openInputStream(data.getData())) {
                    ByteArrayOutputStream bos = new ByteArrayOutputStream();
                    byte[] buf = new byte[8192];
                    int n;
                    while ((n = in.read(buf)) > 0) {
                        bos.write(buf, 0, n);
                    }
                    String json = bos.toString("UTF-8");
                    web.evaluateJavascript("window.EH_IMPORT && window.EH_IMPORT(" + JSONObject.quote(json) + ")", null);
                } catch (Exception e) {
                    toast("读取文件失败：" + e.getMessage());
                }
            }
            return;
        }
    }

    /** 暴露给网页的原生能力，网页里通过 window.EHNative 判断是否在 APK 内 */
    private class Bridge {

        @JavascriptInterface
        public String platform() {
            return "android";
        }

        @JavascriptInterface
        public void exportText(String filename, String content) {
            runOnUiThread(() -> {
                pendingExport = content;
                Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType("application/json");
                intent.putExtra(Intent.EXTRA_TITLE, filename);
                try {
                    startActivityForResult(intent, REQ_EXPORT);
                } catch (Exception e) {
                    pendingExport = null;
                    toast("无法打开保存对话框");
                }
            });
        }

        @JavascriptInterface
        public void importText() {
            runOnUiThread(() -> {
                Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType("*/*");
                try {
                    startActivityForResult(intent, REQ_IMPORT);
                } catch (Exception e) {
                    toast("无法打开文件选择器");
                }
            });
        }

        @JavascriptInterface
        public void toast(String msg) {
            MainActivity.this.toast(msg);
        }

        /** 英文朗读：优先系统 TTS，失败返回 false 让网页端自己决定怎么处理 */
        @JavascriptInterface
        public boolean speak(String text) {
            if (tts == null || !ttsReady || text == null) return false;
            runOnUiThread(() -> {
                if (tts != null) {
                    tts.stop();
                    tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, "eh");
                }
            });
            return true;
        }

        @JavascriptInterface
        public boolean ttsReady() {
            return ttsReady;
        }
    }
}
