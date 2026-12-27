package studyapp.kitvoice

import com.k2fsa.sherpa.onnx.GenerationConfig
import com.k2fsa.sherpa.onnx.OfflineTts
import com.k2fsa.sherpa.onnx.OfflineTtsConfig
import com.k2fsa.sherpa.onnx.OfflineTtsModelConfig
import com.k2fsa.sherpa.onnx.OfflineTtsSupertonicModelConfig
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.asCoroutineDispatcher
import kotlinx.coroutines.withContext
import java.io.File
import java.security.MessageDigest
import java.util.concurrent.Executors

// Reads text aloud on the phone itself (Supertonic 3 through sherpa-onnx).
class KitVoiceModule : Module() {
  // One engine on one thread: it is not safe to call from two at once.
  private val worker = Executors.newSingleThreadExecutor().asCoroutineDispatcher()
  private var tts: OfflineTts? = null

  private fun path(uri: String) = uri.removePrefix("file://")

  private fun engine(dir: String): OfflineTts = tts ?: OfflineTts(
    config = OfflineTtsConfig(
      model = OfflineTtsModelConfig(
        supertonic = OfflineTtsSupertonicModelConfig(
          durationPredictor = "$dir/duration_predictor.int8.onnx",
          textEncoder = "$dir/text_encoder.int8.onnx",
          vectorEstimator = "$dir/vector_estimator.int8.onnx",
          vocoder = "$dir/vocoder.int8.onnx",
          ttsJson = "$dir/tts.json",
          unicodeIndexer = "$dir/unicode_indexer.bin",
          voiceStyle = "$dir/voice.bin",
        ),
        numThreads = (Runtime.getRuntime().availableProcessors() / 2).coerceIn(1, 4),
      ),
    ),
  ).also { tts = it }

  override fun definition() = ModuleDefinition {
    Name("KitVoice")

    // Writes `text` as a WAV file, spoken by voice `sid`.
    AsyncFunction("make") Coroutine { text: String, sid: Int, modelDir: String, outFile: String ->
      withContext(worker) {
        val audio = engine(path(modelDir).trimEnd('/')).generateWithConfig(
          text,
          GenerationConfig(sid = sid, numSteps = 8, silenceScale = 0.2f, extra = mapOf("lang" to "en")),
        )
        check(audio.samples.isNotEmpty()) { "The voice made no sound" }
        // Rename at the end, so a half-written file is never played.
        val part = File(path(outFile) + ".part")
        check(audio.save(part.path) && part.renameTo(File(path(outFile)))) { "Could not save the audio" }
      }
    }

    AsyncFunction("sha256") Coroutine { file: String ->
      withContext(worker) {
        val hash = MessageDigest.getInstance("SHA-256")
        File(path(file)).inputStream().use { s ->
          val buf = ByteArray(1 shl 16)
          while (true) { val n = s.read(buf); if (n < 0) break; hash.update(buf, 0, n) }
        }
        hash.digest().joinToString("") { "%02x".format(it) }
      }
    }

    OnDestroy {
      worker.executor.execute { tts?.release(); tts = null }
      worker.close()
    }
  }
}
