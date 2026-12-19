package com.github.catvod.utils.concurrent;

import org.junit.Test;

import java.util.concurrent.CountDownLatch;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

public class CancellationRegistryTest {

    @Test
    public void registrationAfterCancellationIsCancelledImmediately() {
        AtomicInteger cancellations = new AtomicInteger();
        CancellationRegistry<Runnable> registry = new CancellationRegistry<>(ignored -> cancellations.incrementAndGet());

        registry.cancelAll();

        assertFalse(registry.register(() -> {}));
        assertEquals(1, cancellations.get());
    }

    @Test
    public void registeredItemsAreCancelledAndCompletedItemsCanBeRemoved() {
        AtomicInteger cancellations = new AtomicInteger();
        CancellationRegistry<Integer> registry = new CancellationRegistry<>(ignored -> cancellations.incrementAndGet());

        assertTrue(registry.register(1));
        assertTrue(registry.register(2));
        registry.remove(1);
        registry.cancelAll();
        registry.cancelAll();

        assertEquals(1, cancellations.get());
    }

    @Test
    public void registrationRacingCancellationCannotEscapeCancellation() throws InterruptedException {
        for (int iteration = 0; iteration < 200; iteration++) {
            final int item = iteration;
            AtomicInteger cancellations = new AtomicInteger();
            CancellationRegistry<Integer> registry = new CancellationRegistry<>(ignored -> cancellations.incrementAndGet());
            CountDownLatch ready = new CountDownLatch(2);
            CountDownLatch start = new CountDownLatch(1);
            AtomicReference<Boolean> registered = new AtomicReference<>();

            Thread register = new Thread(() -> {
                ready.countDown();
                await(start);
                registered.set(registry.register(iterationValue(item)));
            }, "parse-call-register");
            Thread cancel = new Thread(() -> {
                ready.countDown();
                await(start);
                registry.cancelAll();
            }, "parse-job-cancel");

            register.start();
            cancel.start();
            ready.await();
            start.countDown();
            register.join();
            cancel.join();

            assertEquals("iteration " + iteration, 1, cancellations.get());
            assertTrue("registration result must be set", registered.get() != null);
            assertFalse("a cancelled registry must reject later registrations",
                    registry.register(iterationValue(iteration + 1000)));
            assertEquals("late registration is also cancelled", 2, cancellations.get());
        }
    }

    private static int iterationValue(int value) {
        return value;
    }

    private static void await(CountDownLatch latch) {
        try {
            latch.await();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new AssertionError(e);
        }
    }
}
