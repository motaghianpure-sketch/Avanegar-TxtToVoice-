import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  AudioLines,
  Loader2,
  Plus,
  Trash2,
  Volume2,
  X,
} from "lucide-react";
import {
  DIALOGUE_SAMPLES,
  PACE_OPTIONS,
  SAMPLE_SCRIPTS,
  getToneById,
  getVoiceById,
  type EngineQuality,
  type ExpressivenessLevel,
  type NarrationMode,
  type SpeakingPace,
} from "./data/catalog.ts";
import {
  analyzeAudioWaveform,
  base64ToBlob,
  deleteArchiveRecord,
  estimateReadingSeconds,
  loadArchiveRecords,
  saveArchiveRecord,
  type NarrationRecord,
} from "./utils/audio.ts";
import { WaveformPlayer } from "./components/WaveformPlayer.tsx";
import { VoiceToneInspector } from "./components/VoiceToneInspector.tsx";
import { VoiceLibraryView } from "./components/VoiceLibraryView.tsx";
import { ArchiveView } from "./components/ArchiveView.tsx";

type AppTab = "studio" | "voices" | "archive";

interface DialogueTurn {
  id: string;
  speaker: "A" | "B";
  text: string;
}

const MAX_TEXT_CHARS = 4000;

function createTurnId(): string {
  return `turn-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>("studio");
  const [mode, setMode] = useState<NarrationMode>("single");

  // Single-speaker script state
  const [scriptText, setScriptText] = useState<string>(SAMPLE_SCRIPTS[0].textFa);

  // Dual-speaker dialogue state
  const [dialogueTurns, setDialogueTurns] = useState<DialogueTurn[]>(() =>
    DIALOGUE_SAMPLES[0].turns.map((t) => ({
      id: createTurnId(),
      speaker: t.speaker,
      text: t.text,
    }))
  );

  // Voice & tone configuration
  const [selectedVoiceId, setSelectedVoiceId] = useState<string>("farhad");
  const [selectedVoiceBId, setSelectedVoiceBId] = useState<string>("negar");
  const [selectedToneId, setSelectedToneId] = useState<string>("documentary");
  const [pace, setPace] = useState<SpeakingPace>("normal");
  const [intensity, setIntensity] = useState<ExpressivenessLevel>("balanced");
  const [engine, setEngine] = useState<EngineQuality>("standard");
  const [customDirection, setCustomDirection] = useState<string>("");

  // Generation & error state
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [currentRecord, setCurrentRecord] = useState<NarrationRecord | null>(
    null
  );

  // Archive state (IndexedDB)
  const [archiveRecords, setArchiveRecords] = useState<NarrationRecord[]>([]);

  // Shared preview / archive audio playback management
  const auxAudioRef = useRef<HTMLAudioElement | null>(null);
  const auxAudioUrlRef = useRef<string | null>(null);
  const previewClientCacheRef = useRef<Map<string, { audioBase64: string; mimeType: string }>>(
    new Map()
  );
  const [previewingVoiceId, setPreviewingVoiceId] = useState<string | null>(null);
  const [loadingPreviewVoiceId, setLoadingPreviewVoiceId] = useState<string | null>(
    null
  );
  const [playingArchiveId, setPlayingArchiveId] = useState<string | null>(null);
  const [mainPlayerStopSignal, setMainPlayerStopSignal] = useState<number>(0);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    loadArchiveRecords().then((records) => {
      setArchiveRecords(records);
    });
  }, []);

  const stopAuxAudio = useCallback(() => {
    if (auxAudioRef.current) {
      auxAudioRef.current.pause();
      auxAudioRef.current.src = "";
      auxAudioRef.current = null;
    }
    if (auxAudioUrlRef.current) {
      URL.revokeObjectURL(auxAudioUrlRef.current);
      auxAudioUrlRef.current = null;
    }
    setPreviewingVoiceId(null);
    setPlayingArchiveId(null);
  }, []);

  useEffect(() => {
    return () => {
      stopAuxAudio();
    };
  }, [stopAuxAudio]);

  const playAuxBase64 = useCallback(
    (
      base64: string,
      mimeType: string,
      onEnded: () => void
    ) => {
      stopAuxAudio();
      setMainPlayerStopSignal((n) => n + 1);
      const blob = base64ToBlob(base64, mimeType);
      const url = URL.createObjectURL(blob);
      auxAudioUrlRef.current = url;
      const audio = new Audio(url);
      auxAudioRef.current = audio;
      audio.onended = () => {
        stopAuxAudio();
        onEnded();
      };
      audio.onerror = () => {
        stopAuxAudio();
        onEnded();
      };
      audio.play().catch(() => {
        stopAuxAudio();
        onEnded();
      });
    },
    [stopAuxAudio]
  );

  const handlePreviewVoice = useCallback(
    async (voiceId: string) => {
      // Toggle stop if already playing this voice
      if (previewingVoiceId === voiceId) {
        stopAuxAudio();
        return;
      }

      setErrorMsg(null);
      const cacheKey = `${voiceId}:${selectedToneId}`;
      const cached = previewClientCacheRef.current.get(cacheKey);
      if (cached) {
        setPreviewingVoiceId(voiceId);
        playAuxBase64(cached.audioBase64, cached.mimeType, () => {
          setPreviewingVoiceId(null);
        });
        return;
      }

      stopAuxAudio();
      setLoadingPreviewVoiceId(voiceId);
      try {
        const res = await fetch("/api/tts/preview", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            voiceId,
            toneId: selectedToneId,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(
            data?.error || "خطا در دریافت نمونه صدای انتخاب‌شده."
          );
        }
        previewClientCacheRef.current.set(cacheKey, {
          audioBase64: data.audioBase64,
          mimeType: data.mimeType || "audio/wav",
        });
        setPreviewingVoiceId(voiceId);
        playAuxBase64(
          data.audioBase64,
          data.mimeType || "audio/wav",
          () => setPreviewingVoiceId(null)
        );
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : "خطا در پخش نمونه صدا. دوباره تلاش کنید."
        );
      } finally {
        setLoadingPreviewVoiceId(null);
      }
    },
    [playAuxBase64, previewingVoiceId, selectedToneId, stopAuxAudio]
  );

  const handleToggleArchivePlay = useCallback(
    (record: NarrationRecord) => {
      if (playingArchiveId === record.id) {
        stopAuxAudio();
        return;
      }
      setPlayingArchiveId(record.id);
      playAuxBase64(record.audioBase64, record.mimeType, () => {
        setPlayingArchiveId(null);
      });
    },
    [playAuxBase64, playingArchiveId, stopAuxAudio]
  );

  const handleGenerate = async () => {
    setErrorMsg(null);
    stopAuxAudio();
    setMainPlayerStopSignal((n) => n + 1);

    const voiceA = getVoiceById(selectedVoiceId);
    const voiceB = getVoiceById(selectedVoiceBId);
    const tone = getToneById(selectedToneId);
    const paceLabel =
      PACE_OPTIONS.find((p) => p.id === pace)?.labelFa ?? "طبیعی";

    if (mode === "single") {
      const trimmed = scriptText.trim();
      if (!trimmed) {
        setErrorMsg("لطفاً ابتدا متن فارسی نریشن را وارد کنید.");
        return;
      }
      if (trimmed.length > MAX_TEXT_CHARS) {
        setErrorMsg(
          `طول متن بیش از حد مجاز (${MAX_TEXT_CHARS.toLocaleString("fa-IR")} کاراکتر) است.`
        );
        return;
      }
    } else {
      const validTurns = dialogueTurns.filter((t) => t.text.trim().length > 0);
      if (validTurns.length === 0) {
        setErrorMsg("لطفاً حداقل یک خط دیالوگ برای ساخت گفت‌وگو وارد کنید.");
        return;
      }
      const totalChars = validTurns.reduce((sum, t) => sum + t.text.trim().length, 0);
      if (totalChars > MAX_TEXT_CHARS) {
        setErrorMsg(
          `مجموع طول دیالوگ‌ها بیش از حد مجاز (${MAX_TEXT_CHARS.toLocaleString("fa-IR")} کاراکتر) است.`
        );
        return;
      }
    }

    setIsGenerating(true);
    try {
      const payload =
        mode === "single"
          ? {
              mode: "single",
              text: scriptText.trim(),
              voiceId: selectedVoiceId,
              toneId: selectedToneId,
              pace,
              intensity,
              engine,
              customDirection: customDirection.trim(),
            }
          : {
              mode: "dialogue",
              turns: dialogueTurns
                .filter((t) => t.text.trim().length > 0)
                .map((t) => ({ speaker: t.speaker, text: t.text.trim() })),
              voiceAId: selectedVoiceId,
              voiceBId: selectedVoiceBId,
              toneId: selectedToneId,
              pace,
              intensity,
              customDirection: customDirection.trim(),
            };

      const res = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || "در تولید فایل صوتی خطایی رخ داد.");
      }

      const audioBase64: string = data.audioBase64;
      const mimeType: string = data.mimeType || "audio/wav";
      const { durationSec, peaks } = await analyzeAudioWaveform(audioBase64, 72);

      const fullText =
        mode === "single"
          ? scriptText.trim()
          : dialogueTurns
              .filter((t) => t.text.trim())
              .map(
                (t) =>
                  `${t.speaker === "A" ? voiceA.nameFa : voiceB.nameFa}: ${t.text.trim()}`
              )
              .join("\n");

      const newRecord: NarrationRecord = {
        id: `nar-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        createdAt: Date.now(),
        mode,
        textPreview: fullText.slice(0, 180),
        fullText,
        turns:
          mode === "dialogue"
            ? dialogueTurns
                .filter((t) => t.text.trim())
                .map((t) => ({ speaker: t.speaker, text: t.text.trim() }))
            : undefined,
        voiceId: voiceA.id,
        voiceBId: mode === "dialogue" ? voiceB.id : undefined,
        voiceLabelFa:
          mode === "dialogue"
            ? `${voiceA.nameFa} و ${voiceB.nameFa}`
            : voiceA.nameFa,
        toneId: tone.id,
        toneLabelFa: tone.nameFa,
        paceLabelFa: paceLabel,
        durationSec,
        mimeType,
        audioBase64,
        peaks,
      };

      setCurrentRecord(newRecord);
      setArchiveRecords((prev) => [newRecord, ...prev]);
      await saveArchiveRecord(newRecord);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "در اتصال به سرویس تولید صدا خطایی رخ داد."
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const handleNewProject = () => {
    stopAuxAudio();
    setErrorMsg(null);
    setActiveTab("studio");
    if (mode === "single") {
      setScriptText("");
      setTimeout(() => textareaRef.current?.focus(), 50);
    } else {
      setDialogueTurns([
        { id: createTurnId(), speaker: "A", text: "" },
        { id: createTurnId(), speaker: "B", text: "" },
      ]);
    }
    setCustomDirection("");
    setCurrentRecord(null);
  };

  const handleLoadSample = (sampleId: string) => {
    const sample = SAMPLE_SCRIPTS.find((s) => s.id === sampleId);
    if (!sample) return;
    setErrorMsg(null);
    setScriptText(sample.textFa);
    setSelectedVoiceId(sample.recommendedVoiceId);
    setSelectedToneId(sample.recommendedToneId);
  };

  const handleLoadDialogueSample = (sampleId: string) => {
    const sample = DIALOGUE_SAMPLES.find((s) => s.id === sampleId);
    if (!sample) return;
    setErrorMsg(null);
    setSelectedVoiceId(sample.voiceAId);
    setSelectedVoiceBId(sample.voiceBId);
    setSelectedToneId(sample.toneId);
    setDialogueTurns(
      sample.turns.map((t) => ({
        id: createTurnId(),
        speaker: t.speaker,
        text: t.text,
      }))
    );
  };

  const handleInsertCue = (cue: string) => {
    const el = textareaRef.current;
    if (!el) {
      setScriptText((prev) => `${prev}${prev.endsWith(" ") || !prev ? "" : " "}${cue} `);
      return;
    }
    const start = el.selectionStart ?? scriptText.length;
    const end = el.selectionEnd ?? scriptText.length;
    const next =
      scriptText.slice(0, start) +
      (start > 0 && scriptText[start - 1] !== " " ? " " : "") +
      cue +
      " " +
      scriptText.slice(end);
    setScriptText(next);
    setTimeout(() => {
      el.focus();
      const pos = start + cue.length + 2;
      el.setSelectionRange(pos, pos);
    }, 0);
  };

  const handleLoadRecordIntoStudio = (record: NarrationRecord) => {
    stopAuxAudio();
    setMode(record.mode);
    setSelectedVoiceId(record.voiceId);
    if (record.voiceBId) {
      setSelectedVoiceBId(record.voiceBId);
    }
    setSelectedToneId(record.toneId);
    if (record.mode === "dialogue" && record.turns && record.turns.length > 0) {
      setDialogueTurns(
        record.turns.map((t) => ({
          id: createTurnId(),
          speaker: t.speaker,
          text: t.text,
        }))
      );
    } else {
      setScriptText(record.fullText);
    }
    setCurrentRecord(record);
    setActiveTab("studio");
  };

  const handleDeleteArchive = async (id: string) => {
    if (playingArchiveId === id) {
      stopAuxAudio();
    }
    setArchiveRecords((prev) => prev.filter((r) => r.id !== id));
    if (currentRecord?.id === id) {
      setCurrentRecord(null);
    }
    await deleteArchiveRecord(id);
  };

  const activeVoice = useMemo(
    () => getVoiceById(selectedVoiceId),
    [selectedVoiceId]
  );
  const activeVoiceB = useMemo(
    () => getVoiceById(selectedVoiceBId),
    [selectedVoiceBId]
  );
  const activeTone = useMemo(
    () => getToneById(selectedToneId),
    [selectedToneId]
  );
  const activePaceLabel =
    PACE_OPTIONS.find((p) => p.id === pace)?.labelFa ?? "طبیعی";

  const combinedTextForMetrics = useMemo(() => {
    if (mode === "single") return scriptText;
    return dialogueTurns.map((t) => t.text).join(" ");
  }, [mode, scriptText, dialogueTurns]);

  const charCount = combinedTextForMetrics.trim().length;
  const wordCount = combinedTextForMetrics
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
  const estimatedSec = estimateReadingSeconds(combinedTextForMetrics);

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F7F5] text-zinc-900">
      {/* Top Navigation Bar — Strict 3-Zone Contract */}
      <header className="bg-white border-b border-zinc-200">
        <div className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-element Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab("studio")}
            className="text-lg font-bold tracking-tight text-zinc-950 whitespace-nowrap shrink-0 cursor-pointer"
          >
            آوانگار
          </button>

          {/* Zone 2: Concise single-line nav links */}
          <nav
            aria-label="ناوبری اصلی"
            className="flex items-center gap-5 sm:gap-7 overflow-x-auto"
          >
            {[
              { id: "studio", label: "استودیو نریشن" },
              { id: "voices", label: "کتابخانه صداها" },
              {
                id: "archive",
                label:
                  archiveRecords.length > 0
                    ? `آرشیو تولیدات (${archiveRecords.length.toLocaleString("fa-IR")})`
                    : "آرشیو تولیدات",
              },
            ].map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id as AppTab)}
                  className={`relative py-5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? "text-zinc-950"
                      : "text-zinc-500 hover:text-zinc-900"
                  }`}
                >
                  {item.label}
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 bottom-0 h-[2px] bg-blue-700"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 Primary Action */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={handleNewProject}
              className="px-4 py-2 text-xs font-medium text-zinc-900 bg-zinc-100 hover:bg-zinc-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              پروژه جدید
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Viewport */}
      <main className="flex-1 w-full max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
        {errorMsg && (
          <div
            role="alert"
            className="mb-5 px-4 py-3 rounded-xl bg-red-50 border border-red-200 flex items-start justify-between gap-3 text-xs text-red-800"
          >
            <div className="flex items-start gap-2.5 leading-6">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-1" />
              <span>{errorMsg}</span>
            </div>
            <button
              type="button"
              onClick={() => setErrorMsg(null)}
              aria-label="بستن پیام خطا"
              className="text-red-500 hover:text-red-700 cursor-pointer shrink-0 mt-0.5"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {activeTab === "studio" && (
          <div className="space-y-5">
            {/* Compact Editorial Heading */}
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div>
                <h1 className="text-xl sm:text-2xl font-bold text-zinc-950 text-balance">
                  تبدیل متن فارسی به نریشن صوتی
                </h1>
                <p className="text-sm text-zinc-600 mt-1">
                  متن خود را بنویسید، صدای گوینده و لحن اجرا را تنظیم کنید و فایل صوتی استودیویی تحویل بگیرید.
                </p>
              </div>

              {/* Narration Mode Switch (Workspace toolbar, outside header) */}
              <div
                role="tablist"
                aria-label="حالت نریشن"
                className="inline-flex items-center gap-0.5 p-1 bg-zinc-200/70 rounded-lg self-start sm:self-auto"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === "single"}
                  onClick={() => {
                    setMode("single");
                    setErrorMsg(null);
                  }}
                  className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    mode === "single"
                      ? "bg-white text-zinc-900 shadow-xs"
                      : "text-zinc-600 hover:text-zinc-900"
                  }`}
                >
                  نریشن تک‌گوینده
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === "dialogue"}
                  onClick={() => {
                    setMode("dialogue");
                    setErrorMsg(null);
                  }}
                  className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    mode === "dialogue"
                      ? "bg-white text-zinc-900 shadow-xs"
                      : "text-zinc-600 hover:text-zinc-900"
                  }`}
                >
                  گفت‌وگوی دو نفره
                </button>
              </div>
            </div>

            {/* Unified Single-Elevation Studio Surface */}
            <div className="bg-white border border-zinc-200 rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 lg:divide-x lg:divide-x-reverse lg:divide-zinc-200">
              {/* Primary Column: Script Composer + Action Bar + Waveform Player */}
              <div className="lg:col-span-7 flex flex-col justify-between min-w-0">
                <div>
                  {/* Sample Scripts Quick Bar */}
                  <div className="px-6 py-3.5 border-b border-zinc-100 flex flex-wrap items-center justify-between gap-2 bg-zinc-50/40">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
                      <span className="text-zinc-500 font-medium">
                        متن‌های آماده:
                      </span>
                      {mode === "single"
                        ? SAMPLE_SCRIPTS.map((sample) => (
                            <button
                              key={sample.id}
                              type="button"
                              onClick={() => handleLoadSample(sample.id)}
                              className="text-zinc-700 hover:text-blue-700 transition-colors underline-offset-4 hover:underline whitespace-nowrap cursor-pointer"
                            >
                              {sample.labelFa}
                            </button>
                          ))
                        : DIALOGUE_SAMPLES.map((sample) => (
                            <button
                              key={sample.id}
                              type="button"
                              onClick={() =>
                                handleLoadDialogueSample(sample.id)
                              }
                              className="text-zinc-700 hover:text-blue-700 transition-colors underline-offset-4 hover:underline whitespace-nowrap cursor-pointer"
                            >
                              {sample.labelFa}
                            </button>
                          ))}
                    </div>

                    {mode === "single" && scriptText.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setScriptText("")}
                        className="text-xs text-zinc-400 hover:text-zinc-700 transition-colors whitespace-nowrap cursor-pointer"
                      >
                        پاک کردن متن
                      </button>
                    )}
                  </div>

                  {/* Composer Body */}
                  {mode === "single" ? (
                    <div className="p-6">
                      <label htmlFor="narration-script" className="sr-only">
                        متن فارسی نریشن
                      </label>
                      <textarea
                        ref={textareaRef}
                        id="narration-script"
                        rows={10}
                        maxLength={MAX_TEXT_CHARS}
                        value={scriptText}
                        onChange={(e) => setScriptText(e.target.value)}
                        placeholder="متن فارسی خود را اینجا بنویسید یا از نمونه‌های بالا انتخاب کنید..."
                        className="w-full min-h-[260px] resize-y text-[16px] leading-9 text-zinc-900 placeholder:text-zinc-400 bg-transparent focus:outline-none"
                      />

                      {/* Subtle studio cue helper + live text metrics */}
                      <div className="mt-4 pt-4 border-t border-zinc-100 flex flex-wrap items-center justify-between gap-3 text-xs text-zinc-500">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-zinc-400">درج مکث و بیان:</span>
                          <button
                            type="button"
                            onClick={() => handleInsertCue("...")}
                            className="px-2 py-1 text-zinc-600 bg-zinc-100 hover:bg-zinc-200 rounded transition-colors cursor-pointer whitespace-nowrap"
                          >
                            مکث کوتاه (...)
                          </button>
                          <button
                            type="button"
                            onClick={() => handleInsertCue("<breath>")}
                            className="px-2 py-1 text-zinc-600 bg-zinc-100 hover:bg-zinc-200 rounded transition-colors cursor-pointer whitespace-nowrap"
                          >
                            نفس طبیعی
                          </button>
                        </div>

                        <div className="flex items-center gap-2 tabular-nums">
                          <span>
                            {wordCount.toLocaleString("fa-IR")} واژه
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {charCount.toLocaleString("fa-IR")} /{" "}
                            {MAX_TEXT_CHARS.toLocaleString("fa-IR")} کاراکتر
                          </span>
                          {estimatedSec > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>
                                تخمین زمان: حدود{" "}
                                {estimatedSec.toLocaleString("fa-IR")} ثانیه
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="p-6 space-y-3">
                      <div className="space-y-3 max-h-[340px] overflow-y-auto pl-1">
                        {dialogueTurns.map((turn, idx) => {
                          const isSpeakerA = turn.speaker === "A";
                          return (
                            <div
                              key={turn.id}
                              className="flex items-start gap-3 pb-3 border-b border-zinc-100 last:border-b-0 last:pb-0"
                            >
                              <button
                                type="button"
                                onClick={() =>
                                  setDialogueTurns((prev) =>
                                    prev.map((item) =>
                                      item.id === turn.id
                                        ? {
                                            ...item,
                                            speaker:
                                              item.speaker === "A" ? "B" : "A",
                                          }
                                        : item
                                    )
                                  )
                                }
                                title="برای تغییر گوینده کلیک کنید"
                                className={`mt-1 px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                                  isSpeakerA
                                    ? "bg-blue-50 text-blue-800 hover:bg-blue-100"
                                    : "bg-zinc-100 text-zinc-800 hover:bg-zinc-200"
                                }`}
                              >
                                {isSpeakerA
                                  ? activeVoice.nameFa
                                  : activeVoiceB.nameFa}
                              </button>

                              <textarea
                                rows={2}
                                value={turn.text}
                                aria-label={`دیالوگ شماره ${idx + 1}`}
                                onChange={(e) =>
                                  setDialogueTurns((prev) =>
                                    prev.map((item) =>
                                      item.id === turn.id
                                        ? { ...item, text: e.target.value }
                                        : item
                                    )
                                  )
                                }
                                placeholder={`متن صحبت ${
                                  isSpeakerA
                                    ? activeVoice.nameFa
                                    : activeVoiceB.nameFa
                                }...`}
                                className="flex-1 text-sm leading-7 text-zinc-900 placeholder:text-zinc-400 bg-zinc-50 border border-zinc-200 rounded-lg px-3 py-2 focus:bg-white focus:border-blue-700 focus:outline-none resize-none"
                              />

                              {dialogueTurns.length > 1 && (
                                <button
                                  type="button"
                                  aria-label="حذف این دیالوگ"
                                  onClick={() =>
                                    setDialogueTurns((prev) =>
                                      prev.filter((item) => item.id !== turn.id)
                                    )
                                  }
                                  className="mt-1.5 p-1.5 text-zinc-400 hover:text-red-600 rounded transition-colors cursor-pointer shrink-0"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      <div className="pt-3 border-t border-zinc-100 flex flex-wrap items-center justify-between gap-3">
                        <button
                          type="button"
                          onClick={() =>
                            setDialogueTurns((prev) => {
                              const lastSpeaker =
                                prev[prev.length - 1]?.speaker ?? "B";
                              return [
                                ...prev,
                                {
                                  id: createTurnId(),
                                  speaker: lastSpeaker === "A" ? "B" : "A",
                                  text: "",
                                },
                              ];
                            })
                          }
                          disabled={dialogueTurns.length >= 16}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-zinc-700 bg-zinc-100 hover:bg-zinc-200 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>افزودن خط دیالوگ</span>
                        </button>

                        <div className="flex items-center gap-2 text-xs text-zinc-500 tabular-nums">
                          <span>
                            {wordCount.toLocaleString("fa-IR")} واژه
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {charCount.toLocaleString("fa-IR")} /{" "}
                            {MAX_TEXT_CHARS.toLocaleString("fa-IR")} کاراکتر
                          </span>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Primary Action Strip */}
                  <div className="px-6 py-4 border-t border-zinc-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
                      <Volume2
                        className="w-4 h-4 text-zinc-400 shrink-0"
                        aria-hidden="true"
                      />
                      <span className="font-medium text-zinc-900">
                        {mode === "dialogue"
                          ? `${activeVoice.nameFa} و ${activeVoiceB.nameFa}`
                          : activeVoice.nameFa}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>لحن {activeTone.nameFa}</span>
                      <span aria-hidden="true">·</span>
                      <span>سرعت {activePaceLabel}</span>
                    </div>

                    <button
                      type="button"
                      onClick={handleGenerate}
                      disabled={isGenerating || charCount === 0}
                      className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:bg-zinc-300 disabled:text-zinc-500 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-blue-700 focus-visible:outline-offset-2"
                    >
                      {isGenerating ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>در حال تولید صدا...</span>
                        </>
                      ) : (
                        <>
                          <AudioLines className="w-4 h-4" />
                          <span>تولید نریشن صوتی</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Integrated Mastering Waveform Audio Player */}
                <WaveformPlayer
                  record={currentRecord}
                  isGenerating={isGenerating}
                  onPlaybackStart={stopAuxAudio}
                  stopSignal={mainPlayerStopSignal}
                />
              </div>

              {/* Secondary Column: Voice & Tone Inspector */}
              <div className="lg:col-span-5 bg-zinc-50/40 min-w-0">
                <VoiceToneInspector
                  mode={mode}
                  selectedVoiceId={selectedVoiceId}
                  onSelectVoice={setSelectedVoiceId}
                  selectedVoiceBId={selectedVoiceBId}
                  onSelectVoiceB={setSelectedVoiceBId}
                  selectedToneId={selectedToneId}
                  onSelectTone={setSelectedToneId}
                  pace={pace}
                  onSelectPace={setPace}
                  intensity={intensity}
                  onSelectIntensity={setIntensity}
                  engine={engine}
                  onSelectEngine={setEngine}
                  customDirection={customDirection}
                  onChangeCustomDirection={setCustomDirection}
                  previewingVoiceId={previewingVoiceId}
                  loadingPreviewVoiceId={loadingPreviewVoiceId}
                  onPreviewVoice={handlePreviewVoice}
                />
              </div>
            </div>
          </div>
        )}

        {activeTab === "voices" && (
          <VoiceLibraryView
            selectedVoiceId={selectedVoiceId}
            selectedToneId={selectedToneId}
            onSelectTone={setSelectedToneId}
            onUseVoiceInStudio={(voiceId) => {
              setSelectedVoiceId(voiceId);
              setActiveTab("studio");
            }}
            previewingVoiceId={previewingVoiceId}
            loadingPreviewVoiceId={loadingPreviewVoiceId}
            onPreviewVoice={handlePreviewVoice}
          />
        )}

        {activeTab === "archive" && (
          <ArchiveView
            records={archiveRecords}
            playingArchiveId={playingArchiveId}
            onTogglePlayRecord={handleToggleArchivePlay}
            onLoadIntoStudio={handleLoadRecordIntoStudio}
            onDeleteRecord={handleDeleteArchive}
            onGoToStudio={() => setActiveTab("studio")}
          />
        )}
      </main>

      {/* Quiet Editorial Footer */}
      <footer className="border-t border-zinc-200 bg-white mt-auto">
        <div className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-zinc-500">
          <span>آوانگار — استودیو تبدیل متن به گفتار و نریشن فارسی</span>
          <span>خروجی صوتی با کیفیت WAV 24kHz · ذخیره‌سازی محلی در مرورگر</span>
        </div>
      </footer>
    </div>
  );
}
