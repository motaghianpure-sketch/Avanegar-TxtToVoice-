package ir.avanegar.studio

import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.util.Locale
import java.util.UUID
import java.util.concurrent.Executors

@CapacitorPlugin(name = "OfflineVoices")
class OfflineVoicesPlugin : Plugin(), TextToSpeech.OnInitListener {

    private val executor = Executors.newSingleThreadExecutor()
    private val safeIdRegex = Regex("^[a-zA-Z0-9_-]{2,64}$")
    private val safeFileRegex = Regex("^[a-zA-Z0-9._-]{2,128}$")

    @Volatile
    private var tts: TextToSpeech? = null

    @Volatile
    private var ttsReady = false

    private val packsRootDir: File
        get() {
            val dir = File(context.filesDir, "offline_voices")
            if (!dir.exists()) dir.mkdirs()
            return dir
        }

    private fun resolvePackDir(packId: String): File? {
        if (!safeIdRegex.matches(packId)) return null
        val rootCanonical = packsRootDir.canonicalPath
        val candidate = File(packsRootDir, packId)
        val candidateCanonical = candidate.canonicalPath
        if (!candidateCanonical.startsWith(rootCanonical + File.separator)) {
            return null
        }
        return candidate
    }

    private fun isHttpsUrl(raw: String): Boolean {
        return try {
            val url = URL(raw)
            url.protocol.equals("https", ignoreCase = true) && !url.host.isNullOrBlank()
        } catch (_: Exception) {
            false
        }
    }

    private fun downloadToFile(
        urlString: String,
        targetFile: File,
        packId: String,
        stage: String
    ): Long {
        val tempFile = File(targetFile.parentFile, "${targetFile.name}.part")
        val conn = (URL(urlString).openConnection() as HttpURLConnection).apply {
            requestMethod = "GET"
            connectTimeout = 15_000
            readTimeout = 60_000
            instanceFollowRedirects = true
        }

        try {
            val code = conn.responseCode
            if (code !in 200..299) {
                throw IllegalStateException("خطا در دانلود فایل ($code)")
            }

            // Ensure redirect did not downgrade to cleartext HTTP
            if (!conn.url.protocol.equals("https", ignoreCase = true)) {
                throw SecurityException("دانلود تنها از طریق HTTPS مجاز است.")
            }

            val totalBytes = conn.contentLengthLong.coerceAtLeast(0L)
            var loaded = 0L
            var lastPercent = -1

            conn.inputStream.use { input ->
                FileOutputStream(tempFile).use { output ->
                    val buffer = ByteArray(16 * 1024)
                    while (true) {
                        val read = input.read(buffer)
                        if (read == -1) break
                        output.write(buffer, 0, read)
                        loaded += read

                        val percent = if (totalBytes > 0) {
                            ((loaded * 100L) / totalBytes).toInt().coerceIn(0, 99)
                        } else {
                            0
                        }
                        if (percent != lastPercent) {
                            lastPercent = percent
                            notifyListeners(
                                "downloadProgress",
                                JSObject().apply {
                                    put("packId", packId)
                                    put("loadedBytes", loaded)
                                    put("totalBytes", totalBytes)
                                    put("percent", percent)
                                    put("stage", stage)
                                }
                            )
                        }
                    }
                    output.flush()
                }
            }

            if (targetFile.exists()) targetFile.delete()
            if (!tempFile.renameTo(targetFile)) {
                throw IllegalStateException("ذخیره فایل در حافظه دستگاه ناموفق بود.")
            }

            notifyListeners(
                "downloadProgress",
                JSObject().apply {
                    put("packId", packId)
                    put("loadedBytes", loaded)
                    put("totalBytes", if (totalBytes > 0) totalBytes else loaded)
                    put("percent", 100)
                    put("stage", stage)
                }
            )
            return loaded
        } catch (e: Exception) {
            if (tempFile.exists()) tempFile.delete()
            throw e
        } finally {
            conn.disconnect()
        }
    }

    @PluginMethod
    fun listInstalledPacks(call: PluginCall) {
        executor.execute {
            val result = JSArray()
            val dirs = packsRootDir.listFiles { file -> file.isDirectory } ?: emptyArray()
            dirs.forEach { dir ->
                val metaFile = File(dir, "meta.json")
                if (!metaFile.exists()) return@forEach
                try {
                    val meta = JSONObject(metaFile.readText(Charsets.UTF_8))
                    val modelFileName = meta.optString("modelFileName")
                    val configFileName = meta.optString("configFileName")
                    if (!safeFileRegex.matches(modelFileName) || !safeFileRegex.matches(configFileName)) {
                        return@forEach
                    }
                    val modelFile = File(dir, modelFileName)
                    val configFile = File(dir, configFileName)
                    if (!modelFile.exists() || !configFile.exists()) return@forEach

                    val item = JSObject().apply {
                        put("id", meta.optString("id", dir.name))
                        put("nameFa", meta.optString("nameFa", dir.name))
                        put("modelFileName", modelFileName)
                        put("configFileName", configFileName)
                        put("totalBytes", modelFile.length() + configFile.length())
                        put("installedAt", meta.optLong("installedAt", dir.lastModified()))
                    }
                    result.put(item)
                } catch (_: Exception) {
                    // Skip corrupted metadata directories
                }
            }
            call.resolve(JSObject().put("packs", result))
        }
    }

    @PluginMethod
    fun downloadPack(call: PluginCall) {
        val packId = call.getString("packId")?.trim().orEmpty()
        val nameFa = call.getString("nameFa")?.trim().orEmpty().ifEmpty { packId }
        val modelUrl = call.getString("modelUrl")?.trim().orEmpty()
        val configUrl = call.getString("configUrl")?.trim().orEmpty()
        val modelFileName = call.getString("modelFileName")?.trim().orEmpty()
        val configFileName = call.getString("configFileName")?.trim().orEmpty()

        val packDir = resolvePackDir(packId)
        if (packDir == null) {
            call.reject("شناسه بسته صدا معتبر نیست.")
            return
        }
        if (!safeFileRegex.matches(modelFileName) || !safeFileRegex.matches(configFileName)) {
            call.reject("نام فایل‌های مدل معتبر نیست.")
            return
        }
        if (!isHttpsUrl(modelUrl) || !isHttpsUrl(configUrl)) {
            call.reject("دانلود بسته صدا فقط از نشانی‌های HTTPS مجاز است.")
            return
        }

        executor.execute {
            try {
                if (!packDir.exists()) packDir.mkdirs()
                val modelFile = File(packDir, modelFileName)
                val configFile = File(packDir, configFileName)

                val modelBytes = downloadToFile(modelUrl, modelFile, packId, "model")
                val configBytes = downloadToFile(configUrl, configFile, packId, "config")

                // Validate downloaded JSON config before finalizing
                JSONObject(configFile.readText(Charsets.UTF_8))

                val installedAt = System.currentTimeMillis()
                val meta = JSONObject().apply {
                    put("id", packId)
                    put("nameFa", nameFa)
                    put("modelFileName", modelFileName)
                    put("configFileName", configFileName)
                    put("totalBytes", modelBytes + configBytes)
                    put("installedAt", installedAt)
                }
                File(packDir, "meta.json").writeText(meta.toString(), Charsets.UTF_8)

                call.resolve(
                    JSObject().apply {
                        put("id", packId)
                        put("totalBytes", modelBytes + configBytes)
                        put("installedAt", installedAt)
                    }
                )
            } catch (e: Exception) {
                call.reject(
                    e.localizedMessage ?: "دانلود بسته صدای آفلاین ناموفق بود."
                )
            }
        }
    }

    @PluginMethod
    fun deletePack(call: PluginCall) {
        val packId = call.getString("packId")?.trim().orEmpty()
        val packDir = resolvePackDir(packId)
        if (packDir == null) {
            call.reject("شناسه بسته صدا معتبر نیست.")
            return
        }

        executor.execute {
            val deleted = if (packDir.exists()) packDir.deleteRecursively() else true
            call.resolve(JSObject().put("deleted", deleted))
        }
    }

    override fun onInit(status: Int) {
        ttsReady = status == TextToSpeech.SUCCESS
    }

    private fun ensureTts(onReady: (TextToSpeech) -> Unit, onError: (String) -> Unit) {
        val current = tts
        if (current != null && ttsReady) {
            onReady(current)
            return
        }
        val act = activity
        if (act == null) {
            onError("موتور گفتار دستگاه در دسترس نیست.")
            return
        }
        act.runOnUiThread {
            if (tts == null) {
                tts = TextToSpeech(context.applicationContext) { status ->
                    ttsReady = status == TextToSpeech.SUCCESS
                    val engine = tts
                    if (ttsReady && engine != null) {
                        onReady(engine)
                    } else {
                        onError("راه‌اندازی موتور گفتار آفلاین اندروید ناموفق بود.")
                    }
                }
            } else if (ttsReady) {
                onReady(tts!!)
            } else {
                onError("موتور گفتار آفلاین هنوز آماده نشده است.")
            }
        }
    }

    @PluginMethod
    fun speakWithDeviceTts(call: PluginCall) {
        val text = call.getString("text")?.trim().orEmpty()
        val rate = (call.getDouble("rate") ?: 1.0).toFloat().coerceIn(0.6f, 1.6f)
        if (text.isEmpty()) {
            call.reject("متنی برای خواندن آفلاین ارسال نشده است.")
            return
        }

        ensureTts(
            onReady = { engine ->
                val faLocale = Locale("fa", "IR")
                val langStatus = engine.isLanguageAvailable(faLocale)
                val usedFallback = langStatus < TextToSpeech.LANG_AVAILABLE
                if (!usedFallback) {
                    engine.language = faLocale
                }
                engine.setSpeechRate(rate)
                val utteranceId = UUID.randomUUID().toString()
                var settled = false

                engine.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
                    override fun onStart(id: String?) {}
                    override fun onDone(id: String?) {
                        if (id == utteranceId && !settled) {
                            settled = true
                            call.resolve(
                                JSObject().apply {
                                    put("spoken", true)
                                    put("usedFallbackLocale", usedFallback)
                                }
                            )
                        }
                    }

                    @Deprecated("Deprecated in Java")
                    override fun onError(id: String?) {
                        if (id == utteranceId && !settled) {
                            settled = true
                            call.reject("پخش متن با موتور گفتار دستگاه ناموفق بود.")
                        }
                    }
                })

                engine.speak(text, TextToSpeech.QUEUE_FLUSH, null, utteranceId)
            },
            onError = { msg -> call.reject(msg) }
        )
    }

    @PluginMethod
    fun stopDeviceTts(call: PluginCall) {
        try {
            tts?.stop()
        } catch (_: Exception) {
            // Safe cleanup
        }
        call.resolve(JSObject().put("stopped", true))
    }

    override fun handleOnDestroy() {
        try {
            tts?.stop()
            tts?.shutdown()
        } catch (_: Exception) {
            // Ignore shutdown errors
        }
        tts = null
        ttsReady = false
        executor.shutdownNow()
        super.handleOnDestroy()
    }
}
