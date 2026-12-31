package com.notesxfast.app;

import android.annotation.SuppressLint;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import androidx.annotation.NonNull;
import androidx.media3.common.AudioAttributes;
import androidx.media3.common.C;
import androidx.media3.common.MediaItem;
import androidx.media3.common.MediaMetadata;
import androidx.media3.common.PlaybackException;
import androidx.media3.common.Player;
import androidx.media3.exoplayer.DefaultRenderersFactory;
import androidx.media3.exoplayer.ExoPlayer;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@SuppressLint("UnsafeOptInUsageError")
@CapacitorPlugin(name = "NotesAudio")
public class NotesAudioPlugin extends Plugin {

    private ExoPlayer player;
    private PluginCall pendingLoadCall;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private boolean tickerRunning = false;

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

        player.addListener(new Player.Listener() {
            @Override
            public void onPlaybackStateChanged(int playbackState) {
                if (playbackState == Player.STATE_READY && pendingLoadCall != null) {
                    JSObject res = new JSObject();
                    res.put("durationSec", getDurationSeconds());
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
        String title = call.getString("title", "");
        String artist = call.getString("artist", "");
        String album = call.getString("album", "NOTESxFAST");

        getActivity().runOnUiThread(() -> {
            ensurePlayer();
            if (pendingLoadCall != null) {
                JSObject prev = new JSObject();
                prev.put("durationSec", 0.0);
                pendingLoadCall.resolve(prev);
                pendingLoadCall = null;
            }
            stopTicker();

            MediaMetadata metadata = new MediaMetadata.Builder()
                .setTitle(title)
                .setArtist(artist)
                .setAlbumTitle(album)
                .build();
            MediaItem item = new MediaItem.Builder()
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
            if (pendingLoadCall != null) {
                JSObject res = new JSObject();
                res.put("durationSec", 0.0);
                pendingLoadCall.resolve(res);
                pendingLoadCall = null;
            }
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
            call.resolve(res);
        });
    }

    @Override
    protected void handleOnDestroy() {
        stopTicker();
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
