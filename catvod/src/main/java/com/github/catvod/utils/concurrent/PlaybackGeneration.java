package com.github.catvod.utils.concurrent;

import java.util.concurrent.atomic.AtomicLong;

/** Tracks which playback request is still allowed to publish a result. */
public final class PlaybackGeneration {

    private final AtomicLong current = new AtomicLong();

    public long begin() {
        return current.incrementAndGet();
    }

    public long invalidate() {
        return current.incrementAndGet();
    }

    public boolean isCurrent(long generation) {
        return current.get() == generation;
    }
}
