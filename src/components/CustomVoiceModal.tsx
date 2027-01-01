import React, { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  Loader2,
  Mic,
  RotateCcw,
  Square,
  Upload,
  X,
} from "lucide-react";
import type {
  GeminiVoiceName,
  SpeakingPace,
  VoiceGender,
  VoiceProfile,
} from "../data/catalog.ts";
import { apiFetchJson } from "../utils/api.ts";

interface CustomVoiceModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaveVoice: (voice: VoiceProfile) => void;
}

interface AnalysisResult {
  gender: VoiceGender;
  geminiVoice: GeminiVoiceName;
  timbreFa: string;
  bestForFa: string;
  recommendedPace: SpeakingPace;
  summaryFa: string;
  personaPrompt: string;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result;
      if (typeof result !== "string") {
        reject(new Error("خطا در خواندن فایل صوتی."));
        return;
      }
      const commaIdx = result.indexOf(",");
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error("خطا در خواندن فایل صوتی."));
    reader.readAsDataURL(blob);
  });
}

function formatSeconds(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export const CustomVoiceModal: React.FC<CustomVoiceModalProps> = ({
  isOpen,
  onClose,
  onSaveVoice,
}) => {
  const [voiceName, setVoiceName] = useState("صدای من");
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [audioLevel, setAudioLevel] = useState(0);
  const [sampleBlob, setSampleBlob] = useState<Blob | null>(null);
  const [sampleMime, setSampleMime] = useState<string>("audio/webm");
  const [sampleUrl, setSampleUrl] = useState<string | null>(null);
  const [sampleLabel, setSampleLabel] = useState<string>("");

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const cleanupRecording = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (rafRef.current) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setAudioLevel(0);
    setIsRecording(false);
  };

  useEffect(() => {
    if (!isOpen) {
      if (
        mediaRecorderRef.current &&
        mediaRecorderRef.current.state !== "inactive"
      ) {
        mediaRecorderRef.current.stop();
      }
      cleanupRecording();
    }
  }, [isOpen]);

  useEffect(() => {
    return () => {
      cleanupRecording();
      if (sampleUrl) {
        URL.revokeObjectURL(sampleUrl);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!isOpen) return null;

  const replaceSampleUrl = (nextBlob: Blob | null) => {
    if (sampleUrl) {
      URL.revokeObjectURL(sampleUrl);
    }
    if (nextBlob) {
      setSampleUrl(URL.createObjectURL(nextBlob));
    } else {
      setSampleUrl(null);
    }
  };

  const resetSample = () => {
    cleanupRecording();
    setSampleBlob(null);
    setSampleLabel("");
    setRecordSeconds(0);
    setAnalysis(null);
    setErrorMsg(null);
    replaceSampleUrl(null);
  };

  const startRecording = async () => {
    setErrorMsg(null);
    setAnalysis(null);

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setErrorMsg(
        "مرورگر شما از ضبط صدا پشتیبانی نمی‌کند. می‌توانید یک فایل صوتی آماده آپلود کنید."
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const preferredMime = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/webm")
        ? "audio/webm"
        : MediaRecorder.isTypeSupported("audio/mp4")
        ? "audio/mp4"
        : "";

      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      mediaRecorderRef.current = recorder;

      // Setup live microphone level visualizer
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      const dataArray = new Uint8Array(analyser.frequencyBinCount);

      const tickMeter = () => {
        analyser.getByteFrequencyData(dataArray);
        let sum = 0;
        for (let i = 0; i < dataArray.length; i++) {
          sum += dataArray[i];
        }
        const avg = sum / dataArray.length / 255;
        setAudioLevel(Math.min(1, avg * 2.4));
        rafRef.current = window.requestAnimationFrame(tickMeter);
      };
      rafRef.current = window.requestAnimationFrame(tickMeter);

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const mime = (recorder.mimeType || "audio/webm").split(";")[0];
        const blob = new Blob(chunksRef.current, { type: mime });
        cleanupRecording();
        if (blob.size > 0) {
          setSampleBlob(blob);
          setSampleMime(mime);
          setSampleLabel("صدای ضبط‌شده با میکروفون");
          replaceSampleUrl(blob);
        }
      };

      recorder.start();
      setIsRecording(true);
      setRecordSeconds(0);

      timerRef.current = window.setInterval(() => {
        setRecordSeconds((prev) => {
          if (prev >= 29) {
            if (recorder.state !== "inactive") {
              recorder.stop();
            }
            return 30;
          }
          return prev + 1;
        });
      }, 1000);
    } catch {
      cleanupRecording();
      setErrorMsg(
        "دسترسی به میکروفون داده نشد. لطفاً اجازه دسترسی میکروفون را در مرورگر فعال کنید یا یک فایل صوتی آپلود نمایید."
      );
    }
  };

  const stopRecording = () => {
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== "inactive"
    ) {
      mediaRecorderRef.current.stop();
    } else {
      cleanupRecording();
    }
  };

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setErrorMsg(null);
    setAnalysis(null);

    if (file.size > 8 * 1024 * 1024) {
      setErrorMsg("حجم فایل صوتی نباید بیشتر از ۸ مگابایت باشد.");
      return;
    }

    const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
    const extMimeMap: Record<string, string> = {
      wav: "audio/wav",
      mp3: "audio/mpeg",
      m4a: "audio/mp4",
      mp4: "audio/mp4",
      ogg: "audio/ogg",
      opus: "audio/opus",
      webm: "audio/webm",
      aac: "audio/aac",
      flac: "audio/flac",
      "3gp": "audio/3gpp",
      amr: "audio/amr",
    };
    const mime = (file.type || extMimeMap[ext] || "audio/mpeg").split(";")[0];
    setSampleBlob(file);
    setSampleMime(mime);
    setSampleLabel(file.name);
    replaceSampleUrl(file);
  };

  const handleAnalyze = async () => {
    if (!sampleBlob) {
      setErrorMsg("لطفاً ابتدا چند ثانیه از صدای خود را ضبط یا آپلود کنید.");
      return;
    }
    setErrorMsg(null);
    setIsAnalyzing(true);
    try {
      const audioBase64 = await blobToBase64(sampleBlob);
      const data = await apiFetchJson<AnalysisResult>("/api/voice-profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(60_000),
        body: JSON.stringify({
          audioBase64,
          mimeType: sampleMime,
          label: voiceName.trim(),
        }),
      });
      setAnalysis(data);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "در تحلیل نمونه صوتی خطایی رخ داد. دوباره تلاش کنید."
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleConfirmSave = () => {
    if (!analysis) return;
    const cleanName = voiceName.trim() || "صدای من";
    const newVoice: VoiceProfile = {
      id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      nameFa: cleanName,
      gender: analysis.gender,
      genderLabelFa: analysis.gender === "male" ? "صدای مرد" : "صدای زن",
      geminiVoice: analysis.geminiVoice,
      prefersStudioEngine: true,
      timbreFa: analysis.timbreFa,
      bestForFa: analysis.bestForFa,
      descriptionFa: analysis.summaryFa,
      personaPrompt: analysis.personaPrompt,
      previewTextFa: `سلام، من با الگوی صوتی «${cleanName}» آماده خواندن متن‌های فارسی شما با حس و لحن نزدیک به نمونه صوتی شما هستم.`,
      isCustom: true,
      createdAt: Date.now(),
      recommendedPace: analysis.recommendedPace,
    };
    onSaveVoice(newVoice);
    resetSample();
    setVoiceName("صدای من");
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="custom-voice-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isRecording && !isAnalyzing) {
          onClose();
        }
      }}
    >
      <div className="w-full max-w-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl shadow-xl overflow-hidden max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-zinc-200 dark:border-zinc-800">
          <div>
            <h2
              id="custom-voice-title"
              className="text-base font-bold text-zinc-900 dark:text-zinc-100"
            >
              ساخت صدای اختصاصی از روی نمونه صوتی
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              ۵ تا ۱۵ ثانیه صحبت کنید تا الگوی صدای متناسب با شما طراحی شود.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن"
            className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-5 overflow-y-auto">
          {/* Transparency Notice */}
          <div className="px-3.5 py-2.5 rounded-lg bg-zinc-50 dark:bg-zinc-800/70 border border-zinc-200 dark:border-zinc-700 text-xs text-zinc-600 dark:text-zinc-300 leading-6">
            سرویس فعلی شبیه‌سازی بیومتریک دقیق (کلون کامل صدا) انجام نمی‌دهد؛ بلکه با تحلیل طنین، زیر و بمی، سرعت و لحن صدای ضبط‌شده شما، نزدیک‌ترین الگوی صوتی اختصاصی را طراحی می‌کند.
          </div>

          {/* Voice Label Input */}
          <div>
            <label
              htmlFor="custom-voice-name"
              className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5"
            >
              نام صدای اختصاصی
            </label>
            <input
              id="custom-voice-name"
              type="text"
              maxLength={32}
              value={voiceName}
              onChange={(e) => setVoiceName(e.target.value)}
              placeholder="مثلاً: صدای خودم، صدای رادیویی..."
              className="w-full px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 rounded-lg placeholder:text-zinc-400 focus:outline-none focus:border-blue-600 dark:focus:border-blue-500"
            />
          </div>

          {/* Recorder / Uploader Panel */}
          <div className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 space-y-4">
            {!sampleBlob ? (
              <>
                <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-6">
                  پیشنهاد برای خواندن در محیط آرام: «سلام، این نمونه صدای من است. دوست دارم متن‌های فارسی من با طنین گرم، سرعت متعادل و لحن طبیعی روایت شوند.»
                </p>

                {/* Live level bar when recording */}
                {isRecording && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-red-600 dark:text-red-400">
                        در حال ضبط صدا...
                      </span>
                      <span
                        dir="ltr"
                        className="font-mono text-zinc-700 dark:text-zinc-300 tabular-nums"
                      >
                        {formatSeconds(recordSeconds)} / 00:30
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                      <div
                        className="h-full bg-red-600 dark:bg-red-500 transition-[width] duration-75"
                        style={{ width: `${Math.max(4, Math.round(audioLevel * 100))}%` }}
                      />
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2.5">
                  {isRecording ? (
                    <button
                      type="button"
                      onClick={stopRecording}
                      className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <Square className="w-3.5 h-3.5 fill-current" />
                      <span>پایان ضبط</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={startRecording}
                      className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <Mic className="w-4 h-4" />
                      <span>شروع ضبط با میکروفون</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isRecording}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-zinc-800 dark:text-zinc-200 bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>آپلود فایل صوتی</span>
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="audio/*"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                </div>
              </>
            ) : (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-zinc-800 dark:text-zinc-200 truncate">
                    {sampleLabel}
                  </span>
                  <button
                    type="button"
                    onClick={resetSample}
                    disabled={isAnalyzing}
                    className="inline-flex items-center gap-1 text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>ضبط مجدد</span>
                  </button>
                </div>

                {sampleUrl && (
                  <audio
                    src={sampleUrl}
                    controls
                    className="w-full h-9"
                    preload="metadata"
                  />
                )}

                {!analysis && (
                  <button
                    type="button"
                    onClick={handleAnalyze}
                    disabled={isAnalyzing}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-zinc-900 hover:bg-zinc-800 dark:bg-blue-600 dark:hover:bg-blue-700 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
                  >
                    {isAnalyzing ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>در حال تحلیل ویژگی‌های صدای شما...</span>
                      </>
                    ) : (
                      <span>تحلیل صدا و ساخت الگوی اختصاصی</span>
                    )}
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Analysis Result */}
          {analysis && (
            <div className="p-4 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800/70 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-blue-900 dark:text-blue-200">
                <Check className="w-4 h-4 text-blue-700 dark:text-blue-400" />
                <span>الگوی صوتی با موفقیت استخراج شد</span>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-blue-800/90 dark:text-blue-200/80">
                <span>
                  {analysis.gender === "male" ? "صدای مرد" : "صدای زن"}
                </span>
                <span aria-hidden="true">·</span>
                <span>{analysis.timbreFa}</span>
                <span aria-hidden="true">·</span>
                <span>
                  سرعت پیشنهادی:{" "}
                  {analysis.recommendedPace === "slow"
                    ? "آهسته"
                    : analysis.recommendedPace === "fast"
                    ? "تندتر"
                    : "طبیعی"}
                </span>
              </div>
              <p className="text-xs text-zinc-700 dark:text-zinc-300 leading-6">
                {analysis.summaryFa}
              </p>
            </div>
          )}

          {/* Error Feedback */}
          {errorMsg && (
            <div
              role="alert"
              className="px-3.5 py-2.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/70 flex items-start gap-2 text-xs text-red-800 dark:text-red-200 leading-6"
            >
              <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2.5 px-5 py-3.5 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/60">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 rounded-lg transition-colors cursor-pointer"
          >
            انصراف
          </button>
          <button
            type="button"
            onClick={handleConfirmSave}
            disabled={!analysis}
            className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-700 disabled:bg-zinc-300 dark:disabled:bg-zinc-700 disabled:text-zinc-500 dark:disabled:text-zinc-400 rounded-lg transition-colors cursor-pointer"
          >
            افزودن به فهرست صداها
          </button>
        </div>
      </div>
    </div>
  );
};
