package dev.agentontheboard.android

import java.io.File
import java.io.IOException
import java.io.RandomAccessFile
import java.nio.ByteBuffer
import java.nio.ByteOrder

/**
 * The engine's file of finished render pipelines (files/vulkan/pipelines.<renderer>.<gpu>.cache): what one start has
 * built, so that the next one need not build it again. Godot 4.7.2 writes it while other threads still build
 * pipelines. When one more is done in between, the driver gives only a part of what is there: the file's head names the
 * size of that part, but the file is longer. The next start sees two sizes and throws the whole file away (only a
 * --verbose log says so), and every pipeline is built again, in the frames that wait for them.
 *
 * The part that the head names is good: Vulkan promises that of every part it gives, and the head's checksum is of that
 * part alone. So mend() cuts the file to it. AgentOfficePlugin calls it as it is made, before the engine starts its
 * renderer and reads the file, so it does not matter how the start before ended.
 *
 * Fixed in Godot 4.9 (godotengine/godot#125598): with that version, take this away.
 */
object PipelineCache {
    /** Godot's PipelineCacheHeader: the magic number, the size of the data, its checksum, the GPU and its driver. */
    private const val HEAD = 48L
    private const val MAGIC = 869   // 868 + VK_PIPELINE_CACHE_HEADER_VERSION_ONE

    /** Cuts each such file in `dir` that is longer than its head says; the names of the files it cut. */
    fun mend(dir: File): List<String> =
        dir.listFiles { f -> f.name.startsWith("pipelines.") && f.name.endsWith(".cache") }.orEmpty()
            .filter(::cut).map { it.name }

    private fun cut(file: File): Boolean {
        try {
            RandomAccessFile(file, "rw").use { f ->
                val head = ByteArray(8)
                if (f.length() <= HEAD || f.read(head) != head.size) return false
                val b = ByteBuffer.wrap(head).order(ByteOrder.LITTLE_ENDIAN)
                val magic = b.getInt()
                val whole = HEAD + (b.getInt().toLong() and 0xffffffffL)
                if (magic != MAGIC || whole == HEAD || f.length() <= whole) return false
                f.setLength(whole)
                return true
            }
        } catch (e: IOException) {
            return false   // the file stays as it is, and the engine throws it away
        }
    }
}
