package com.github.catvod.utils.concurrent;

import java.util.concurrent.atomic.AtomicBoolean;

/** Allows only one parse terminal result; cancellation suppresses late callbacks. */
public final class ParseCompletionGate {

    private final AtomicBoolean completed = new AtomicBoolean();

    public boolean tryComplete() {
        return completed.compareAndSet(false, true);
    }

    public boolean isCompleted() {
        return completed.get();
    }

    public void cancel() {
        completed.set(true);
    }
}
