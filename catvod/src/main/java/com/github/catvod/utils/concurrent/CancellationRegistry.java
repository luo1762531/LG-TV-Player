package com.github.catvod.utils.concurrent;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Objects;
import java.util.Set;
import java.util.function.Consumer;

/**
 * Tracks cancellable work while coordinating registration with a terminal cancel operation.
 *
 * <p>A registration is either visible to {@link #cancelAll()} or is cancelled immediately
 * when cancellation has already started. This closes the register-after-cancel gap that a
 * concurrent set plus a separate cancellation flag cannot close by itself.</p>
 */
public final class CancellationRegistry<T> {

    private final Object lock = new Object();
    private final Set<T> entries = new HashSet<>();
    private final Consumer<T> canceller;
    private boolean cancelled;

    public CancellationRegistry(Consumer<T> canceller) {
        this.canceller = Objects.requireNonNull(canceller);
    }

    /**
     * Registers an item, or cancels it immediately if this registry was already cancelled.
     *
     * @return true when the item was registered; false when it was cancelled immediately.
     */
    public boolean register(T item) {
        Objects.requireNonNull(item);
        synchronized (lock) {
            if (!cancelled) {
                entries.add(item);
                return true;
            }
        }
        canceller.accept(item);
        return false;
    }

    public void remove(T item) {
        synchronized (lock) {
            entries.remove(item);
        }
    }

    /**
     * Cancels every registered item exactly once. Future registrations are cancelled inline.
     */
    public void cancelAll() {
        List<T> pending;
        synchronized (lock) {
            if (cancelled) return;
            cancelled = true;
            pending = new ArrayList<>(entries);
            entries.clear();
        }
        for (T item : pending) canceller.accept(item);
    }
}
