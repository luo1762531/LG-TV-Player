package com.github.catvod.utils.concurrent;

import org.junit.Test;

import java.util.concurrent.CountDownLatch;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

public class ParseCompletionGateTest {

    @Test
    public void completionCanWinOnlyOnce() {
        ParseCompletionGate gate = new ParseCompletionGate();
        assertTrue(gate.tryComplete());
        assertFalse(gate.tryComplete());
        assertTrue(gate.isCompleted());
    }

    @Test
    public void cancellationSuppressesLateCompletion() {
        ParseCompletionGate gate = new ParseCompletionGate();
        gate.cancel();
        assertTrue(gate.isCompleted());
        assertFalse(gate.tryComplete());
    }

    @Test
    public void successAndTimeoutRaceProducesOneWinner() throws InterruptedException {
        ParseCompletionGate gate = new ParseCompletionGate();
        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch start = new CountDownLatch(1);
        AtomicInteger winners = new AtomicInteger();
        Runnable contender = () -> {
            ready.countDown();
            try {
                start.await();
                if (gate.tryComplete()) winners.incrementAndGet();
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
        };
        Thread success = new Thread(contender, "parse-success");
        Thread timeout = new Thread(contender, "parse-timeout");
        success.start();
        timeout.start();
        ready.await();
        start.countDown();
        success.join();
        timeout.join();
        assertEquals(1, winners.get());
        assertTrue(gate.isCompleted());
    }
}
