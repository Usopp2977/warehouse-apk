package com.example.warehouse;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.util.Base64;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import androidx.activity.result.ActivityResult;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.OutputStream;

/**
 * 列印、存檔、分享。App 裡的 WebView 不會處理網頁的 window.print()、下載和 navigator.share，要由原生這邊做。
 * print({ title, html })、save({ name, mime, data: base64 }) → { saved }、share({ text })
 */
@CapacitorPlugin(name = "PhoneOut")
public class PhoneOutPlugin extends Plugin {

    private WebView printView; // 交給系統列印之前要留著，不然會被回收
    private byte[] pending; // 等使用者選好位置才寫入的內容

    @PluginMethod
    public void print(PluginCall call) {
        String html = call.getString("html", "");
        String title = call.getString("title", "print");
        getActivity().runOnUiThread(() -> {
            try {
                WebView view = new WebView(getActivity());
                view.setWebViewClient(new WebViewClient() {
                    private boolean sent = false;

                    @Override
                    public void onPageFinished(WebView v, String url) {
                        if (sent) return;
                        sent = true;
                        try {
                            PrintManager pm = (PrintManager) getActivity().getSystemService(Context.PRINT_SERVICE);
                            if (pm == null) {
                                call.reject("no print service", "no_print");
                                return;
                            }
                            pm.print(title, v.createPrintDocumentAdapter(title), new PrintAttributes.Builder().build());
                            call.resolve();
                        } catch (RuntimeException e) {
                            call.reject("print failed", "print_failed", e);
                        }
                    }
                });
                printView = view;
                view.loadDataWithBaseURL(null, html, "text/html", "UTF-8", null);
            } catch (RuntimeException e) {
                call.reject("print failed", "print_failed", e);
            }
        });
    }

    @PluginMethod
    public void save(PluginCall call) {
        try {
            pending = Base64.decode(call.getString("data", ""), Base64.DEFAULT);
        } catch (IllegalArgumentException e) {
            call.reject("bad data", "save_failed", e);
            return;
        }
        // 內容不留在 call 裡：App 切到背景時 call 會被存進系統狀態，太大會當掉
        call.getData().remove("data");
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType(call.getString("mime", "application/octet-stream"));
        intent.putExtra(Intent.EXTRA_TITLE, call.getString("name", "file"));
        try {
            startActivityForResult(call, intent, "saveDone");
        } catch (RuntimeException e) {
            call.reject("cannot open file picker", "save_failed", e);
        }
    }

    @ActivityCallback
    private void saveDone(PluginCall call, ActivityResult result) {
        byte[] bytes = pending;
        pending = null;
        if (call == null) return;
        Intent data = result.getData();
        Uri uri = data == null ? null : data.getData();
        JSObject out = new JSObject();
        if (result.getResultCode() != Activity.RESULT_OK || uri == null) {
            out.put("saved", false);
            call.resolve(out);
            return;
        }
        try (OutputStream os = getContext().getContentResolver().openOutputStream(uri, "w")) {
            if (os == null || bytes == null) {
                call.reject("cannot write", "save_failed");
                return;
            }
            os.write(bytes);
            os.flush();
        } catch (Exception e) {
            call.reject("cannot write", "save_failed", e);
            return;
        }
        out.put("saved", true);
        call.resolve(out);
    }

    @PluginMethod
    public void share(PluginCall call) {
        Intent intent = new Intent(Intent.ACTION_SEND);
        intent.setType("text/plain");
        intent.putExtra(Intent.EXTRA_TEXT, call.getString("text", ""));
        try {
            getActivity().startActivity(Intent.createChooser(intent, null));
            call.resolve();
        } catch (RuntimeException e) {
            call.reject("share failed", "share_failed", e);
        }
    }
}
