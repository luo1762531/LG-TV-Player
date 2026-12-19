package com.fongmi.android.tv.player.contract;

/**
 * LG-owned decoder preference shared by settings and player-engine contracts.
 *
 * <p>Persisted values use enum names. Keep existing names stable so saved user
 * preferences continue to load across upgrades.</p>
 */
public enum DecoderMode {
    AUTO,
    HARDWARE,
    SOFTWARE,
    FFMPEG
}
