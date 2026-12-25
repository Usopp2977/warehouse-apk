package com.example.warehouse;

import android.Manifest;
import android.content.Intent;
import android.os.Build;
import android.os.Bundle;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.util.ArrayList;

/**
 * 把說的話變成文字。
 * start({ lang, network:false }) 只用手機裡的離線辨識（Android 12 以上才有）；沒有就回 need_network，不會自己連網路。
 * start({ lang, network:true }) 用手機預設的語音服務，聲音可能會送到網路上辨識，網頁端要先問過使用者。
 * 成功：{ texts:[…], where:"phone"|"network" }；說話途中送出 partial 事件 { text }。
 * SpeechRecognizer 的方法都要在主執行緒呼叫。
 */
@CapacitorPlugin(
    name = "SpeechText",
    permissions = { @Permission(alias = "mic", strings = { Manifest.permission.RECORD_AUDIO }) }
)
public class SpeechTextPlugin extends Plugin {

    private SpeechRecognizer recognizer;
    private PluginCall current;

    @PluginMethod
    public void start(PluginCall call) {
        if (getPermissionState("mic") != PermissionState.GRANTED) {
            requestPermissionForAlias("mic", call, "micAnswered");
            return;
        }
        begin(call);
    }

    @PermissionCallback
    private void micAnswered(PluginCall call) {
        if (getPermissionState("mic") == PermissionState.GRANTED) {
            begin(call);
        } else {
            call.reject("microphone not allowed", "no_permission");
        }
    }

    @PluginMethod
    public void stop(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            if (recognizer != null) recognizer.stopListening();
            call.resolve();
        });
    }

    @PluginMethod
    public void cancel(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            finish("cancelled", null, null);
            call.resolve();
        });
    }

    private boolean onDevice() {
        return Build.VERSION.SDK_INT >= Build.VERSION_CODES.S
            && SpeechRecognizer.isOnDeviceRecognitionAvailable(getContext());
    }

    private void begin(PluginCall call) {
        boolean network = Boolean.TRUE.equals(call.getBoolean("network", false));
        getActivity().runOnUiThread(() -> {
            finish("cancelled", null, null); // 前一次還沒結束就先收掉
            try {
                if (!network && !onDevice()) {
                    boolean any = SpeechRecognizer.isRecognitionAvailable(getContext());
                    call.reject("no on-device recognition", any ? "need_network" : "no_service");
                    return;
                }
                if (network && !SpeechRecognizer.isRecognitionAvailable(getContext())) {
                    call.reject("no speech service", "no_service");
                    return;
                }
                if (network || Build.VERSION.SDK_INT < Build.VERSION_CODES.S) {
                    recognizer = SpeechRecognizer.createSpeechRecognizer(getContext());
                } else {
                    recognizer = SpeechRecognizer.createOnDeviceSpeechRecognizer(getContext());
                }
                current = call;
                recognizer.setRecognitionListener(new Listener(call, network));
                Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
                intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
                intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, call.getString("lang", "zh-TW"));
                intent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
                intent.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 5);
                recognizer.startListening(intent);
            } catch (RuntimeException e) {
                current = call;
                finish("failed", null, null);
            }
        });
    }

    /** 收掉辨識器並回覆網頁端。code 是 null 代表成功。只在主執行緒呼叫。 */
    private void finish(String code, ArrayList<String> texts, String where) {
        PluginCall call = current;
        current = null;
        if (recognizer != null) {
            try {
                recognizer.cancel();
                recognizer.destroy();
            } catch (RuntimeException ignored) {
                // 服務已經斷線，不用處理
            }
            recognizer = null;
        }
        if (call == null) return;
        if (code != null) {
            call.reject("speech: " + code, code);
            return;
        }
        JSArray list = new JSArray();
        for (String t : texts) list.put(t);
        JSObject out = new JSObject();
        out.put("texts", list);
        out.put("where", where);
        call.resolve(out);
    }

    private static String codeOf(int error, boolean network) {
        switch (error) {
            case SpeechRecognizer.ERROR_NETWORK:
            case SpeechRecognizer.ERROR_NETWORK_TIMEOUT:
            case SpeechRecognizer.ERROR_SERVER:
                return network ? "network" : "need_network";
            case SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS:
                return "no_permission";
            case SpeechRecognizer.ERROR_NO_MATCH:
                return "no_match";
            case SpeechRecognizer.ERROR_SPEECH_TIMEOUT:
                return "no_speech";
            case SpeechRecognizer.ERROR_RECOGNIZER_BUSY:
                return "busy";
            case 12: // ERROR_LANGUAGE_NOT_SUPPORTED（Android 12 起）
            case 13: // ERROR_LANGUAGE_UNAVAILABLE：手機裡還沒下載中文
                return network ? "lang" : "need_network";
            default:
                return "failed";
        }
    }

    private class Listener implements RecognitionListener {

        private final PluginCall mine;
        private final boolean network;

        Listener(PluginCall mine, boolean network) {
            this.mine = mine;
            this.network = network;
        }

        @Override
        public void onResults(Bundle results) {
            if (current != mine) return;
            ArrayList<String> texts = results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
            if (texts == null || texts.isEmpty()) finish("no_match", null, null);
            else finish(null, texts, network ? "network" : "phone");
        }

        @Override
        public void onPartialResults(Bundle partial) {
            if (current != mine) return;
            ArrayList<String> texts = partial.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
            if (texts == null || texts.isEmpty() || texts.get(0).isEmpty()) return;
            JSObject out = new JSObject();
            out.put("text", texts.get(0));
            notifyListeners("partial", out);
        }

        @Override
        public void onError(int error) {
            if (current == mine) finish(codeOf(error, network), null, null);
        }

        @Override
        public void onReadyForSpeech(Bundle params) {}

        @Override
        public void onBeginningOfSpeech() {}

        @Override
        public void onRmsChanged(float rmsdB) {}

        @Override
        public void onBufferReceived(byte[] buffer) {}

        @Override
        public void onEndOfSpeech() {}

        @Override
        public void onEvent(int eventType, Bundle params) {}
    }

    /** App 退到背景就停止收音 */
    @Override
    protected void handleOnStop() {
        super.handleOnStop();
        finish("cancelled", null, null);
    }

    @Override
    protected void handleOnDestroy() {
        finish("cancelled", null, null);
        super.handleOnDestroy();
    }
}
