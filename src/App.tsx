import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  AudioLines,
  Loader2,
  Moon,
  Plus,
  Scissors,
  Square,
  Sun,
  Trash2,
  Volume2,
  WifiOff,
  X,
} from "lucide-react";
import {
  DIALOGUE_SAMPLES,
  PACE_OPTIONS,
  SAMPLE_SCRIPTS,
  getToneById,
  getVoiceById,
  loadCustomVoices,
  saveCustomVoices,
  type EngineQuality,
  type ExpressivenessLevel,
  type NarrationMode,
  type SpeakingPace,
  type VoiceProfile,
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
import {
  HARD_TEXT_LIMIT,
  SAFE_SPLIT_LIMIT,
  analyzeAndSplitPersianText,
  analyzeDialogueSplit,
  type DialogueSplitChunk,
  type SplitTextChunk,
} from "./utils/textSplitter.ts";
import { WaveformPlayer } from "./components/WaveformPlayer.tsx";
import { VoiceToneInspector } from "./components/VoiceToneInspector.tsx";
import { VoiceLibraryView } from "./components/VoiceLibraryView.tsx";
import { ArchiveView } from "./components/ArchiveView.tsx";
import { CustomVoiceModal } from "./components/CustomVoiceModal.tsx";
import { TextSplitGuide } from "./components/TextSplitGuide.tsx";
import { PWAInstallButton } from "./components/PWAInstallButton.tsx";
import { OfflineIndicator } from "./components/OfflineIndicator.tsx";
import { BillingView } from "./components/BillingView.tsx";
import {
  BILLING_TIERS,
  IS_FREE_EDITION,
  calculateTokensForSeconds,
  calculateTomanCost,
  formatTomans,
  loadWalletState,
  resolveBillingTier,
  saveWalletState,
  type BillingTierId,
  type WalletState,
} from "./data/billing.ts";
import { useOnlineStatus } from "./hooks/usePWAInstall.ts";
import {
  isNativeOfflineVoicesAvailable,
  speakOfflineWithDeviceTts,
  stopOfflineDeviceTts,
  synthesizeWithBundledVoice,
} from "./native/offlineVoices.ts";
import {
  BUNDLED_OFFLINE_VOICES,
  getOfflineVoiceById,
} from "./data/offlineVoices.ts";
import {
  apiFetchJson,
  hasCloudServerConfigured,
} from "./utils/api.ts";

type AppTab = "studio" | "voices" | "archive" | "billing";
type ThemeMode = "light" | "dark";

interface DialogueTurn {
  id: string;
  speaker: "A" | "B";
  text: string;
}

const THEME_STORAGE_KEY = "avanegar_theme";

function createTurnId(): string {
  return `turn-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function getInitialTheme(): ThemeMode {
  if (typeof window === "undefined") return "light";
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === "dark" || saved === "light") return saved;
    if (window.matchMedia?.("(prefers-color-scheme: dark)").matches) {
      return "dark";
    }
  } catch {
    // Ignore storage access failures
  }
  return "light";
}

export default function App() {
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme);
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

  // Long-text split queue state (preserves full original text when user loads a part)
  const [queuedOriginalSingle, setQueuedOriginalSingle] = useState<string | null>(
    null
  );
  const [queuedSingleChunks, setQueuedSingleChunks] = useState<SplitTextChunk[]>(
    []
  );
  const [queuedOriginalDialogue, setQueuedOriginalDialogue] = useState<
    DialogueTurn[] | null
  >(null);
  const [queuedDialogueChunks, setQueuedDialogueChunks] = useState<
    DialogueSplitChunk[]
  >([]);
  const [activeChunkIndex, setActiveChunkIndex] = useState<number | null>(null);
  const [showManualSplitGuide, setShowManualSplitGuide] =
    useState<boolean>(false);

  // Custom voice profiles (Voice Design from user recordings)
  const [customVoices, setCustomVoices] = useState<VoiceProfile[]>(() =>
    loadCustomVoices()
  );
  const [isCustomVoiceModalOpen, setIsCustomVoiceModalOpen] =
    useState<boolean>(false);

  // Voice & tone configuration
  const [selectedVoiceId, setSelectedVoiceId] = useState<string>("farhad");
  const [selectedVoiceBId, setSelectedVoiceBId] = useState<string>("negar");
  const [selectedToneId, setSelectedToneId] = useState<string>("documentary");
  const [pace, setPace] = useState<SpeakingPace>("normal");
  const [intensity, setIntensity] = useState<ExpressivenessLevel>("balanced");
  const [engine, setEngine] = useState<EngineQuality>("standard");
  const [customDirection, setCustomDirection] = useState<string>("");

  // Generation & error state
  const isOnline = useOnlineStatus();
  const hasNativeOfflineEngine = isNativeOfflineVoicesAvailable();
  const cloudConfigured = hasCloudServerConfigured();
  const [studioEngineMode, setStudioEngineMode] = useState<"online" | "offline">(
    () => (hasCloudServerConfigured() ? "online" : "offline")
  );
  const [selectedOfflineVoiceId, setSelectedOfflineVoiceId] = useState<string>(
    BUNDLED_OFFLINE_VOICES[0].id
  );
  const [isOfflineSpeaking, setIsOfflineSpeaking] = useState<boolean>(false);
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [currentRecord, setCurrentRecord] = useState<NarrationRecord | null>(
    null
  );

  // Archive state (IndexedDB)
  const [archiveRecords, setArchiveRecords] = useState<NarrationRecord[]>([]);

  // Wallet & token billing state (persisted locally alongside archive/customVoices)
  const [wallet, setWallet] = useState<WalletState>(() => loadWalletState());

  // Shared preview / archive audio playback management
  const auxAudioRef = useRef<HTMLAudioElement | null>(null);
  const auxAudioUrlRef = useRef<string | null>(null);
  const previewClientCacheRef = useRef<
    Map<string, { audioBase64: string; mimeType: string }>
  >(new Map());
  const [previewingVoiceId, setPreviewingVoiceId] = useState<string | null>(
    null
  );
  const [loadingPreviewVoiceId, setLoadingPreviewVoiceId] = useState<
    string | null
  >(null);
  const [playingArchiveId, setPlayingArchiveId] = useState<string | null>(null);
  const [mainPlayerStopSignal, setMainPlayerStopSignal] = useState<number>(0);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  // Sync light/dark theme class and meta theme-color
  useEffect(() => {
    const root = document.documentElement;
    if (theme === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage failures
    }
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute(
        "content",
        theme === "dark" ? "#0B0D10" : "#F7F7F5"
      );
    }
  }, [theme]);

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
    (base64: string, mimeType: string, onEnded: () => void) => {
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

  const handleSaveCustomVoice = useCallback((newVoice: VoiceProfile) => {
    setCustomVoices((prev) => {
      const updated = [newVoice, ...prev];
      saveCustomVoices(updated);
      return updated;
    });
    setSelectedVoiceId(newVoice.id);
    if (hasCloudServerConfigured()) {
      setStudioEngineMode("online");
    }
    if (newVoice.recommendedPace) {
      setPace(newVoice.recommendedPace);
    }
    setErrorMsg(null);
  }, []);

  const handleDeleteCustomVoice = useCallback(
    (id: string) => {
      setCustomVoices((prev) => {
        const updated = prev.filter((v) => v.id !== id);
        saveCustomVoices(updated);
        return updated;
      });
      if (selectedVoiceId === id) {
        setSelectedVoiceId("farhad");
      }
      if (selectedVoiceBId === id) {
        setSelectedVoiceBId("negar");
      }
      if (previewingVoiceId === id) {
        stopAuxAudio();
      }
    },
    [previewingVoiceId, selectedVoiceBId, selectedVoiceId, stopAuxAudio]
  );

  const handlePreviewVoice = useCallback(
    async (voiceId: string) => {
      if (previewingVoiceId === voiceId) {
        stopAuxAudio();
        return;
      }

      setErrorMsg(null);
      const customVoice = customVoices.find((v) => v.id === voiceId) ?? null;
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
        const data = await apiFetchJson<{
          audioBase64: string;
          mimeType?: string;
        }>("/api/tts/preview", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            voiceId,
            toneId: selectedToneId,
            customVoice,
          }),
        });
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
    [
      customVoices,
      playAuxBase64,
      previewingVoiceId,
      selectedToneId,
      stopAuxAudio,
    ]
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

  const clearSplitQueue = useCallback(() => {
    setQueuedOriginalSingle(null);
    setQueuedSingleChunks([]);
    setQueuedOriginalDialogue(null);
    setQueuedDialogueChunks([]);
    setActiveChunkIndex(null);
    setShowManualSplitGuide(false);
  }, []);

  const handleGenerate = async () => {
    setErrorMsg(null);
    stopAuxAudio();
    setMainPlayerStopSignal((n) => n + 1);

    const voiceA = getVoiceById(selectedVoiceId, customVoices);
    const voiceB = getVoiceById(selectedVoiceBId, customVoices);
    const customVoiceA = voiceA.isCustom ? voiceA : null;
    const customVoiceB = voiceB.isCustom ? voiceB : null;
    const tone = getToneById(selectedToneId);
    const paceLabel =
      PACE_OPTIONS.find((p) => p.id === pace)?.labelFa ?? "طبیعی";

    if (mode === "single") {
      const trimmed = scriptText.trim();
      if (!trimmed) {
        setErrorMsg("لطفاً ابتدا متن فارسی نریشن را وارد کنید.");
        return;
      }
      if (trimmed.length > HARD_TEXT_LIMIT) {
        setErrorMsg(
          `طول متن بیش از سقف مجاز (${HARD_TEXT_LIMIT.toLocaleString("fa-IR")} کاراکتر) است. از راهنمای تقسیم متن در زیر ویرایشگر استفاده کنید و بخش‌ها را یکی‌یکی تولید نمایید.`
        );
        document
          .getElementById("text-split-guide")
          ?.scrollIntoView({ behavior: "smooth", block: "center" });
        return;
      }
    } else {
      const validTurns = dialogueTurns.filter((t) => t.text.trim().length > 0);
      if (validTurns.length === 0) {
        setErrorMsg("لطفاً حداقل یک خط دیالوگ برای ساخت گفت‌وگو وارد کنید.");
        return;
      }
      const totalChars = validTurns.reduce(
        (sum, t) => sum + t.text.trim().length,
        0
      );
      if (totalChars > HARD_TEXT_LIMIT) {
        setErrorMsg(
          `مجموع طول دیالوگ‌ها بیش از سقف مجاز (${HARD_TEXT_LIMIT.toLocaleString("fa-IR")} کاراکتر) است. از راهنمای تقسیم متن برای جداسازی دیالوگ‌ها استفاده کنید.`
        );
        document
          .getElementById("text-split-guide")
          ?.scrollIntoView({ behavior: "smooth", block: "center" });
        return;
      }
    }

    // Offline generation using the 2 bundled Persian voices (Amir / Gyro) inside the APK
    if (studioEngineMode === "offline" && mode === "single") {
      const offlineVoice = getOfflineVoiceById(selectedOfflineVoiceId);
      const speed = pace === "slow" ? 0.88 : pace === "fast" ? 1.15 : 1.0;

      if (!hasNativeOfflineEngine) {
        // Browser fallback: speak immediately via device/browser TTS
        setIsOfflineSpeaking(true);
        try {
          await speakOfflineWithDeviceTts(scriptText.trim(), speed);
        } catch (err) {
          setErrorMsg(
            err instanceof Error
              ? err.message
              : "پخش آفلاین با موتور مرورگر امکان‌پذیر نشد."
          );
        } finally {
          setIsOfflineSpeaking(false);
        }
        return;
      }

      setIsGenerating(true);
      try {
        const result = await synthesizeWithBundledVoice({
          packId: offlineVoice.id,
          text: scriptText.trim(),
          speed,
        });
        const { durationSec, peaks } = await analyzeAudioWaveform(
          result.audioBase64,
          72
        );
        const chunkPrefix =
          activeChunkIndex !== null
            ? `[بخش ${activeChunkIndex.toLocaleString("fa-IR")}] `
            : "";
        const newRecord: NarrationRecord = {
          id: `nar-off-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          createdAt: Date.now(),
          mode: "single",
          textPreview: `${chunkPrefix}${scriptText.trim().slice(0, 170)}`,
          fullText: scriptText.trim(),
          voiceId: offlineVoice.id,
          voiceLabelFa: offlineVoice.nameFa,
          toneId: "offline",
          toneLabelFa: "آفلاین داخلی",
          paceLabelFa: paceLabel,
          durationSec: durationSec || result.durationSec,
          mimeType: result.mimeType,
          audioBase64: result.audioBase64,
          peaks,
        };
        setCurrentRecord(newRecord);
        setArchiveRecords((prev) => [newRecord, ...prev]);
        await saveArchiveRecord(newRecord);
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : "تولید فایل صوتی آفلاین ناموفق بود."
        );
      } finally {
        setIsGenerating(false);
      }
      return;
    }

    // Token balance check (skipped in free edition)
    const targetTier = resolveBillingTier({
      mode,
      isCustomVoiceA: Boolean(voiceA.isCustom),
      isCustomVoiceB: Boolean(voiceB.isCustom),
    });
    if (!IS_FREE_EDITION) {
      const estimatedNeed = calculateTokensForSeconds(
        estimateReadingSeconds(
          mode === "single"
            ? scriptText
            : dialogueTurns.map((t) => t.text).join(" ")
        )
      );
      const availableBalance = wallet.balances[targetTier];
      if (availableBalance <= 0 || availableBalance < estimatedNeed) {
        setErrorMsg(
          `موجودی توکن ${BILLING_TIERS[targetTier].shortNameFa} شما کافی نیست (موجودی: ${availableBalance.toLocaleString(
            "fa-IR"
          )} توکن، برآورد مصرف: ${estimatedNeed.toLocaleString(
            "fa-IR"
          )} توکن). لطفاً از بخش تعرفه و خرید توکن اعتبار خود را شارژ کنید.`
        );
        setActiveTab("billing");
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
              customVoice: customVoiceA,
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
              customVoiceA,
              customVoiceB,
              toneId: selectedToneId,
              pace,
              intensity,
              customDirection: customDirection.trim(),
            };

      const data = await apiFetchJson<{
        audioBase64: string;
        mimeType?: string;
      }>("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const audioBase64: string = data.audioBase64;
      const mimeType: string = data.mimeType || "audio/wav";
      const { durationSec, peaks } = await analyzeAudioWaveform(
        audioBase64,
        72
      );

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

      const chunkPrefix =
        activeChunkIndex !== null
          ? `[بخش ${activeChunkIndex.toLocaleString("fa-IR")}] `
          : "";

      const newRecord: NarrationRecord = {
        id: `nar-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        createdAt: Date.now(),
        mode,
        textPreview: `${chunkPrefix}${fullText.slice(0, 170)}`,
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

      // Deduct actual consumed tokens based on decoded audio duration (skipped in free edition)
      if (!IS_FREE_EDITION) {
        const actualSeconds =
          durationSec > 0
            ? durationSec
            : estimateReadingSeconds(fullText);
        const tokensUsed = calculateTokensForSeconds(actualSeconds);
        if (tokensUsed > 0) {
          setWallet((prev) => {
            const nextBalance = Math.max(0, prev.balances[targetTier] - tokensUsed);
            const actualDeducted = prev.balances[targetTier] - nextBalance;
            const nextState: WalletState = {
              balances: {
                ...prev.balances,
                [targetTier]: nextBalance,
              },
              transactions: [
                {
                  id: `tx-use-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                  createdAt: Date.now(),
                  type: "usage" as const,
                  tier: targetTier,
                  tokensDelta: -actualDeducted,
                  amountTomans: calculateTomanCost(actualDeducted, targetTier),
                  descriptionFa: `تولید نریشن ${BILLING_TIERS[targetTier].shortNameFa} (${Math.max(1, Math.round(actualSeconds)).toLocaleString("fa-IR")} ثانیه)`,
                },
                ...prev.transactions,
              ].slice(0, 100),
            };
            saveWalletState(nextState);
            return nextState;
          });
        }
      }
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
    clearSplitQueue();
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
    clearSplitQueue();
    setScriptText(sample.textFa);
    setSelectedVoiceId(sample.recommendedVoiceId);
    setSelectedToneId(sample.recommendedToneId);
  };

  const handleLoadDialogueSample = (sampleId: string) => {
    const sample = DIALOGUE_SAMPLES.find((s) => s.id === sampleId);
    if (!sample) return;
    setErrorMsg(null);
    clearSplitQueue();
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
      setScriptText(
        (prev) => `${prev}${prev.endsWith(" ") || !prev ? "" : " "}${cue} `
      );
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
    clearSplitQueue();
    setMode(record.mode);
    setSelectedVoiceId(record.voiceId);
    if (record.voiceBId) {
      setSelectedVoiceBId(record.voiceBId);
    }
    setSelectedToneId(record.toneId);
    if (
      record.mode === "dialogue" &&
      record.turns &&
      record.turns.length > 0
    ) {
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
    () => getVoiceById(selectedVoiceId, customVoices),
    [selectedVoiceId, customVoices]
  );
  const activeVoiceB = useMemo(
    () => getVoiceById(selectedVoiceBId, customVoices),
    [selectedVoiceBId, customVoices]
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

  const currentBillingTier = useMemo(
    () =>
      resolveBillingTier({
        mode,
        isCustomVoiceA: Boolean(activeVoice.isCustom),
        isCustomVoiceB: Boolean(activeVoiceB.isCustom),
      }),
    [activeVoice.isCustom, activeVoiceB.isCustom, mode]
  );
  const estimatedTokens = useMemo(
    () => calculateTokensForSeconds(estimatedSec),
    [estimatedSec]
  );
  const estimatedTomanCost = useMemo(
    () => calculateTomanCost(estimatedTokens, currentBillingTier),
    [currentBillingTier, estimatedTokens]
  );
  const currentTierBalance = wallet.balances[currentBillingTier];

  const handleVerifiedPurchase = useCallback(
    (params: {
      packageId: string;
      titleFa: string;
      tier: BillingTierId;
      tokens: number;
      priceTomans: number;
      reference: string;
    }) => {
      setWallet((prev) => {
        const nextState: WalletState = {
          balances: {
            ...prev.balances,
            [params.tier]: prev.balances[params.tier] + params.tokens,
          },
          transactions: [
            {
              id: `tx-buy-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              createdAt: Date.now(),
              type: "purchase" as const,
              tier: params.tier,
              tokensDelta: params.tokens,
              amountTomans: params.priceTomans,
              descriptionFa: `خرید ${params.titleFa} از کافه بازار`,
              reference: params.reference,
            },
            ...prev.transactions,
          ].slice(0, 100),
        };
        saveWalletState(nextState);
        return nextState;
      });
    },
    []
  );

  const isOverLimit = charCount > HARD_TEXT_LIMIT;

  // Live split analysis when text exceeds safe/hard limit or user requests guide
  const liveSingleChunks = useMemo(() => {
    if (mode !== "single") return [];
    if (queuedSingleChunks.length > 1) return queuedSingleChunks;
    if (charCount > HARD_TEXT_LIMIT || showManualSplitGuide) {
      return analyzeAndSplitPersianText(scriptText, SAFE_SPLIT_LIMIT);
    }
    return [];
  }, [charCount, mode, queuedSingleChunks, scriptText, showManualSplitGuide]);

  const liveDialogueChunks = useMemo(() => {
    if (mode !== "dialogue") return [];
    if (queuedDialogueChunks.length > 1) return queuedDialogueChunks;
    if (charCount > HARD_TEXT_LIMIT || showManualSplitGuide) {
      return analyzeDialogueSplit(dialogueTurns, SAFE_SPLIT_LIMIT);
    }
    return [];
  }, [charCount, dialogueTurns, mode, queuedDialogueChunks, showManualSplitGuide]);

  const isInSplitQueue =
    mode === "single"
      ? queuedOriginalSingle !== null && queuedSingleChunks.length > 1
      : queuedOriginalDialogue !== null && queuedDialogueChunks.length > 1;

  const shouldShowSplitGuide =
    isInSplitQueue ||
    isOverLimit ||
    (showManualSplitGuide &&
      (mode === "single"
        ? liveSingleChunks.length > 1
        : liveDialogueChunks.length > 1));

  const handleLoadSingleChunk = (chunk: SplitTextChunk) => {
    if (queuedOriginalSingle === null) {
      setQueuedOriginalSingle(scriptText);
      setQueuedSingleChunks(liveSingleChunks);
    }
    setActiveChunkIndex(chunk.index);
    setScriptText(chunk.text);
    setErrorMsg(null);
  };

  const handleLoadDialogueChunk = (chunk: DialogueSplitChunk) => {
    if (queuedOriginalDialogue === null) {
      setQueuedOriginalDialogue(dialogueTurns);
      setQueuedDialogueChunks(liveDialogueChunks);
    }
    setActiveChunkIndex(chunk.index);
    setDialogueTurns(
      chunk.turns.map((t) => ({
        id: createTurnId(),
        speaker: t.speaker,
        text: t.text,
      }))
    );
    setErrorMsg(null);
  };

  const handleRestoreOriginalText = () => {
    if (mode === "single" && queuedOriginalSingle !== null) {
      setScriptText(queuedOriginalSingle);
      setQueuedOriginalSingle(null);
      setQueuedSingleChunks([]);
      setActiveChunkIndex(null);
    } else if (mode === "dialogue" && queuedOriginalDialogue !== null) {
      setDialogueTurns(queuedOriginalDialogue);
      setQueuedOriginalDialogue(null);
      setQueuedDialogueChunks([]);
      setActiveChunkIndex(null);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F7F5] dark:bg-[#0B0D10] text-zinc-900 dark:text-zinc-100 transition-colors duration-200">
      {/* Top Navigation Bar — Clean 3-Zone Contract */}
      <header className="bg-white dark:bg-zinc-900 border-b border-zinc-200 dark:border-zinc-800 transition-colors duration-200">
        <div className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6 sm:gap-8">
          {/* Zone 1: Single-element Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab("studio")}
            className="text-lg font-bold tracking-tight text-zinc-950 dark:text-white whitespace-nowrap shrink-0 cursor-pointer"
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
                    ? `آرشیو (${archiveRecords.length.toLocaleString("fa-IR")})`
                    : "آرشیو",
              },
              { id: "billing", label: IS_FREE_EDITION ? "نسخه رایگان" : "تعرفه و توکن" },
            ].map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id as AppTab)}
                  className={`relative py-5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? "text-zinc-950 dark:text-white"
                      : "text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
                  }`}
                >
                  {item.label}
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 bottom-0 h-[2px] bg-blue-700 dark:bg-blue-500"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Install Prompt (when eligible) + Primary Action + Theme Toggle */}
          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton variant="header" />

            <button
              type="button"
              onClick={() =>
                setTheme((prev) => (prev === "dark" ? "light" : "dark"))
              }
              aria-label={
                theme === "dark" ? "تغییر به تم روز" : "تغییر به تم شب"
              }
              title={theme === "dark" ? "تم روز" : "تم شب"}
              className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-zinc-600 dark:text-zinc-300 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors cursor-pointer shrink-0"
            >
              {theme === "dark" ? (
                <Sun className="w-4 h-4" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </button>

            <button
              type="button"
              onClick={handleNewProject}
              className="hidden sm:inline-flex px-4 py-2 text-xs font-medium text-zinc-900 dark:text-zinc-100 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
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
            className="mb-5 px-4 py-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/70 flex items-start justify-between gap-3 text-xs text-red-800 dark:text-red-200"
          >
            <div className="flex items-start gap-2.5 leading-6">
              <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-1" />
              <span>{errorMsg}</span>
            </div>
            <button
              type="button"
              onClick={() => setErrorMsg(null)}
              aria-label="بستن پیام خطا"
              className="text-red-500 hover:text-red-700 dark:text-red-400 dark:hover:text-red-200 cursor-pointer shrink-0 mt-0.5"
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
                <h1 className="text-xl sm:text-2xl font-bold text-zinc-950 dark:text-white text-balance">
                  تبدیل متن فارسی به نریشن صوتی
                </h1>
                <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1">
                  متن خود را بنویسید، صدای گوینده یا الگوی صدای خودتان را تنظیم کنید و فایل صوتی استودیویی تحویل بگیرید.
                </p>
              </div>

              {/* Mode Switches: Offline/Online + Single/Dialogue */}
              <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                <div
                  role="tablist"
                  aria-label="منبع تولید صدا"
                  className="inline-flex items-center gap-0.5 p-1 bg-zinc-200/70 dark:bg-zinc-800 rounded-lg"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={studioEngineMode === "offline"}
                    onClick={() => {
                      setStudioEngineMode("offline");
                      setMode("single");
                      setErrorMsg(null);
                    }}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      studioEngineMode === "offline"
                        ? "bg-white dark:bg-zinc-950 text-emerald-700 dark:text-emerald-400 shadow-xs"
                        : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
                    }`}
                  >
                    آفلاین (۲ صدای داخلی)
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={studioEngineMode === "online"}
                    onClick={() => {
                      setStudioEngineMode("online");
                      setErrorMsg(null);
                    }}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      studioEngineMode === "online"
                        ? "bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 shadow-xs"
                        : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
                    }`}
                  >
                    آنلاین (ابری)
                  </button>
                </div>

                {studioEngineMode === "online" && (
                  <div
                    role="tablist"
                    aria-label="حالت نریشن"
                    className="inline-flex items-center gap-0.5 p-1 bg-zinc-200/70 dark:bg-zinc-800 rounded-lg"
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
                          ? "bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 shadow-xs"
                          : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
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
                          ? "bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 shadow-xs"
                          : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
                      }`}
                    >
                      گفت‌وگوی دو نفره
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Unified Single-Elevation Studio Surface */}
            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 lg:divide-x lg:divide-x-reverse lg:divide-zinc-200 dark:lg:divide-zinc-800 transition-colors duration-200">
              {/* Primary Column: Script Composer + Split Guide + Action Bar + Waveform Player */}
              <div className="lg:col-span-7 flex flex-col justify-between min-w-0">
                <div>
                  {/* Sample Scripts Quick Bar */}
                  <div className="px-6 py-3.5 border-b border-zinc-100 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2 bg-zinc-50/40 dark:bg-zinc-950/30">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
                      <span className="text-zinc-500 dark:text-zinc-400 font-medium">
                        متن‌های آماده:
                      </span>
                      {mode === "single"
                        ? SAMPLE_SCRIPTS.map((sample) => (
                            <button
                              key={sample.id}
                              type="button"
                              onClick={() => handleLoadSample(sample.id)}
                              className="text-zinc-700 dark:text-zinc-300 hover:text-blue-700 dark:hover:text-blue-400 transition-colors underline-offset-4 hover:underline whitespace-nowrap cursor-pointer"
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
                              className="text-zinc-700 dark:text-zinc-300 hover:text-blue-700 dark:hover:text-blue-400 transition-colors underline-offset-4 hover:underline whitespace-nowrap cursor-pointer"
                            >
                              {sample.labelFa}
                            </button>
                          ))}
                    </div>

                    {mode === "single" && scriptText.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          clearSplitQueue();
                          setScriptText("");
                        }}
                        className="text-xs text-zinc-400 dark:text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-200 transition-colors whitespace-nowrap cursor-pointer"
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
                        value={scriptText}
                        onChange={(e) => {
                          setScriptText(e.target.value);
                          if (!isInSplitQueue) {
                            setShowManualSplitGuide(false);
                          }
                        }}
                        placeholder="متن فارسی خود را اینجا بنویسید یا بچسبانید (اگر خیلی طولانی باشد، دقیقاً نقطه تقسیم آن نمایش داده می‌شود)..."
                        className="w-full min-h-[260px] resize-y text-[16px] leading-9 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 bg-transparent focus:outline-none"
                      />

                      {/* Subtle studio cue helper + live text metrics */}
                      <div className="mt-4 pt-4 border-t border-zinc-100 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3 text-xs text-zinc-500 dark:text-zinc-400">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-zinc-400 dark:text-zinc-500">
                            درج مکث و بیان:
                          </span>
                          <button
                            type="button"
                            onClick={() => handleInsertCue("...")}
                            className="px-2 py-1 text-zinc-600 dark:text-zinc-300 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 rounded transition-colors cursor-pointer whitespace-nowrap"
                          >
                            مکث کوتاه (...)
                          </button>
                          <button
                            type="button"
                            onClick={() => handleInsertCue("<breath>")}
                            className="px-2 py-1 text-zinc-600 dark:text-zinc-300 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 rounded transition-colors cursor-pointer whitespace-nowrap"
                          >
                            نفس طبیعی
                          </button>
                          {charCount > 2400 && !isOverLimit && !isInSplitQueue && (
                            <button
                              type="button"
                              onClick={() => setShowManualSplitGuide((v) => !v)}
                              className="inline-flex items-center gap-1 px-2 py-1 text-blue-700 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/40 hover:bg-blue-100 dark:hover:bg-blue-950/60 rounded transition-colors cursor-pointer whitespace-nowrap"
                            >
                              <Scissors className="w-3 h-3" />
                              <span>راهنمای تقسیم</span>
                            </button>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 tabular-nums">
                          <span>
                            {wordCount.toLocaleString("fa-IR")} واژه
                          </span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={
                              isOverLimit
                                ? "text-amber-700 dark:text-amber-400 font-semibold"
                                : ""
                            }
                          >
                            {charCount.toLocaleString("fa-IR")} /{" "}
                            {HARD_TEXT_LIMIT.toLocaleString("fa-IR")} کاراکتر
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
                              className="flex items-start gap-3 pb-3 border-b border-zinc-100 dark:border-zinc-800 last:border-b-0 last:pb-0"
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
                                    ? "bg-blue-50 dark:bg-blue-950/50 text-blue-800 dark:text-blue-200 hover:bg-blue-100 dark:hover:bg-blue-950/80"
                                    : "bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 hover:bg-zinc-200 dark:hover:bg-zinc-700"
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
                                className="flex-1 text-sm leading-7 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 rounded-lg px-3 py-2 focus:bg-white dark:focus:bg-zinc-900 focus:border-blue-700 dark:focus:border-blue-500 focus:outline-none resize-none"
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
                                  className="mt-1.5 p-1.5 text-zinc-400 hover:text-red-600 dark:hover:text-red-400 rounded transition-colors cursor-pointer shrink-0"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3">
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
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>افزودن خط دیالوگ</span>
                        </button>

                        <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                          <span>
                            {wordCount.toLocaleString("fa-IR")} واژه
                          </span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={
                              isOverLimit
                                ? "text-amber-700 dark:text-amber-400 font-semibold"
                                : ""
                            }
                          >
                            {charCount.toLocaleString("fa-IR")} /{" "}
                            {HARD_TEXT_LIMIT.toLocaleString("fa-IR")} کاراکتر
                          </span>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Smart Long-Text Split Guide (appears automatically if > 4000 chars or queued) */}
                  {shouldShowSplitGuide && (
                    <TextSplitGuide
                      mode={mode}
                      totalChars={charCount}
                      maxLimit={HARD_TEXT_LIMIT}
                      singleChunks={liveSingleChunks}
                      dialogueChunks={liveDialogueChunks}
                      isQueuedView={isInSplitQueue}
                      activeChunkIndex={activeChunkIndex}
                      onLoadSingleChunk={handleLoadSingleChunk}
                      onLoadDialogueChunk={handleLoadDialogueChunk}
                      onRestoreOriginal={handleRestoreOriginalText}
                      onDismiss={() => setShowManualSplitGuide(false)}
                    />
                  )}

                  {/* Primary Action Strip */}
                  <div className="px-6 py-4 border-t border-zinc-100 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1">
                      {studioEngineMode === "offline" ? (
                        <>
                          <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-600 dark:text-zinc-300">
                            <WifiOff className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
                            <span>صدای آفلاین:</span>
                            <div className="inline-flex items-center gap-1">
                              {BUNDLED_OFFLINE_VOICES.map((pack) => {
                                const active = selectedOfflineVoiceId === pack.id;
                                return (
                                  <button
                                    key={pack.id}
                                    type="button"
                                    onClick={() => setSelectedOfflineVoiceId(pack.id)}
                                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                                      active
                                        ? "bg-emerald-700 text-white"
                                        : "bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700"
                                    }`}
                                  >
                                    {pack.nameFa.replace(" (آفلاین)", "")}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                          <div className="text-[11px] text-emerald-700 dark:text-emerald-400">
                            بدون نیاز به اینترنت · رایگان و بدون مصرف توکن · سرعت {activePaceLabel}
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                            <Volume2
                              className="w-4 h-4 text-zinc-400 dark:text-zinc-500 shrink-0"
                              aria-hidden="true"
                            />
                            <span className="font-medium text-zinc-900 dark:text-zinc-100">
                              {mode === "dialogue"
                                ? `${activeVoice.nameFa} و ${activeVoiceB.nameFa}`
                                : activeVoice.nameFa}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>لحن {activeTone.nameFa}</span>
                            <span aria-hidden="true">·</span>
                            <span>سرعت {activePaceLabel}</span>
                          </div>

                          {IS_FREE_EDITION ? (
                            <div className="text-[11px] text-emerald-700 dark:text-emerald-400">
                              نسخه رایگان · بدون محدودیت و بدون مصرف توکن
                            </div>
                          ) : (
                            <div className="flex flex-wrap items-center gap-2 text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                              <span>
                                تعرفه {BILLING_TIERS[currentBillingTier].shortNameFa}:
                              </span>
                              <span className="text-zinc-700 dark:text-zinc-300 font-medium">
                                برآورد ~{estimatedTokens.toLocaleString("fa-IR")} توکن ({formatTomans(estimatedTomanCost)})
                              </span>
                              <span aria-hidden="true">·</span>
                              <button
                                type="button"
                                onClick={() => setActiveTab("billing")}
                                className={`hover:underline cursor-pointer ${
                                  currentTierBalance <= 0
                                    ? "text-red-600 dark:text-red-400 font-semibold"
                                    : "text-blue-700 dark:text-blue-400"
                                }`}
                              >
                                موجودی: {currentTierBalance.toLocaleString("fa-IR")} توکن
                              </button>
                            </div>
                          )}
                        </>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                      {studioEngineMode === "online" && (!isOnline || !cloudConfigured) && (
                        <button
                          type="button"
                          onClick={() => {
                            setStudioEngineMode("offline");
                            setMode("single");
                            setErrorMsg(null);
                          }}
                          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-zinc-900 dark:text-zinc-100 bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <WifiOff className="w-3.5 h-3.5" />
                          <span>استفاده از حالت آفلاین</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={
                          isOfflineSpeaking
                            ? async () => {
                                await stopOfflineDeviceTts();
                                setIsOfflineSpeaking(false);
                              }
                            : handleGenerate
                        }
                        disabled={isGenerating || charCount === 0}
                        className={`inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 disabled:bg-zinc-300 dark:disabled:bg-zinc-700 disabled:text-zinc-500 dark:disabled:text-zinc-400 ${
                          studioEngineMode === "offline"
                            ? "bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-700 focus-visible:outline-emerald-700"
                            : "bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-700 focus-visible:outline-blue-700"
                        }`}
                      >
                        {isGenerating ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            <span>در حال تولید صدا...</span>
                          </>
                        ) : isOfflineSpeaking ? (
                          <>
                            <Square className="w-4 h-4 fill-current" />
                            <span>توقف پخش</span>
                          </>
                        ) : (
                          <>
                            <AudioLines className="w-4 h-4" />
                            <span>
                              {isOverLimit
                                ? "ابتدا متن را تقسیم کنید"
                                : studioEngineMode === "offline"
                                ? "تولید صدا (آفلاین)"
                                : activeChunkIndex !== null
                                ? `تولید صوت بخش ${activeChunkIndex.toLocaleString("fa-IR")}`
                                : "تولید نریشن صوتی"}
                            </span>
                          </>
                        )}
                      </button>
                    </div>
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
              <div className="lg:col-span-5 bg-zinc-50/40 dark:bg-zinc-950/35 min-w-0">
                <VoiceToneInspector
                  mode={mode}
                  customVoices={customVoices}
                  onOpenCustomVoiceModal={() => setIsCustomVoiceModalOpen(true)}
                  onDeleteCustomVoice={handleDeleteCustomVoice}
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
            customVoices={customVoices}
            onOpenCustomVoiceModal={() => setIsCustomVoiceModalOpen(true)}
            onDeleteCustomVoice={handleDeleteCustomVoice}
            selectedVoiceId={selectedVoiceId}
            selectedOfflineVoiceId={selectedOfflineVoiceId}
            selectedToneId={selectedToneId}
            onSelectTone={setSelectedToneId}
            onUseVoiceInStudio={(voiceId) => {
              setSelectedVoiceId(voiceId);
              setStudioEngineMode("online");
              setActiveTab("studio");
            }}
            onUseOfflineVoiceInStudio={(packId) => {
              setSelectedOfflineVoiceId(packId);
              setStudioEngineMode("offline");
              setMode("single");
              setErrorMsg(null);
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

        {activeTab === "billing" && (
          <BillingView
            wallet={wallet}
            onVerifiedPurchase={handleVerifiedPurchase}
          />
        )}
      </main>

      {/* Quiet Editorial Footer */}
      <footer className="border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 mt-auto transition-colors duration-200">
        <div className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-400">
          <span>آوانگار — استودیو تبدیل متن به گفتار و نریشن فارسی</span>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <span>خروجی صوتی WAV 24kHz · ذخیره‌سازی محلی</span>
            <span aria-hidden="true">·</span>
            <PWAInstallButton variant="footer" />
          </div>
        </div>
      </footer>

      {/* Custom Voice Recording & Analysis Modal */}
      <CustomVoiceModal
        isOpen={isCustomVoiceModalOpen}
        onClose={() => setIsCustomVoiceModalOpen(false)}
        onSaveVoice={handleSaveCustomVoice}
      />

      {/* Offline Connectivity Banner */}
      <OfflineIndicator />
    </div>
  );
}
