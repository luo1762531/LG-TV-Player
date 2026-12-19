package com.fongmi.android.tv.player.contract;

import static org.junit.Assert.assertArrayEquals;
import static org.junit.Assert.assertEquals;

import org.junit.Test;

public class DecoderModeTest {

    @Test
    public void persistedNamesRemainStable() {
        assertArrayEquals(
                new String[]{"AUTO", "HARDWARE", "SOFTWARE", "FFMPEG"},
                java.util.Arrays.stream(DecoderMode.values()).map(Enum::name).toArray(String[]::new));
    }

    @Test
    public void persistedValuesRoundTrip() {
        for (DecoderMode mode : DecoderMode.values()) {
            assertEquals(mode, DecoderMode.valueOf(mode.name()));
        }
    }
}
