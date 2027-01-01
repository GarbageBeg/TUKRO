package com.notesxfast.app;

import android.Manifest;
import android.annotation.SuppressLint;
import android.content.ContentResolver;
import android.content.ContentUris;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.provider.MediaStore;
import android.provider.Settings;
import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.core.content.ContextCompat;
import androidx.media3.common.AudioAttributes;
import androidx.media3.common.C;
import androidx.media3.common.MediaItem;
import androidx.media3.common.MediaMetadata;
import androidx.media3.common.PlaybackException;
import androidx.media3.common.Player;
import androidx.media3.exoplayer.DefaultRenderersFactory;
import androidx.media3.exoplayer.ExoPlayer;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.File;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONObject;

@SuppressLint("UnsafeOptInUsageError")
@CapacitorPlugin(
    name = "NotesAudio",
    permissions = {
        @Permission(alias = "audio", strings = { Manifest.permission.READ_MEDIA_AUDIO }),
        @Permission(alias = "storage", strings = { Manifest.permission.READ_EXTERNAL_STORAGE })
    }
)
public class NotesAudioPlugin extends Plugin {

    private ExoPlayer player;
    private PluginCall pendingLoadCall;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final ExecutorService scanExecutor = Executors.newSingleThreadExecutor();
    private boolean tickerRunning = false;
    private final List<String> queueIds = new ArrayList<>();

    private final Runnable progressTicker = new Runnable() {
        @Override
        public void run() {
            if (!tickerRunning || player == null) {
                return;
            }
            emitPlaybackState();
            if (player.isPlaying()) {
                mainHandler.postDelayed(this, 250);
            } else {
                tickerRunning = false;
            }
        }
    };

    private String getRequiredAudioPermissionAlias() {
        return Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU ? "audio" : "storage";
    }

    private boolean hasAudioStoragePermission() {
        String perm = Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
            ? Manifest.permission.READ_MEDIA_AUDIO
            : Manifest.permission.READ_EXTERNAL_STORAGE;
        return ContextCompat.checkSelfPermission(getContext(), perm) == PackageManager.PERMISSION_GRANTED;
    }

    private void ensurePlayer() {
        if (player != null) {
            return;
        }
        DefaultRenderersFactory renderersFactory = new DefaultRenderersFactory(getContext())
            .setExtensionRendererMode(DefaultRenderersFactory.EXTENSION_RENDERER_MODE_PREFER);
        player = new ExoPlayer.Builder(getContext(), renderersFactory).build();
        AudioAttributes attrs = new AudioAttributes.Builder()
            .setUsage(C.USAGE_MEDIA)
            .setContentType(C.AUDIO_CONTENT_TYPE_MUSIC)
            .build();
        player.setAudioAttributes(attrs, true);
        player.setHandleAudioBecomingNoisy(true);
        player.setRepeatMode(Player.REPEAT_MODE_ALL);

        player.addListener(new Player.Listener() {
            @Override
            public void onPlaybackStateChanged(int playbackState) {
                if (playbackState == Player.STATE_READY && pendingLoadCall != null) {
                    JSObject res = new JSObject();
                    res.put("durationSec", getDurationSeconds());
                    res.put("index", player.getCurrentMediaItemIndex());
                    res.put("trackId", getCurrentTrackId());
                    pendingLoadCall.resolve(res);
                    pendingLoadCall = null;
                    emitPlaybackState();
                } else if (playbackState == Player.STATE_ENDED) {
                    stopTicker();
                    emitPlaybackState();
                    notifyListeners("ended", new JSObject());
                }
            }

            @Override
            public void onMediaItemTransition(@Nullable MediaItem mediaItem, int reason) {
                JSObject payload = new JSObject();
                int idx = player != null ? player.getCurrentMediaItemIndex() : -1;
                String trackId = mediaItem != null && mediaItem.mediaId != null && !mediaItem.mediaId.isEmpty()
                    ? mediaItem.mediaId
                    : getTrackIdAt(idx);
                payload.put("trackId", trackId);
                payload.put("index", idx);
                payload.put("durationSec", getDurationSeconds());
                payload.put("positionSec", getPositionSeconds());
                payload.put("isPlaying", player != null && player.isPlaying());
                payload.put("reason", reason);
                notifyListeners("trackChanged", payload);
                emitPlaybackState();
            }

            @Override
            public void onIsPlayingChanged(boolean isPlaying) {
                emitPlaybackState();
                if (isPlaying) {
                    startTicker();
                } else {
                    stopTicker();
                }
            }

            @Override
            public void onPlayerError(@NonNull PlaybackException error) {
                stopTicker();
                String message = error.getMessage() != null
                    ? error.getMessage()
                    : "Native Media3 audio playback failed.";
                if (pendingLoadCall != null) {
                    pendingLoadCall.reject(message);
                    pendingLoadCall = null;
                }
                JSObject err = new JSObject();
                err.put("message", message);
                notifyListeners("error", err);
            }
        });
    }

    private String getTrackIdAt(int index) {
        if (index >= 0 && index < queueIds.size()) {
            return queueIds.get(index);
        }
        return "";
    }

    private String getCurrentTrackId() {
        if (player == null) return "";
        MediaItem cur = player.getCurrentMediaItem();
        if (cur != null && cur.mediaId != null && !cur.mediaId.isEmpty()) {
            return cur.mediaId;
        }
        return getTrackIdAt(player.getCurrentMediaItemIndex());
    }

    private double getDurationSeconds() {
        if (player == null) return 0.0;
        long ms = player.getDuration();
        if (ms == C.TIME_UNSET || ms < 0) return 0.0;
        return ms / 1000.0;
    }

    private double getPositionSeconds() {
        if (player == null) return 0.0;
        long ms = player.getCurrentPosition();
        if (ms < 0) return 0.0;
        return ms / 1000.0;
    }

    private void emitPlaybackState() {
        if (player == null) return;
        JSObject payload = new JSObject();
        payload.put("isPlaying", player.isPlaying());
        payload.put("positionSec", getPositionSeconds());
        payload.put("durationSec", getDurationSeconds());
        payload.put("trackId", getCurrentTrackId());
        payload.put("index", player.getCurrentMediaItemIndex());
        notifyListeners("playbackState", payload);
    }

    private void startTicker() {
        if (tickerRunning) return;
        tickerRunning = true;
        mainHandler.removeCallbacks(progressTicker);
        mainHandler.post(progressTicker);
    }

    private void stopTicker() {
        tickerRunning = false;
        mainHandler.removeCallbacks(progressTicker);
    }

    private void resolvePendingLoadWithZero() {
        if (pendingLoadCall != null) {
            JSObject prev = new JSObject();
            prev.put("durationSec", 0.0);
            prev.put("index", -1);
            prev.put("trackId", "");
            pendingLoadCall.resolve(prev);
            pendingLoadCall = null;
        }
    }

    @PluginMethod
    public void checkAudioPermission(PluginCall call) {
        JSObject res = new JSObject();
        res.put("granted", hasAudioStoragePermission());
        call.resolve(res);
    }

    @PluginMethod
    public void requestAudioPermission(PluginCall call) {
        if (hasAudioStoragePermission()) {
            JSObject res = new JSObject();
            res.put("granted", true);
            call.resolve(res);
            return;
        }
        requestPermissionForAlias(getRequiredAudioPermissionAlias(), call, "audioPermissionCallback");
    }

    @PermissionCallback
    private void audioPermissionCallback(PluginCall call) {
        String alias = getRequiredAudioPermissionAlias();
        boolean granted = getPermissionState(alias) == PermissionState.GRANTED || hasAudioStoragePermission();
        JSObject res = new JSObject();
        res.put("granted", granted);
        call.resolve(res);
    }

    @PluginMethod
    public void openAppSettings(PluginCall call) {
        Intent intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
        intent.setData(Uri.fromParts("package", getContext().getPackageName(), null));
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getActivity().startActivity(intent);
        call.resolve();
    }

    @PluginMethod
    public void scanDeviceMusic(PluginCall call) {
        if (!hasAudioStoragePermission()) {
            call.reject("PERMISSION_DENIED");
            return;
        }
        scanExecutor.execute(() -> {
            JSArray tracks = new JSArray();
            ContentResolver resolver = getContext().getContentResolver();
            Uri collection = MediaStore.Audio.Media.EXTERNAL_CONTENT_URI;

            List<String> proj = new ArrayList<>();
            proj.add(MediaStore.Audio.Media._ID);
            proj.add(MediaStore.Audio.Media.TITLE);
            proj.add(MediaStore.Audio.Media.ARTIST);
            proj.add(MediaStore.Audio.Media.ALBUM);
            proj.add(MediaStore.Audio.Media.ALBUM_ID);
            proj.add(MediaStore.Audio.Media.DURATION);
            proj.add(MediaStore.Audio.Media.MIME_TYPE);
            proj.add(MediaStore.Audio.Media.DISPLAY_NAME);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                proj.add(MediaStore.Audio.Media.RELATIVE_PATH);
                proj.add(MediaStore.Audio.Media.BUCKET_DISPLAY_NAME);
            } else {
                proj.add(MediaStore.Audio.Media.DATA);
            }

            String selection = MediaStore.Audio.Media.IS_MUSIC + " != 0";
            String sortOrder = MediaStore.Audio.Media.TITLE + " COLLATE NOCASE ASC";

            try (Cursor cursor = resolver.query(
                collection,
                proj.toArray(new String[0]),
                selection,
                null,
                sortOrder
            )) {
                if (cursor != null) {
                    int idCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media._ID);
                    int titleCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.TITLE);
                    int artistCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.ARTIST);
                    int albumCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.ALBUM);
                    int albumIdCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.ALBUM_ID);
                    int durCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.DURATION);
                    int mimeCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.MIME_TYPE);
                    int nameCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.DISPLAY_NAME);
                    int relCol = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q
                        ? cursor.getColumnIndex(MediaStore.Audio.Media.RELATIVE_PATH)
                        : -1;
                    int bucketCol = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q
                        ? cursor.getColumnIndex(MediaStore.Audio.Media.BUCKET_DISPLAY_NAME)
                        : -1;
                    int dataCol = Build.VERSION.SDK_INT < Build.VERSION_CODES.Q
                        ? cursor.getColumnIndex(MediaStore.Audio.Media.DATA)
                        : -1;

                    Uri albumArtBase = Uri.parse("content://media/external/audio/albumart");

                    while (cursor.moveToNext()) {
                        long mediaId = cursor.getLong(idCol);
                        long durMs = cursor.getLong(durCol);
                        if (durMs > 0 && durMs < 1500) continue; // skip notification chimes

                        String fileName = cursor.getString(nameCol);
                        String title = cursor.getString(titleCol);
                        if (title == null || title.trim().isEmpty()) {
                            title = fileName != null ? fileName.replaceFirst("\\.[^.]+$", "") : "Untitled";
                        }
                        String artist = cursor.getString(artistCol);
                        if (artist == null || artist.trim().isEmpty() || "<unknown>".equalsIgnoreCase(artist)) {
                            artist = "Unknown Artist";
                        }
                        String album = cursor.getString(albumCol);
                        if (album != null && "<unknown>".equalsIgnoreCase(album)) {
                            album = "";
                        }
                        long albumId = cursor.getLong(albumIdCol);
                        String mimeType = cursor.getString(mimeCol);
                        String relPath = "";
                        String folder = "Music";

                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                            if (relCol >= 0) {
                                String rp = cursor.getString(relCol);
                                relPath = rp != null ? rp : "";
                            }
                            if (bucketCol >= 0) {
                                String b = cursor.getString(bucketCol);
                                if (b != null && !b.trim().isEmpty()) {
                                    folder = b.trim();
                                } else if (!relPath.isEmpty()) {
                                    String cleaned = relPath.endsWith("/")
                                        ? relPath.substring(0, relPath.length() - 1)
                                        : relPath;
                                    int slash = cleaned.lastIndexOf('/');
                                    folder = slash >= 0 ? cleaned.substring(slash + 1) : cleaned;
                                }
                            }
                        } else if (dataCol >= 0) {
                            String fullPath = cursor.getString(dataCol);
                            if (fullPath != null) {
                                relPath = fullPath;
                                File parent = new File(fullPath).getParentFile();
                                if (parent != null && parent.getName() != null && !parent.getName().isEmpty()) {
                                    folder = parent.getName();
                                }
                            }
                        }

                        Uri contentUri = ContentUris.withAppendedId(collection, mediaId);
                        Uri artUri = albumId > 0 ? ContentUris.withAppendedId(albumArtBase, albumId) : null;

                        JSObject obj = new JSObject();
                        obj.put("id", "ms-" + mediaId);
                        obj.put("mediaStoreId", mediaId);
                        obj.put("title", title.trim());
                        obj.put("artist", artist.trim());
                        obj.put("album", album != null ? album.trim() : "");
                        obj.put("folder", folder);
                        obj.put("fileName", fileName != null ? fileName : title);
                        obj.put("relativePath", relPath);
                        obj.put("mimeType", mimeType != null ? mimeType : "audio/*");
                        obj.put("contentUri", contentUri.toString());
                        obj.put("artUrl", artUri != null ? artUri.toString() : "");
                        obj.put("durationSec", durMs > 0 ? durMs / 1000.0 : 0.0);
                        tracks.put(obj);
                    }
                }
                JSObject result = new JSObject();
                result.put("tracks", tracks);
                mainHandler.post(() -> call.resolve(result));
            } catch (Exception ex) {
                String msg = ex.getMessage() != null ? ex.getMessage() : "Failed to scan device music.";
                mainHandler.post(() -> call.reject(msg));
            }
        });
    }

    @PluginMethod
    public void setQueue(PluginCall call) {
        JSArray rawItems = call.getArray("items");
        if (rawItems == null || rawItems.length() == 0) {
            call.reject("Queue is empty.");
            return;
        }
        int requestedIndex = call.getInt("startIndex", 0);
        boolean autoPlay = Boolean.TRUE.equals(call.getBoolean("autoPlay", false));
        Double volDouble = call.getDouble("volume", 1.0);
        float volume = volDouble != null ? Math.max(0f, Math.min(1f, volDouble.floatValue())) : 1.0f;
        Double startPosDouble = call.getDouble("startPositionSec", 0.0);
        long startPosMs = startPosDouble != null && startPosDouble > 0 ? (long) (startPosDouble * 1000.0) : 0L;

        List<MediaItem> mediaItems = new ArrayList<>();
        List<String> ids = new ArrayList<>();
        try {
            for (int i = 0; i < rawItems.length(); i++) {
                JSONObject itemObj = rawItems.getJSONObject(i);
                String id = itemObj.optString("id", "");
                String uriStr = itemObj.optString("uri", "");
                if (uriStr.isEmpty()) continue;
                String title = itemObj.optString("title", "");
                String artist = itemObj.optString("artist", "");
                String album = itemObj.optString("album", "NOTESxFAST");

                MediaMetadata metadata = new MediaMetadata.Builder()
                    .setTitle(title)
                    .setArtist(artist)
                    .setAlbumTitle(album)
                    .build();
                MediaItem item = new MediaItem.Builder()
                    .setMediaId(id)
                    .setUri(Uri.parse(uriStr))
                    .setMediaMetadata(metadata)
                    .build();
                mediaItems.add(item);
                ids.add(id);
            }
        } catch (Exception ex) {
            call.reject("Invalid queue item payload.");
            return;
        }

        if (mediaItems.isEmpty()) {
            call.reject("No playable URIs in queue.");
            return;
        }

        int safeIndex = Math.max(0, Math.min(mediaItems.size() - 1, requestedIndex));

        getActivity().runOnUiThread(() -> {
            ensurePlayer();
            resolvePendingLoadWithZero();
            stopTicker();

            queueIds.clear();
            queueIds.addAll(ids);

            pendingLoadCall = call;
            player.setVolume(volume);
            player.setMediaItems(mediaItems, safeIndex, startPosMs);
            player.prepare();
            player.setPlayWhenReady(autoPlay);
        });
    }

    @PluginMethod
    public void playIndex(PluginCall call) {
        Integer index = call.getInt("index", 0);
        boolean autoPlay = Boolean.TRUE.equals(call.getBoolean("autoPlay", true));
        Double startPosDouble = call.getDouble("startPositionSec", 0.0);
        long startPosMs = startPosDouble != null && startPosDouble > 0 ? (long) (startPosDouble * 1000.0) : 0L;

        getActivity().runOnUiThread(() -> {
            if (player == null || player.getMediaItemCount() == 0) {
                call.reject("No queue loaded.");
                return;
            }
            int safeIndex = Math.max(0, Math.min(player.getMediaItemCount() - 1, index != null ? index : 0));
            player.seekTo(safeIndex, startPosMs);
            player.setPlayWhenReady(autoPlay);
            if (autoPlay) {
                startTicker();
            }
            emitPlaybackState();
            call.resolve();
        });
    }

    @PluginMethod
    public void next(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            if (player != null && player.getMediaItemCount() > 0) {
                if (player.hasNextMediaItem()) {
                    player.seekToNextMediaItem();
                } else {
                    player.seekTo(0, 0);
                }
                player.setPlayWhenReady(true);
                startTicker();
                emitPlaybackState();
            }
            call.resolve();
        });
    }

    @PluginMethod
    public void previous(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            if (player != null && player.getMediaItemCount() > 0) {
                if (player.hasPreviousMediaItem()) {
                    player.seekToPreviousMediaItem();
                } else {
                    player.seekTo(player.getMediaItemCount() - 1, 0);
                }
                player.setPlayWhenReady(true);
                startTicker();
                emitPlaybackState();
            }
            call.resolve();
        });
    }

    @PluginMethod
    public void load(PluginCall call) {
        String uriStr = call.getString("uri");
        if (uriStr == null || uriStr.trim().isEmpty()) {
            call.reject("Missing audio URI.");
            return;
        }
        boolean autoPlay = Boolean.TRUE.equals(call.getBoolean("autoPlay", false));
        Double volDouble = call.getDouble("volume", 1.0);
        float volume = volDouble != null ? Math.max(0f, Math.min(1f, volDouble.floatValue())) : 1.0f;
        Double startPosDouble = call.getDouble("startPositionSec", 0.0);
        long startPosMs = startPosDouble != null && startPosDouble > 0 ? (long) (startPosDouble * 1000.0) : 0L;
        String id = call.getString("id", "single");
        String title = call.getString("title", "");
        String artist = call.getString("artist", "");
        String album = call.getString("album", "NOTESxFAST");

        getActivity().runOnUiThread(() -> {
            ensurePlayer();
            resolvePendingLoadWithZero();
            stopTicker();

            queueIds.clear();
            queueIds.add(id);

            MediaMetadata metadata = new MediaMetadata.Builder()
                .setTitle(title)
                .setArtist(artist)
                .setAlbumTitle(album)
                .build();
            MediaItem item = new MediaItem.Builder()
                .setMediaId(id)
                .setUri(Uri.parse(uriStr))
                .setMediaMetadata(metadata)
                .build();

            pendingLoadCall = call;
            player.setVolume(volume);
            player.setMediaItem(item);
            if (startPosMs > 0) {
                player.seekTo(startPosMs);
            }
            player.prepare();
            player.setPlayWhenReady(autoPlay);
        });
    }

    @PluginMethod
    public void play(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            if (player != null) {
                player.play();
                startTicker();
                emitPlaybackState();
            }
            call.resolve();
        });
    }

    @PluginMethod
    public void pause(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            if (player != null) {
                player.pause();
                stopTicker();
                emitPlaybackState();
            }
            call.resolve();
        });
    }

    @PluginMethod
    public void seekTo(PluginCall call) {
        Double posDouble = call.getDouble("positionSec", 0.0);
        long targetMs = posDouble != null && posDouble > 0 ? (long) (posDouble * 1000.0) : 0L;
        getActivity().runOnUiThread(() -> {
            if (player != null) {
                player.seekTo(targetMs);
                emitPlaybackState();
            }
            call.resolve();
        });
    }

    @PluginMethod
    public void setVolume(PluginCall call) {
        Double volDouble = call.getDouble("volume", 1.0);
        float volume = volDouble != null ? Math.max(0f, Math.min(1f, volDouble.floatValue())) : 1.0f;
        getActivity().runOnUiThread(() -> {
            if (player != null) {
                player.setVolume(volume);
            }
            call.resolve();
        });
    }

    @PluginMethod
    public void release(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            stopTicker();
            resolvePendingLoadWithZero();
            queueIds.clear();
            if (player != null) {
                player.stop();
                player.clearMediaItems();
            }
            call.resolve();
        });
    }

    @PluginMethod
    public void getState(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            JSObject res = new JSObject();
            res.put("isPlaying", player != null && player.isPlaying());
            res.put("positionSec", getPositionSeconds());
            res.put("durationSec", getDurationSeconds());
            res.put("trackId", getCurrentTrackId());
            res.put("index", player != null ? player.getCurrentMediaItemIndex() : -1);
            call.resolve(res);
        });
    }

    @Override
    protected void handleOnDestroy() {
        stopTicker();
        scanExecutor.shutdownNow();
        if (getActivity() != null) {
            getActivity().runOnUiThread(() -> {
                if (player != null) {
                    player.release();
                    player = null;
                }
            });
        }
        super.handleOnDestroy();
    }
}
