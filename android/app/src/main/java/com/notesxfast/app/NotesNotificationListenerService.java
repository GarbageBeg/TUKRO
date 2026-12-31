package com.notesxfast.app;

import android.service.notification.NotificationListenerService;

/**
 * Required system-bound NotificationListenerService so MediaSessionManager
 * can observe and control external media playback apps (Spotify, YouTube, etc.).
 */
public class NotesNotificationListenerService extends NotificationListenerService {
    @Override
    public void onListenerConnected() {
        super.onListenerConnected();
    }

    @Override
    public void onListenerDisconnected() {
        super.onListenerDisconnected();
    }
}
