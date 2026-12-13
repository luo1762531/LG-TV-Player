package com.fongmi.gradle

import org.gradle.api.GradleException

import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.security.MessageDigest
import java.util.zip.ZipFile

class MpvNativeLibraries {

    private static final Set<String> SPLIT_FFMPEG = [
            'libavcodec.so', 'libavdevice.so', 'libavfilter.so', 'libavformat.so', 'libavutil.so', 'libswresample.so', 'libswscale.so',
            // WebHTV's renamed FFmpeg 9 split libraries must also be rejected by the unified-FFmpeg verifier.
            'libmvcodec.so', 'libmvdevice.so', 'libmvfilter.so', 'libmvformat.so', 'libmvutil.so', 'libmwresample.so', 'libmwscale.so'
    ].toSet().asImmutable()

    static Map<String, String> hostLibraries(File mpvArchive, File ffmpegArchive, String abi) {
        def hashes = [:]
        new ZipFile(mpvArchive).withCloseable { archive ->
            if (SPLIT_FFMPEG.any { archive.getEntry("jni/${abi}/${it}") != null }) throw new GradleException("Split FFmpeg libraries remain for ${abi}; rebuild native artifacts")
            for (def name : AbiApkPackaging.MPV_LIBRARIES) {
                def dependencies = requireUnifiedFfmpeg(archive, name, abi)
                if (name == 'libplayer.so' && !dependencies.contains('libmpv.so')) throw new GradleException("libplayer.so must use libmpv.so for ${abi}")
            }
            def cxx = readLibrary(archive, 'libc++_shared.so', abi)
            requireSoname(cxx, 'libc++_shared.so', abi)
            requireNoPathNeeded('libc++_shared.so', needed(cxx, abi), abi)
            hashes['libc++_shared.so'] = sha256(cxx)
        }
        new ZipFile(ffmpegArchive).withCloseable { archive ->
            if (SPLIT_FFMPEG.any { archive.getEntry("jni/${abi}/${it}") != null }) throw new GradleException("Split FFmpeg libraries remain for ${abi}; rebuild native artifacts")
            requireUnifiedFfmpeg(archive, 'libffmpegJNI.so', abi)
            if (archive.getEntry("jni/${abi}/libffmpegDoviJNI.so") != null) requireUnifiedFfmpeg(archive, 'libffmpegDoviJNI.so', abi)
            def ffmpeg = readLibrary(archive, 'libffmpeg.so', abi)
            requireSoname(ffmpeg, 'libffmpeg.so', abi)
            def ffmpegDependencies = needed(ffmpeg, abi)
            requireNoPathNeeded('libffmpeg.so', ffmpegDependencies, abi)
            if (!Collections.disjoint(ffmpegDependencies, SPLIT_FFMPEG)) throw new GradleException("libffmpeg.so depends on split FFmpeg libraries for ${abi}")
        }
        return hashes
    }

    private static Set<String> requireUnifiedFfmpeg(ZipFile archive, String name, String abi) {
        def library = readLibrary(archive, name, abi)
        requireSoname(library, name, abi)
        def dependencies = needed(library, abi)
        return validateUnifiedDependencies(name, dependencies, abi)
    }

    private static byte[] readLibrary(ZipFile archive, String name, String abi) {
        def entries = archive.entries().findAll { it.name == "jni/${abi}/${name}" }
        if (entries.size() != 1 || entries[0].size <= 0 || entries[0].size > 128L * 1024 * 1024) throw new GradleException("Missing or invalid ${name} for ${abi} in ${archive.name}")
        return archive.getInputStream(entries[0]).withCloseable { it.readAllBytes() }
    }

    static Set<String> needed(byte[] bytes, String abi) {
        boolean wide = abi == 'arm64-v8a'
        if (!AbiApkPackaging.ABI_FLAVORS.containsValue(abi) || bytes.length < (wide ? 64 : 52)) throw new GradleException("Invalid ELF for ${abi}")
        def data = ByteBuffer.wrap(bytes).order(ByteOrder.LITTLE_ENDIAN)
        if (data.getInt(0) != 0x464c457f || data.get(4) != (wide ? 2 : 1) || data.get(5) != 1 || data.getShort(18) != (wide ? 183 : 40)) throw new GradleException("ELF ABI mismatch for ${abi}")
        try {
            def segments = readSegments(data, wide, bytes.length)
            def dynamic = readDynamic(data, wide, segments.dynamic)
            return readDependencies(bytes, segments.loads, dynamic)
        } catch (IndexOutOfBoundsException exception) {
            throw new GradleException("Invalid ELF dynamic data for ${abi}", exception)
        }
    }

    private static Map readSegments(ByteBuffer data, boolean wide, int size) {
        long headers = wide ? data.getLong(32) : Integer.toUnsignedLong(data.getInt(28))
        int stride = Short.toUnsignedInt(data.getShort(wide ? 54 : 42))
        int count = Short.toUnsignedInt(data.getShort(wide ? 56 : 44))
        if (stride < (wide ? 56 : 32) || count == 0) throw new GradleException('Invalid ELF program headers')
        // Validate the complete table before calculating individual header offsets.
        // This prevents a malformed e_phoff/count pair from overflowing during iteration.
        long tableSize = (long) count * stride
        if (headers < 0 || headers > size || tableSize > size - headers) {
            throw new GradleException('Invalid ELF program header table')
        }
        def loads = []
        def relros = []
        def dynamic = null
        for (int index = 0; index < count; index++) {
            int position = offset(headers + (long) index * stride, stride, size)
            int type = data.getInt(position)
            int flags = wide ? data.getInt(position + 4) : data.getInt(position + 24)
            long start = wide ? data.getLong(position + 8) : Integer.toUnsignedLong(data.getInt(position + 4))
            long address = wide ? data.getLong(position + 16) : Integer.toUnsignedLong(data.getInt(position + 8))
            long length = wide ? data.getLong(position + 32) : Integer.toUnsignedLong(data.getInt(position + 16))
            long memoryLength = wide ? data.getLong(position + 40) : Integer.toUnsignedLong(data.getInt(position + 20))
            if (length < 0 || memoryLength < 0 || length > memoryLength) {
                throw new GradleException('Invalid ELF segment file/memory size')
            }
            offset(start, length, size)
            if (type == 1) {
                // ELF64 addresses are represented by signed Java longs. Reject negative
                // or overflowing PT_LOAD virtual ranges before RELRO range comparisons.
                if (address < 0 || memoryLength > Long.MAX_VALUE - address) {
                    throw new GradleException('Invalid ELF PT_LOAD address range')
                }
                long alignment = wide ? data.getLong(position + 48) : Integer.toUnsignedLong(data.getInt(position + 28))
                if (alignment < 16384 || (alignment & (alignment - 1)) != 0 || (address % alignment) != (start % alignment)) {
                    throw new GradleException('ELF PT_LOAD is not 16 KB aligned')
                }
                loads.add([start: start, address: address, length: length, memoryLength: memoryLength, alignment: alignment, flags: flags])
            }
            if (type == 2) {
                if (dynamic != null) throw new GradleException('Duplicate ELF PT_DYNAMIC segment')
                dynamic = [start: start, address: address, length: length]
            }
            if (type == 0x6474e552) {
                if (relros.any { it.address == address }) throw new GradleException('Duplicate ELF PT_GNU_RELRO segment')
                relros.add([address: address, memoryLength: memoryLength])
            }
        }
        if (loads.isEmpty()) throw new GradleException('Missing ELF PT_LOAD segment')
        if (dynamic == null) throw new GradleException('Missing ELF dynamic segment')
        validateRelro(relros, loads)
        offset(dynamic.start, dynamic.length, size)
        boolean mappedDynamic = loads.any { segment ->
            long fileOffset = dynamic.start - segment.start
            long virtualOffset = dynamic.address - segment.address
            dynamic.start >= segment.start &&
                    dynamic.address >= segment.address &&
                    fileOffset == virtualOffset &&
                    fileOffset <= segment.length &&
                    dynamic.length <= segment.length - fileOffset &&
                    virtualOffset <= segment.memoryLength &&
                    dynamic.length <= segment.memoryLength - virtualOffset
        }
        if (!mappedDynamic) throw new GradleException('ELF PT_DYNAMIC is not mapped by PT_LOAD')
        return [loads: loads, dynamic: [start: (int) dynamic.start, length: dynamic.length]]
    }

    private static void validateRelro(List relros, List loads) {
        // PF_W marks a load segment that can contain writable data.
        final int writable = 0x2
        for (def relro : relros) {
            long address = relro.address
            long length = relro.memoryLength
            if (address < 0 || length <= 0 || address > Long.MAX_VALUE - length) {
                throw new GradleException('Invalid ELF PT_GNU_RELRO range')
            }
            long end = address + length
            def containing = loads.find { segment ->
                long segmentEnd = segment.address + segment.memoryLength
                (segment.flags & writable) != 0 &&
                        segmentEnd >= segment.address &&
                        address >= segment.address &&
                        end <= segmentEnd
            }
            if (containing == null) throw new GradleException('ELF PT_GNU_RELRO is not mapped by writable PT_LOAD')
            long loadEnd = containing.address + containing.memoryLength
            // If writable bytes follow RELRO in the same LOAD segment, its end must
            // coincide with a 16 KiB page boundary to avoid protecting adjacent data.
            if ((end % 16384L) != 0L && end != loadEnd) {
                throw new GradleException('ELF PT_GNU_RELRO is not 16 KB safe')
            }
        }
    }

    static String soname(byte[] bytes, String abi) {
        boolean wide = abi == 'arm64-v8a'
        if (!AbiApkPackaging.ABI_FLAVORS.containsValue(abi) || bytes.length < (wide ? 64 : 52)) throw new GradleException("Invalid ELF for ${abi}")
        def data = ByteBuffer.wrap(bytes).order(ByteOrder.LITTLE_ENDIAN)
        if (data.getInt(0) != 0x464c457f || data.get(4) != (wide ? 2 : 1) || data.get(5) != 1 || data.getShort(18) != (wide ? 183 : 40)) throw new GradleException("ELF ABI mismatch for ${abi}")
        try {
            def segments = readSegments(data, wide, bytes.length)
            def dynamic = readDynamic(data, wide, segments.dynamic)
            if (dynamic.soname == null) throw new GradleException('Missing ELF DT_SONAME')
            return readString(bytes, segments.loads, dynamic, dynamic.soname)
        } catch (IndexOutOfBoundsException exception) {
            throw new GradleException("Invalid ELF dynamic data for ${abi}", exception)
        }
    }

    static void requireSoname(byte[] bytes, String expected, String abi) {
        def actual = soname(bytes, abi)
        if (actual != expected) throw new GradleException("ELF DT_SONAME mismatch for ${expected} on ${abi}: ${actual}")
    }

    static Set<String> validateUnifiedDependencies(String name, Set<String> dependencies, String abi) {
        requireNoPathNeeded(name, dependencies, abi)
        if (!dependencies.contains('libffmpeg.so') || !Collections.disjoint(dependencies, SPLIT_FFMPEG)) throw new GradleException("${name} must use unified libffmpeg.so for ${abi}; rebuild native artifacts")
        return dependencies
    }

    static void requireNoPathNeeded(String name, Set<String> dependencies, String abi) {
        if (dependencies.any { it.contains('/') }) throw new GradleException("${name} contains a path-based DT_NEEDED entry for ${abi}")
    }

    private static Map readDynamic(ByteBuffer data, boolean wide, Map dynamic) {
        long strings = -1
        long stringsSize = -1
        def names = []
        Long soname = null
        boolean hasStringTable = false
        boolean hasStringTableSize = false
        boolean terminated = false
        int step = wide ? 16 : 8
        for (long position = dynamic.start; position + step <= dynamic.start + dynamic.length; position += step) {
            long tag = wide ? data.getLong((int) position) : data.getInt((int) position)
            long value = wide ? data.getLong((int) position + 8) : Integer.toUnsignedLong(data.getInt((int) position + 4))
            if (tag == 0) {
                terminated = true
                break
            }
            if (tag == 1) names.add(value)
            if (tag == 5) {
                if (hasStringTable) throw new GradleException('Duplicate ELF DT_STRTAB')
                hasStringTable = true
                strings = value
            }
            if (tag == 10) {
                if (hasStringTableSize) throw new GradleException('Duplicate ELF DT_STRSZ')
                hasStringTableSize = true
                stringsSize = value
            }
            if (tag == 14) {
                if (soname != null) throw new GradleException('Duplicate ELF DT_SONAME')
                soname = value
            }
        }
        if (!terminated) throw new GradleException('Unterminated ELF dynamic segment')
        return [strings: strings, stringsSize: stringsSize, names: names, soname: soname]
    }

    private static Set<String> readDependencies(byte[] bytes, List loads, Map dynamic) {
        long strings = dynamic.strings
        long stringsSize = dynamic.stringsSize
        def segment = loads.find { strings >= it.address && strings - it.address < it.length }
        if (segment == null || stringsSize <= 0 || stringsSize > segment.length - (strings - segment.address)) throw new GradleException('Missing or invalid ELF string table')
        int start = offset(segment.start + strings - segment.address, stringsSize, bytes.length)
        def result = new LinkedHashSet<String>()
        for (long name : dynamic.names) result.add(readDependency(bytes, start, stringsSize, name))
        return result
    }

    private static String readString(byte[] bytes, List loads, Map dynamic, long name) {
        long strings = dynamic.strings
        long stringsSize = dynamic.stringsSize
        def segment = loads.find { strings >= it.address && strings - it.address < it.length }
        if (segment == null || stringsSize <= 0 || stringsSize > segment.length - (strings - segment.address)) throw new GradleException('Missing or invalid ELF string table')
        int start = offset(segment.start + strings - segment.address, stringsSize, bytes.length)
        return readDependency(bytes, start, stringsSize, name)
    }

    private static String readDependency(byte[] bytes, int start, long stringsSize, long name) {
        if (name < 0 || name >= stringsSize) throw new GradleException('Invalid ELF dependency')
        int end = start + (int) name
        while (end < start + stringsSize && bytes[end] != 0) end++
        if (end == start + stringsSize) throw new GradleException('Unterminated ELF dependency')
        return new String(bytes, start + (int) name, end - start - (int) name, 'UTF-8')
    }

    private static int offset(long start, long length, int size) {
        if (start < 0 || length < 0 || start > size || length > size - start) throw new GradleException('ELF data outside file')
        return (int) start
    }

    private static String sha256(byte[] bytes) {
        return MessageDigest.getInstance('SHA-256').digest(bytes).encodeHex().toString()
    }
}
