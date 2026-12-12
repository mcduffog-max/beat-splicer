package com.mcduffog.beatsplicer;

import android.app.PendingIntent;
import androidx.activity.result.ActivityResult;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.IntentSenderRequest;
import androidx.activity.result.contract.ActivityResultContracts;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.auth.api.identity.AuthorizationRequest;
import com.google.android.gms.auth.api.identity.AuthorizationResult;
import com.google.android.gms.auth.api.identity.Identity;
import com.google.android.gms.common.api.ApiException;
import com.google.android.gms.common.api.Scope;
import java.util.Collections;

/**
 * Google Drive access for a linked folder. Google refuses its web sign-in inside app web views, so the app asks
 * Android's own Google sign-in (Google Play services) for a short-lived access token with read-only Drive access.
 * Needs an "Android" OAuth client in the person's Google Cloud project for this package and signing key.
 * Also used for YouTube's read-only statistics. authorize({scope, interactive}) resolves {token} (scope may list several,
 * space-separated); with interactive false it never shows a screen and rejects
 * with code NEED_TAP when the person has to agree first.
 */
@CapacitorPlugin(name = "DriveAuth")
public class DriveAuthPlugin extends Plugin {
    private ActivityResultLauncher<IntentSenderRequest> launcher;
    private PluginCall pending;

    @Override
    public void load() {
        // registered while the activity is being created, as Android requires
        launcher = getActivity().registerForActivityResult(new ActivityResultContracts.StartIntentSenderForResult(), this::onResult);
    }

    @PluginMethod
    public void authorize(PluginCall call) {
        String scope = call.getString("scope", "https://www.googleapis.com/auth/drive.readonly");
        boolean interactive = Boolean.TRUE.equals(call.getBoolean("interactive", true));
        java.util.List<Scope> scopes = new java.util.ArrayList<>(); // several scopes, space-separated, as in OAuth (YouTube asks for two)
        for (String sc : scope.trim().split("\\s+")) if (!sc.isEmpty()) scopes.add(new Scope(sc));
        AuthorizationRequest req = AuthorizationRequest.builder().setRequestedScopes(scopes).build();
        Identity.getAuthorizationClient(getActivity()).authorize(req)
            .addOnSuccessListener(r -> {
                if (r.hasResolution()) {
                    if (!interactive) { call.reject("Google needs you to agree first", "NEED_TAP"); return; }
                    PendingIntent pi = r.getPendingIntent();
                    if (pi == null) { call.reject("Google didn't offer a sign-in screen", "ERR"); return; }
                    if (pending != null) pending.reject("Another sign-in started", "CANCELLED");
                    pending = call;
                    try { launcher.launch(new IntentSenderRequest.Builder(pi.getIntentSender()).build()); }
                    catch (Exception e) { pending = null; call.reject(String.valueOf(e.getMessage()), "ERR"); }
                } else done(call, r);
            })
            .addOnFailureListener(e -> call.reject(String.valueOf(e.getMessage()), e instanceof ApiException ? String.valueOf(((ApiException) e).getStatusCode()) : "ERR"));
    }

    private void onResult(ActivityResult res) {
        PluginCall call = pending;
        pending = null;
        if (call == null) return;
        try { done(call, Identity.getAuthorizationClient(getActivity()).getAuthorizationResultFromIntent(res.getData())); }
        catch (ApiException e) { call.reject(String.valueOf(e.getMessage()), String.valueOf(e.getStatusCode())); }
        catch (Exception e) { call.reject("Sign-in was cancelled", "CANCELLED"); }
    }

    private void done(PluginCall call, AuthorizationResult r) {
        String t = r.getAccessToken();
        if (t == null) { call.reject("Google gave no access", "ERR"); return; }
        JSObject o = new JSObject();
        o.put("token", t);
        call.resolve(o);
    }
}
