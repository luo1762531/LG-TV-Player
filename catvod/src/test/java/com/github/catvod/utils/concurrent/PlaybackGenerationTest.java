package com.github.catvod.utils.concurrent;

import org.junit.Test;

import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

public class PlaybackGenerationTest {

    @Test
    public void newerPlaybackSupersedesOlderPlayback() {
        PlaybackGeneration generations = new PlaybackGeneration();
        long first = generations.begin();
        long second = generations.begin();
        assertFalse(generations.isCurrent(first));
        assertTrue(generations.isCurrent(second));
    }

    @Test
    public void stopInvalidatesInFlightPlayback() {
        PlaybackGeneration generations = new PlaybackGeneration();
        long inFlight = generations.begin();
        generations.invalidate();
        assertFalse(generations.isCurrent(inFlight));
    }

    @Test
    public void invalidationDoesNotMakeAnOldGenerationCurrentAgain() {
        PlaybackGeneration generations = new PlaybackGeneration();
        long first = generations.begin();
        generations.invalidate();
        long next = generations.begin();
        assertFalse(generations.isCurrent(first));
        assertTrue(generations.isCurrent(next));
    }
}
