package com.mcduffog.beatsplicer;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(AppUpdatePlugin.class); // the in-app "Update app" button
        registerPlugin(FolderPlugin.class); // whole folders on the phone, remembered
        registerPlugin(DriveAuthPlugin.class); // a linked Google Drive folder: Android's own Google sign-in
        super.onCreate(savedInstanceState);
    }
}
