package dev.agentontheboard.android

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.File
import java.nio.ByteBuffer
import java.nio.ByteOrder

class PipelineCacheTest {
    @get:Rule val dir = TemporaryFolder()

    /** A file as Godot writes it: a head of 48 bytes that names `size`, then `data` bytes. */
    private fun file(name: String, size: Int, data: Int, magic: Int = 869): File {
        val b = ByteBuffer.allocate(48 + data).order(ByteOrder.LITTLE_ENDIAN).putInt(magic).putInt(size)
        for (i in 8 until 48 + data) b.put(i, (i * 7).toByte())
        return dir.newFile(name).apply { writeBytes(b.array()) }
    }

    @Test
    fun aFileLongerThanItsHeadSaysIsCutToIt() {
        val f = file("pipelines.mobile.some_gpu.cache", size = 1000, data = 1290)
        val was = f.readBytes()
        assertEquals(listOf(f.name), PipelineCache.mend(dir.root))
        assertArrayEquals(was.copyOf(1048), f.readBytes())
        assertEquals("a second look changes nothing", emptyList<String>(), PipelineCache.mend(dir.root))
    }

    @Test
    fun aGoodFileIsLeftAlone() {
        val f = file("pipelines.mobile.some_gpu.cache", size = 1290, data = 1290)
        val was = f.readBytes()
        assertEquals(emptyList<String>(), PipelineCache.mend(dir.root))
        assertArrayEquals(was, f.readBytes())
    }

    @Test
    fun whatCannotBeMendedIsLeftAlone() {
        val files = listOf(
            file("pipelines.mobile.cut_short.cache", size = 1290, data = 900),   // the app ended while Godot wrote it
            file("pipelines.mobile.empty.cache", size = 0, data = 0),
            file("pipelines.mobile.no_data.cache", size = 0, data = 64),
            file("pipelines.mobile.another_format.cache", size = 10, data = 900, magic = 870),
            file("another_file.cache", size = 10, data = 900),
            dir.newFile("pipelines.mobile.nothing.cache"))
        val was = files.map { it.readBytes() }
        assertEquals(emptyList<String>(), PipelineCache.mend(dir.root))
        files.zip(was).forEach { (f, bytes) -> assertArrayEquals(f.name, bytes, f.readBytes()) }
    }

    @Test
    fun noFolderYet() = assertEquals(emptyList<String>(), PipelineCache.mend(File(dir.root, "vulkan")))
}
