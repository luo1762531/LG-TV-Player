package com.fongmi.gradle

import org.gradle.api.GradleException
import org.junit.Test

import static org.junit.Assert.assertEquals
import static org.junit.Assert.fail

class MpvNativeLibrariesTest {

    @Test
    void rejectsUnsupportedAbiBeforeParsing() {
        expectGradleFailure('Invalid ELF for x86_64') {
            MpvNativeLibraries.needed(new byte[64], 'x86_64')
        }
    }

    @Test
    void rejectsTruncatedArm64ElfHeader() {
        expectGradleFailure('Invalid ELF for arm64-v8a') {
            MpvNativeLibraries.needed(new byte[63], 'arm64-v8a')
        }
    }

    @Test
    void rejectsInvalidElfMagic() {
        expectGradleFailure('ELF ABI mismatch for arm64-v8a') {
            MpvNativeLibraries.needed(new byte[64], 'arm64-v8a')
        }
    }

    @Test
    void mapsSupportedAbiPairs() {
        assertEquals('armeabi-v7a', AbiApkPackaging.otherAbi('arm64-v8a'))
        assertEquals('arm64-v8a', AbiApkPackaging.otherAbi('armeabi-v7a'))
    }

    @Test
    void createsStableDebugApkNames() {
        assertEquals('app-lg-arm64-v8a-debug.apk',
                AbiApkPackaging.hostFileName('lg', 'arm64-v8a', 'debug'))
    }

    private static void expectGradleFailure(String message, Closure action) {
        try {
            action.call()
            fail("Expected GradleException: ${message}")
        } catch (GradleException exception) {
            assertEquals(message, exception.message)
        }
    }
}
