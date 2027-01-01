package ir.avanegar.studio

import android.content.res.AssetManager
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import android.util.Base64
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.k2fsa.sherpa.onnx.OfflineTts
import com.k2fsa.sherpa.onnx.OfflineTtsConfig
import com.k2fsa.sherpa.onnx.OfflineTtsModelConfig
import com.k2fsa.sherpa.onnx.OfflineTtsVitsModelConfig
import java.io.File
import java.io.FileOutputStream
import java.util.Locale
import java.util.UUID
import java.util.concurrent.Executors

@CapacitorPlugin(name = "OfflineVoices")
class OfflineVoicesPlugin : Plugin() {

    private val executor = Executors.newSingleThreadExecutor()

    private val allowedPacks = mapOf(
        "fa_ir_amir_medium" to "امیر (آفلاین)",
        "fa_ir_gyro_medium" to "ژیرو (آفلاین)"
    )

    private var activePackId: String? = null
    private var offlineTts: OfflineTts? = null

    @Volatile
    private var systemTts: TextToSpeech? = null

    @Volatile
    private var systemTtsReady = false

    private val packsRootDir: File
        get() {
            val dir = File(context.filesDir, "offline_voices")
            if (!dir.exists()) dir.mkdirs()
            return dir
        }

    private fun assetFolderExists(assetPath: String): Boolean {
        return try {
            val items = context.assets.list(assetPath)
            items != null && items.contains("model.onnx") && items.contains("tokens.txt")
        } catch (_: Exception) {
            false
        }
    }

    private fun copyAssetTree(
        assetManager: AssetManager,
        assetPath: String,
        targetDir: File
    ) {
        val children = assetManager.list(assetPath) ?: return
        if (children.isEmpty()) {
            targetDir.parentFile?.mkdirs()
            assetManager.open(assetPath).use { input ->
                FileOutputStream(targetDir).use { output ->
                    input.copyTo(output, bufferSize = 32 * 1024)
                    output.flush()
                }
            }
            return
        }

        if (!targetDir.exists()) targetDir.mkdirs()
        for (child in children) {
            val childAsset = "$assetPath/$child"
            val childTarget = File(targetDir, child)
            copyAssetTree(assetManager, childAsset, childTarget)
        }
    }

    private fun ensurePackExtracted(packId: String): File {
        val destDir = File(packsRootDir, packId)
        val marker = File(destDir, ".ready")
        val modelFile = File(destDir, "model.onnx")
        val tokensFile = File(destDir, "tokens.txt")
        val dataDir = File(destDir, "espeak-ng-data")

        if (marker.exists() && modelFile.exists() && tokensFile.exists() && dataDir.exists()) {
            return destDir
        }

        val assetPath = "offline_voices/$packId"
        if (!assetFolderExists(assetPath)) {
            throw IllegalStateException("مدل آفلاین این صدا داخل فایل نصب یافت نشد.")
        }

        if (destDir.exists()) {
            destDir.deleteRecursively()
        }
        destDir.mkdirs()

        copyAssetTree(context.assets, assetPath, destDir)

        if (!modelFile.exists() || !tokensFile.exists()) {
            throw IllegalStateException("استخراج فایل‌های مدل آفلاین کامل نشد.")
        }

        marker.writeText("ok", Charsets.UTF_8)
        return destDir
    }

    private fun getOrCreateTts(packId: String): OfflineTts {
        val current = offlineTts
        if (current != null && activePackId == packId) {
            return current
        }

        try {
            current?.release()
        } catch (_: Exception) {
            // Safe release
        }
        offlineTts = null
        activePackId = null

        val packDir = ensurePackExtracted(packId)
        val modelPath = File(packDir, "model.onnx").absolutePath
        val tokensPath = File(packDir, "tokens.txt").absolutePath
        val dataDirPath = File(packDir, "espeak-ng-data").absolutePath

        val threads = Runtime.getRuntime().availableProcessors().coerceIn(2, 4)

        val vitsConfig = OfflineTtsVitsModelConfig(
            model = modelPath,
            lexicon = "",
            tokens = tokensPath,
            dataDir = dataDirPath,
            noiseScale = 0.667f,
            noiseScaleW = 0.8f,
            lengthScale = 1.0f
        )

        val modelConfig = OfflineTtsModelConfig(
            vits = vitsConfig,
            numThreads = threads,
            debug = false,
            provider = "cpu"
        )

        val ttsConfig = OfflineTtsConfig(
            model = modelConfig,
            maxNumSentences = 2,
            silenceScale = 0.25f
        )

        val instance = OfflineTts(assetManager = null, config = ttsConfig)
        offlineTts = instance
        activePackId = packId
        return instance
    }

    @PluginMethod
    fun listBundledPacks(call: PluginCall) {
        executor.execute {
            val packs = JSArray()
            for ((packId, nameFa) in allowedPacks) {
                val assetReady = assetFolderExists("offline_voices/$packId")
                val extractedDir = File(packsRootDir, packId)
                val extractedModel = File(extractedDir, "model.onnx")
                val totalBytes = if (extractedModel.exists()) {
                    extractedModel.length()
                } else {
                    63L * 1024L * 1024L
                }

                packs.put(
                    JSObject().apply {
                        put("id", packId)
                        put("nameFa", nameFa)
                        put("totalBytes", totalBytes)
                        put("bundled", assetReady)
                        put("ready", assetReady)
                    }
                )
            }
            call.resolve(JSObject().put("packs", packs))
        }
    }

    @PluginMethod
    fun synthesizeOffline(call: PluginCall) {
        val packId = call.getString("packId")?.trim().orEmpty()
        val text = call.getString("text")?.trim().orEmpty()
        val speed = (call.getDouble("speed") ?: 1.0).toFloat().coerceIn(0.6f, 1.5f)

        if (!allowedPacks.containsKey(packId)) {
            call.reject("صدای آفلاین انتخاب‌شده معتبر نیست.")
            return
        }
        if (text.isEmpty()) {
            call.reject("لطفاً ابتدا متن فارسی را وارد کنید.")
            return
        }
        if (text.length > 4000) {
            call.reject("متن برای تولید آفلاین بسیار طولانی است. لطفاً متن را تقسیم کنید.")
            return
        }

        executor.execute {
            val tempWav = File(context.cacheDir, "offline_${UUID.randomUUID()}.wav")
            try {
                val engine = getOrCreateTts(packId)
                val audio = engine.generate(text = text, sid = 0, speed = speed)
                if (audio.samples.isEmpty()) {
                    throw IllegalStateException("خروجی صوتی خالی تولید شد.")
                }

                val saved = audio.save(tempWav.absolutePath)
                if (!saved || !tempWav.exists()) {
                    throw IllegalStateException("ذخیره فایل صوتی آفلاین ناموفق بود.")
                }

                val bytes = tempWav.readBytes()
                val base64 = Base64.encodeToString(bytes, Base64.NO_WRAP)
                val durationSec =
                    audio.samples.size.toDouble() / audio.sampleRate.coerceAtLeast(1).toDouble()

                call.resolve(
                    JSObject().apply {
                        put("audioBase64", base64)
                        put("mimeType", "audio/wav")
                        put("durationSec", durationSec)
                    }
                )
            } catch (e: Throwable) {
                call.reject(
                    e.localizedMessage
                        ?: "تولید فایل صوتی آفلاین با خطا مواجه شد."
                )
            } finally {
                if (tempWav.exists()) tempWav.delete()
            }
        }
    }

    private fun ensureSystemTts(
        onReady: (TextToSpeech) -> Unit,
        onError: (String) -> Unit
    ) {
        val current = systemTts
        if (current != null && systemTtsReady) {
            onReady(current)
            return
        }
        val act = activity
        if (act == null) {
            onError("موتور گفتار دستگاه در دسترس نیست.")
            return
        }
        act.runOnUiThread {
            if (systemTts == null) {
                systemTts = TextToSpeech(context.applicationContext) { status ->
                    systemTtsReady = status == TextToSpeech.SUCCESS
                    val engine = systemTts
                    if (systemTtsReady && engine != null) {
                        onReady(engine)
                    } else {
                        onError("راه‌اندازی موتور گفتار آفلاین اندروید ناموفق بود.")
                    }
                }
            } else if (systemTtsReady) {
                onReady(systemTts!!)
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

        ensureSystemTts(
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
            systemTts?.stop()
        } catch (_: Exception) {
            // Safe cleanup
        }
        call.resolve(JSObject().put("stopped", true))
    }

    override fun handleOnDestroy() {
        try {
            offlineTts?.release()
        } catch (_: Exception) {
            // Safe release
        }
        offlineTts = null
        activePackId = null
        try {
            systemTts?.stop()
            systemTts?.shutdown()
        } catch (_: Exception) {
            // Safe shutdown
        }
        systemTts = null
        systemTtsReady = false
        executor.shutdownNow()
        super.handleOnDestroy()
    }
}
