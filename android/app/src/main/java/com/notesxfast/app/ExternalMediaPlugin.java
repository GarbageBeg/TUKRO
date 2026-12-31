package com.notesxfast.app;

import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.media.MediaMetadata;
import android.media.session.MediaController;
import android.media.session.MediaSessionManager;
import android.media.session.PlaybackState;
import android.os.SystemClock;
import android.provider.Settings;
import androidx.core.app.NotificationManagerCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.List;

@CapacitorPlugin(name = "ExternalMedia")
public class ExternalMediaPlugin extends Plugin {

    private MediaSessionManager sessionManager;
    private ComponentName listenerComponent;
    private boolean listenerRegistered = false;

    private final MediaSessionManager.OnActiveSessionsChangedListener sessionsListener =
        controllers -> notifyCurrentSnapshot(controllers);

    @Override
    public void load() {
        sessionManager = (MediaSessionManager) getContext().getSystemService(Context.MEDIA_SESSION_SERVICE);
        listenerComponent = new ComponentName(getContext(), NotesNotificationListenerService.class);
        tryRegisterSessionsListener();
    }

    @Override
    protected void handleOnResume() {
        super.handleOnResume();
        tryRegisterSessionsListener();
        emitCurrentState();
    }

    @Override
    protected void handleOnDestroy() {
        if (sessionManager != null && listenerRegistered) {
            try {
                sessionManager.removeOnActiveSessionsChangedListener(sessionsListener);
            } catch (Exception ignored) {
                // Ignore if already unregistered
            }
            listenerRegistered = false;
        }
        super.handleOnDestroy();
    }

    private boolean isAccessGranted() {
        return NotificationManagerCompat
            .getEnabledListenerPackages(getContext())
            .contains(getContext().getPackageName());
    }

    private void tryRegisterSessionsListener() {
        if (sessionManager == null || listenerComponent == null || listenerRegistered) return;
        if (!isAccessGranted()) return;
        try {
            sessionManager.addOnActiveSessionsChangedListener(sessionsListener, listenerComponent);
            listenerRegistered = true;
        } catch (SecurityException ignored) {
            listenerRegistered = false;
        }
    }

    private MediaController pickPrimaryController(List<MediaController> controllers) {
        if (controllers == null || controllers.isEmpty()) return null;
        String selfPkg = getContext().getPackageName();
        MediaController fallback = null;
        for (MediaController ctrl : controllers) {
            if (ctrl == null || selfPkg.equals(ctrl.getPackageName())) continue;
            if (fallback == null) fallback = ctrl;
            PlaybackState st = ctrl.getPlaybackState();
            if (st != null && st.getState() == PlaybackState.STATE_PLAYING) {
                return ctrl;
            }
        }
        return fallback;
    }

    private MediaController getActiveExternalController() {
        if (sessionManager == null || listenerComponent == null || !isAccessGranted()) {
            return null;
        }
        try {
            List<MediaController> list = sessionManager.getActiveSessions(listenerComponent);
            return pickPrimaryController(list);
        } catch (SecurityException ignored) {
            return null;
        }
    }

    private String resolveAppName(String packageName) {
        if (packageName == null) return "External App";
        try {
            PackageManager pm = getContext().getPackageManager();
            ApplicationInfo info = pm.getApplicationInfo(packageName, 0);
            CharSequence label = pm.getApplicationLabel(info);
            return label != null ? label.toString() : packageName;
        } catch (Exception ignored) {
            return packageName;
        }
    }

    private JSObject toSnapshot(MediaController ctrl) {
        if (ctrl == null) return null;
        MediaMetadata meta = ctrl.getMetadata();
        PlaybackState state = ctrl.getPlaybackState();

        String title = meta != null ? meta.getString(MediaMetadata.METADATA_KEY_TITLE) : null;
        String artist = meta != null ? meta.getString(MediaMetadata.METADATA_KEY_ARTIST) : null;
        long durationMs = meta != null ? meta.getLong(MediaMetadata.METADATA_KEY_DURATION) : 0L;

        boolean isPlaying = state != null && state.getState() == PlaybackState.STATE_PLAYING;
        long posMs = state != null ? state.getPosition() : 0L;
        if (isPlaying && state.getLastPositionUpdateTime() > 0) {
            long delta = SystemClock.elapsedRealtime() - state.getLastPositionUpdateTime();
            if (delta > 0) {
                posMs += (long) (delta * Math.max(0.25f, state.getPlaybackSpeed()));
            }
        }
        if (posMs < 0) posMs = 0L;
        if (durationMs > 0 && posMs > durationMs) posMs = durationMs;

        JSObject snap = new JSObject();
        snap.put("appName", resolveAppName(ctrl.getPackageName()));
        snap.put("title", title != null && !title.isEmpty() ? title : resolveAppName(ctrl.getPackageName()));
        snap.put("artist", artist != null ? artist : "");
        snap.put("isPlaying", isPlaying);
        snap.put("positionSec", posMs / 1000.0);
        snap.put("durationSec", durationMs > 0 ? durationMs / 1000.0 : 0.0);
        return snap;
    }

    private void notifyCurrentSnapshot(List<MediaController> controllers) {
        JSObject payload = new JSObject();
        payload.put("snapshot", toSnapshot(pickPrimaryController(controllers)));
        notifyListeners("mediaState", payload);
    }

    private void emitCurrentState() {
        JSObject payload = new JSObject();
        payload.put("snapshot", toSnapshot(getActiveExternalController()));
        notifyListeners("mediaState", payload);
    }

    @PluginMethod
    public void getState(PluginCall call) {
        JSObject res = new JSObject();
        res.put("snapshot", toSnapshot(getActiveExternalController()));
        call.resolve(res);
    }

    @PluginMethod
    public void play(PluginCall call) {
        MediaController ctrl = getActiveExternalController();
        if (ctrl != null) {
            ctrl.getTransportControls().play();
        }
        call.resolve();
    }

    @PluginMethod
    public void pause(PluginCall call) {
        MediaController ctrl = getActiveExternalController();
        if (ctrl != null) {
            ctrl.getTransportControls().pause();
        }
        call.resolve();
    }

    @PluginMethod
    public void next(PluginCall call) {
        MediaController ctrl = getActiveExternalController();
        if (ctrl != null) {
            ctrl.getTransportControls().skipToNext();
        }
        call.resolve();
    }

    @PluginMethod
    public void previous(PluginCall call) {
        MediaController ctrl = getActiveExternalController();
        if (ctrl != null) {
            ctrl.getTransportControls().skipToPrevious();
        }
        call.resolve();
    }

    @PluginMethod
    public void seekTo(PluginCall call) {
        Double sec = call.getDouble("seconds", 0.0);
        MediaController ctrl = getActiveExternalController();
        if (ctrl != null && sec != null) {
            ctrl.getTransportControls().seekTo(Math.max(0L, (long) (sec * 1000.0)));
        }
        call.resolve();
    }

    @PluginMethod
    public void hasPermission(PluginCall call) {
        JSObject res = new JSObject();
        res.put("granted", isAccessGranted());
        call.resolve(res);
    }

    @PluginMethod
    public void openSettings(PluginCall call) {
        Intent intent = new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getActivity().startActivity(intent);
        call.resolve();
    }
}
