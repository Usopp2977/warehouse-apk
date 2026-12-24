package com.example.warehouse;

import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.util.Base64;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.text.Text;
import com.google.mlkit.vision.text.TextRecognition;
import com.google.mlkit.vision.text.TextRecognizer;
import com.google.mlkit.vision.text.chinese.ChineseTextRecognizerOptions;

/**
 * 在手機裡讀出照片上的字（ML Kit，中文與英數字模型都包在 APK 裡，不需要網路）。
 * 網頁端：Capacitor.Plugins.TextOcr.read({ data: 圖片的 base64 }) → { lines: ["第一行", …] }
 */
@CapacitorPlugin(name = "TextOcr")
public class TextOcrPlugin extends Plugin {

    private TextRecognizer recognizer;

    @PluginMethod
    public void read(PluginCall call) {
        String data = call.getString("data");
        if (data == null || data.isEmpty()) {
            call.reject("no image", "bad_image");
            return;
        }
        try {
            byte[] bytes = Base64.decode(data, Base64.DEFAULT);
            Bitmap bmp = BitmapFactory.decodeByteArray(bytes, 0, bytes.length);
            if (bmp == null) {
                call.reject("cannot decode image", "bad_image");
                return;
            }
            if (recognizer == null) {
                recognizer = TextRecognition.getClient(new ChineseTextRecognizerOptions.Builder().build());
            }
            recognizer
                .process(InputImage.fromBitmap(bmp, 0))
                .addOnSuccessListener(text -> {
                    JSArray lines = new JSArray();
                    for (Text.TextBlock block : text.getTextBlocks()) {
                        for (Text.Line line : block.getLines()) {
                            lines.put(line.getText());
                        }
                    }
                    JSObject result = new JSObject();
                    result.put("lines", lines);
                    call.resolve(result);
                })
                .addOnFailureListener(e -> call.reject("text recognition failed", "ocr_failed", e));
        } catch (OutOfMemoryError | IllegalArgumentException e) {
            call.reject("cannot read image", "bad_image");
        }
    }

    @Override
    protected void handleOnDestroy() {
        if (recognizer != null) {
            recognizer.close();
            recognizer = null;
        }
        super.handleOnDestroy();
    }
}
