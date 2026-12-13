package com.fongmi.gradle

import org.gradle.api.GradleException
import org.junit.Test

import java.nio.ByteBuffer
import java.nio.ByteOrder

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
    void readsSonameAndNeededFromElf64() {
        byte[] elf = syntheticElf(true, true)
        assertEquals('libsample.so', MpvNativeLibraries.soname(elf, 'arm64-v8a'))
        assertEquals(['libffmpeg.so'] as Set, MpvNativeLibraries.needed(elf, 'arm64-v8a'))
    }

    @Test
    void readsSonameAndNeededFromElf32() {
        byte[] elf = syntheticElf(false, true)
        assertEquals('libsample.so', MpvNativeLibraries.soname(elf, 'armeabi-v7a'))
        assertEquals(['libffmpeg.so'] as Set, MpvNativeLibraries.needed(elf, 'armeabi-v7a'))
    }

    @Test
    void rejectsProgramHeaderTableOutsideFile() {
        byte[] elf = syntheticElf(true, true)
        ByteBuffer.wrap(elf).order(ByteOrder.LITTLE_ENDIAN).putLong(32, elf.length - 8L)
        expectGradleFailure('Invalid ELF program header table') {
            MpvNativeLibraries.needed(elf, 'arm64-v8a')
        }
    }

    @Test
    void rejectsDynamicSegmentNotMappedByLoadSegment() {
        byte[] elf = syntheticElf(true, true)
        ByteBuffer.wrap(elf).order(ByteOrder.LITTLE_ENDIAN).putLong(64 + 32, 175L)
        expectGradleFailure('ELF PT_DYNAMIC is not mapped by PT_LOAD') {
            MpvNativeLibraries.needed(elf, 'arm64-v8a')
        }
    }

    @Test
    void rejectsDynamicSegmentVirtualAddressNotMappedByLoadSegment() {
        byte[] elf = syntheticElf(true, true)
        ByteBuffer.wrap(elf).order(ByteOrder.LITTLE_ENDIAN).putLong(64 + 16, 16384L)
        expectGradleFailure('ELF PT_DYNAMIC is not mapped by PT_LOAD') {
            MpvNativeLibraries.needed(elf, 'arm64-v8a')
        }
    }

    @Test
    void rejectsDuplicateDynamicSegments() {
        byte[] elf = syntheticElf(true, true)
        ByteBuffer data = ByteBuffer.wrap(elf).order(ByteOrder.LITTLE_ENDIAN)
        // Retag the PT_LOAD header as a second PT_DYNAMIC header.
        data.putInt(64, 2)
        data.putLong(64 + 40, elf.length)
        expectGradleFailure('Duplicate ELF PT_DYNAMIC segment') {
            MpvNativeLibraries.needed(elf, 'arm64-v8a')
        }
    }

    @Test
    void rejectsSegmentFileSizeLargerThanMemorySize() {
        byte[] elf = syntheticElf(true, true)
        ByteBuffer.wrap(elf).order(ByteOrder.LITTLE_ENDIAN).putLong(64 + 40, elf.length - 1L)
        expectGradleFailure('Invalid ELF segment file/memory size') {
            MpvNativeLibraries.needed(elf, 'arm64-v8a')
        }
    }

    @Test
    void rejectsLoadSegmentBelow16KbAlignment() {
        byte[] elf = syntheticElf(true, true)
        ByteBuffer.wrap(elf).order(ByteOrder.LITTLE_ENDIAN).putLong(64 + 48, 4096L)
        expectGradleFailure('ELF PT_LOAD is not 16 KB aligned') {
            MpvNativeLibraries.needed(elf, 'arm64-v8a')
        }
    }

    @Test
    void rejectsLoadSegmentAddressOffsetMismatch() {
        byte[] elf = syntheticElf(true, true)
        ByteBuffer.wrap(elf).order(ByteOrder.LITTLE_ENDIAN).putLong(64 + 16, 4096L)
        expectGradleFailure('ELF PT_LOAD is not 16 KB aligned') {
            MpvNativeLibraries.needed(elf, 'arm64-v8a')
        }
    }

    @Test
    void acceptsAlignedRelroEnd() {
        byte[] elf = syntheticElf(true, true, true)
        configureRelro(elf, true, 0x1000L, 0x3000L)
        assertEquals(['libffmpeg.so'] as Set, MpvNativeLibraries.needed(elf, 'arm64-v8a'))
    }

    @Test
    void acceptsRelroThatCoversRemainderOfWritableLoad() {
        byte[] elf = syntheticElf(true, true, true)
        configureRelro(elf, true, 0x4000L, 0x1000L)
        assertEquals(['libffmpeg.so'] as Set, MpvNativeLibraries.needed(elf, 'arm64-v8a'))
    }

    @Test
    void rejectsUnalignedRelroEndWithWritableDataFollowing() {
        byte[] elf = syntheticElf(true, true, true)
        configureRelro(elf, true, 0x1000L, 0x1800L)
        expectGradleFailure('ELF PT_GNU_RELRO is not 16 KB safe') {
            MpvNativeLibraries.needed(elf, 'arm64-v8a')
        }
    }

    @Test
    void rejectsRelroNotMappedByWritableLoad() {
        byte[] elf = syntheticElf(true, true, true)
        configureRelro(elf, true, 0x1000L, 0x1800L)
        ByteBuffer.wrap(elf).order(ByteOrder.LITTLE_ENDIAN).putInt(64 + 4, 4)
        expectGradleFailure('ELF PT_GNU_RELRO is not mapped by writable PT_LOAD') {
            MpvNativeLibraries.needed(elf, 'arm64-v8a')
        }
    }

    @Test
    void rejectsElfWithoutSoname() {
        expectGradleFailure('Missing ELF DT_SONAME') {
            MpvNativeLibraries.soname(syntheticElf(true, false), 'arm64-v8a')
        }
    }

    @Test
    void rejectsDuplicateSonameEntries() {
        byte[] elf = syntheticElf(true, true)
        // Re-tag the DT_NEEDED entry as a second DT_SONAME while retaining the original SONAME.
        ByteBuffer.wrap(elf).order(ByteOrder.LITTLE_ENDIAN).putLong(208, 14L)
        expectGradleFailure('Duplicate ELF DT_SONAME') {
            MpvNativeLibraries.soname(elf, 'arm64-v8a')
        }
    }

    @Test
    void rejectsDuplicateStringTableEntries() {
        byte[] elf = syntheticElf(true, true)
        // Re-tag DT_NEEDED as a second DT_STRTAB entry.
        ByteBuffer.wrap(elf).order(ByteOrder.LITTLE_ENDIAN).putLong(208, 5L)
        expectGradleFailure('Duplicate ELF DT_STRTAB') {
            MpvNativeLibraries.soname(elf, 'arm64-v8a')
        }
    }

    @Test
    void rejectsDuplicateStringTableSizeEntries() {
        byte[] elf = syntheticElf(true, true)
        // Re-tag DT_NEEDED as a second DT_STRSZ entry.
        ByteBuffer.wrap(elf).order(ByteOrder.LITTLE_ENDIAN).putLong(208, 10L)
        expectGradleFailure('Duplicate ELF DT_STRSZ') {
            MpvNativeLibraries.soname(elf, 'arm64-v8a')
        }
    }

    @Test
    void rejectsSonameMismatch() {
        expectGradleFailure('ELF DT_SONAME mismatch for libexpected.so on arm64-v8a: libsample.so') {
            MpvNativeLibraries.requireSoname(syntheticElf(true, true), 'libexpected.so', 'arm64-v8a')
        }
    }

    @Test
    void rejectsUnterminatedSonameString() {
        byte[] elf = syntheticElf(true, true)
        elf[256 + 26] = (byte) 'x'
        expectGradleFailure('Unterminated ELF dependency') {
            MpvNativeLibraries.soname(elf, 'arm64-v8a')
        }
    }

    @Test
    void rejectsUnterminatedDynamicSegment() {
        byte[] elf = syntheticElf(true, true)
        ByteBuffer.wrap(elf).order(ByteOrder.LITTLE_ENDIAN).putLong(240, 1L)
        expectGradleFailure('Unterminated ELF dynamic segment') {
            MpvNativeLibraries.needed(elf, 'arm64-v8a')
        }
    }

    @Test
    void rejectsPathBasedNeededEntries() {
        byte[] elf = syntheticElf(true, true)
        elf[257] = (byte) '/'
        Set<String> dependencies = MpvNativeLibraries.needed(elf, 'arm64-v8a')
        expectGradleFailure('libmpv.so contains a path-based DT_NEEDED entry for arm64-v8a') {
            MpvNativeLibraries.validateUnifiedDependencies('libmpv.so', dependencies, 'arm64-v8a')
        }
    }

    @Test
    void rejectsPathBasedHostRuntimeDependencies() {
        expectGradleFailure('libc++_shared.so contains a path-based DT_NEEDED entry for arm64-v8a') {
            MpvNativeLibraries.requireNoPathNeeded('libc++_shared.so', ['/system/lib64/libc.so'] as Set, 'arm64-v8a')
        }
    }

    @Test
    void rejectsSplitFfmpegDependencies() {
        expectGradleFailure('libplayer.so must use unified libffmpeg.so for arm64-v8a; rebuild native artifacts') {
            MpvNativeLibraries.validateUnifiedDependencies('libplayer.so', ['libffmpeg.so', 'libavcodec.so'] as Set, 'arm64-v8a')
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


    @Test
    void rejectsArm32DynamicSegmentNotMappedByLoadSegment() {
        byte[] elf = syntheticElf(false, true)
        // ELF32 PT_DYNAMIC p_offset must map to the same PT_LOAD-relative offset as p_vaddr.
        ByteBuffer.wrap(elf).order(ByteOrder.LITTLE_ENDIAN).putInt(52 + 32 + 4, 129)
        expectGradleFailure('ELF PT_DYNAMIC is not mapped by PT_LOAD') {
            MpvNativeLibraries.needed(elf, 'armeabi-v7a')
        }
    }

    @Test
    void rejectsArm32DynamicSegmentVirtualAddressNotMappedByLoadSegment() {
        byte[] elf = syntheticElf(false, true)
        ByteBuffer.wrap(elf).order(ByteOrder.LITTLE_ENDIAN).putInt(52 + 8, 16384)
        expectGradleFailure('ELF PT_DYNAMIC is not mapped by PT_LOAD') {
            MpvNativeLibraries.needed(elf, 'armeabi-v7a')
        }
    }

    private static byte[] syntheticElf(boolean wide, boolean includeSoname, boolean includeRelro = false) {
        byte[] table = '\u0000libffmpeg.so\u0000libsample.so\u0000'.getBytes('UTF-8')

        int headerSize = wide ? 64 : 52
        int phoff = headerSize
        int phstride = wide ? 56 : 32
        int dynamicOffset = wide ? (includeRelro ? 232 : 176) : (includeRelro ? 160 : 128)
        int dynamicEntries = includeSoname ? 5 : 4
        int dynamicSize = dynamicEntries * (wide ? 16 : 8)
        int stringsOffset = dynamicOffset + dynamicSize
        byte[] bytes = new byte[stringsOffset + table.length]
        ByteBuffer data = ByteBuffer.wrap(bytes).order(ByteOrder.LITTLE_ENDIAN)

        data.putInt(0, 0x464c457f)
        data.put(4, (byte) (wide ? 2 : 1))
        data.put(5, (byte) 1)
        data.putShort(18, (short) (wide ? 183 : 40))
        if (wide) {
            data.putLong(32, phoff)
            data.putShort(54, (short) phstride)
            data.putShort(56, (short) (includeRelro ? 3 : 2))
        } else {
            data.putInt(28, phoff)
            data.putShort(42, (short) phstride)
            data.putShort(44, (short) (includeRelro ? 3 : 2))
        }

        int load = phoff
        int dynamic = phoff + phstride
        data.putInt(load, 1)
        data.putInt(dynamic, 2)
        if (wide) data.putInt(load + 4, 6) else data.putInt(load + 24, 6)
        if (wide) {
            data.putLong(load + 8, 0L)
            data.putLong(load + 16, 0L)
            data.putLong(load + 32, bytes.length)
            data.putLong(load + 40, bytes.length)
            data.putLong(load + 48, 16384L)
            data.putLong(dynamic + 8, dynamicOffset)
            data.putLong(dynamic + 16, dynamicOffset)
            data.putLong(dynamic + 32, dynamicSize)
            data.putLong(dynamic + 40, dynamicSize)
        } else {
            data.putInt(load + 4, 0)
            data.putInt(load + 8, 0)
            data.putInt(load + 16, bytes.length)
            data.putInt(load + 20, bytes.length)
            data.putInt(load + 28, 16384)
            data.putInt(dynamic + 4, dynamicOffset)
            data.putInt(dynamic + 8, dynamicOffset)
            data.putInt(dynamic + 16, dynamicSize)
            data.putInt(dynamic + 20, dynamicSize)
        }

        int cursor = dynamicOffset
        putDynamic(data, cursor, wide, 5, stringsOffset); cursor += wide ? 16 : 8
        putDynamic(data, cursor, wide, 10, table.length); cursor += wide ? 16 : 8
        putDynamic(data, cursor, wide, 1, 1); cursor += wide ? 16 : 8
        if (includeSoname) {
            putDynamic(data, cursor, wide, 14, 14); cursor += wide ? 16 : 8
        }
        putDynamic(data, cursor, wide, 0, 0)
        System.arraycopy(table, 0, bytes, stringsOffset, table.length)
        return bytes
    }

    private static void configureRelro(byte[] elf, boolean wide, long address, long memoryLength) {
        ByteBuffer data = ByteBuffer.wrap(elf).order(ByteOrder.LITTLE_ENDIAN)
        int phoff = wide ? 64 : 52
        int stride = wide ? 56 : 32
        int position = phoff + 2 * stride
        data.putInt(position, 0x6474e552) // PT_GNU_RELRO
        if (wide) {
            data.putInt(phoff + 4, 6) // PF_R | PF_W on PT_LOAD
            data.putLong(position + 8, 0L)
            data.putLong(position + 16, address)
            data.putLong(position + 32, 0L)
            data.putLong(position + 40, memoryLength)
            data.putLong(phoff + 40, 0x5000L) // PT_LOAD p_memsz
        } else {
            data.putInt(position + 4, 0)
            data.putInt(position + 8, (int) address)
            data.putInt(position + 16, 0)
            data.putInt(position + 20, (int) memoryLength)
            data.putInt(phoff + 20, 0x5000) // PT_LOAD p_memsz
        }
    }

    private static void putDynamic(ByteBuffer data, int offset, boolean wide, long tag, long value) {
        if (wide) {
            data.putLong(offset, tag)
            data.putLong(offset + 8, value)
        } else {
            data.putInt(offset, (int) tag)
            data.putInt(offset + 4, (int) value)
        }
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
