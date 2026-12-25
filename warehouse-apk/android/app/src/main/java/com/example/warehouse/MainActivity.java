package com.example.warehouse;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(TextOcrPlugin.class); // 要在 super.onCreate 之前註冊
        registerPlugin(SpeechTextPlugin.class);
        registerPlugin(PhoneOutPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
