import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowUpLeft,
  Check,
  Loader2,
  Play,
  Square,
  WifiOff,
} from "lucide-react";
import {
  BUNDLED_OFFLINE_VOICES,
  formatBytesFa,
  type InstalledOfflinePack,
  type OfflineVoicePack,
} from "../data/offlineVoices.ts";
import {
  isNativeOfflineVoicesAvailable,
  listInstalledOfflinePacks,
  speakOfflineWithDeviceTts,
  stopOfflineDeviceTts,
  synthesizeWithBundledVoice,
} from "../native/offlineVoices.ts";

interface OfflineVoicesSectionProps {
  selectedOfflineVoiceId: string;
  onUseOfflineVoiceInStudio: (packId: string) => void;
}

export const OfflineVoicesSection: React.FC<OfflineVoicesSectionProps> = ({
  selectedOfflineVoiceId,
  onUseOfflineVoiceInStudio,
}) => {
  const [packStatusMap, setPackStatusMap] = useState<
    Record<string, InstalledOfflinePack>
  >({});
  const [testingPackId, setTestingPackId] = useState<string | null>(null);
  const [loadingPackId, setLoadingPackId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [audioEl, setAudioEl] = useState<HTMLAudioElement | null>(null);
  const isNativeAndroid = isNativeOfflineVoicesAvailable();

  useEffect(() => {
    let active = true;
    listInstalledOfflinePacks()
      .then((packs) => {
        if (!active) return;
        const map: Record<string, InstalledOfflinePack> = {};
        for (const p of packs) {
          map[p.id] = p;
        }
        setPackStatusMap(map);
      })
      .catch(() => {
        // Fallback metadata labels remain visible
      });

    return () => {
      active = false;
      stopOfflineDeviceTts().catch(() => {});
    };
  }, []);

  useEffect(() => {
    return () => {
      if (audioEl) {
        audioEl.pause();
      }
    };
  }, [audioEl]);

  const stopPreview = async () => {
    if (audioEl) {
      audioEl.pause();
      audioEl.currentTime = 0;
      setAudioEl(null);
    }
    await stopOfflineDeviceTts();
    setTestingPackId(null);
  };

  const handleTestVoice = async (pack: OfflineVoicePack) => {
    setErrorMsg(null);
    if (testingPackId === pack.id) {
      await stopPreview();
      return;
    }

    await stopPreview();

    if (isNativeAndroid) {
      setLoadingPackId(pack.id);
      try {
        const res = await synthesizeWithBundledVoice({
          packId: pack.id,
          text: pack.previewTextFa,
          speed: 1.0,
        });
        const player = new Audio(
          `data:${res.mimeType};base64,${res.audioBase64}`
        );
        player.onended = () => {
          setTestingPackId(null);
          setAudioEl(null);
        };
        player.onerror = () => {
          setTestingPackId(null);
          setAudioEl(null);
        };
        setAudioEl(player);
        setTestingPackId(pack.id);
        await player.play();
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : "پخش نمونه صدای آفلاین ناموفق بود."
        );
      } finally {
        setLoadingPackId(null);
      }
      return;
    }

    // Web browser fallback preview
    setTestingPackId(pack.id);
    try {
      await speakOfflineWithDeviceTts(pack.previewTextFa, 1.0);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "پخش با موتور گفتار مرورگر امکان‌پذیر نشد."
      );
    } finally {
      setTestingPackId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-6 space-y-2">
        <div className="flex items-center gap-2">
          <WifiOff className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0" />
          <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
            صداهای آفلاین داخل برنامه (بدون نیاز به اینترنت)
          </h2>
        </div>
        <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 max-w-2xl leading-7">
          این دو صدای فارسی به‌صورت آماده داخل خود فایل نصبی اندروید (APK) قرار گرفته‌اند. بدون اینترنت، بدون هیچ تنظیم اضافی و بدون مصرف توکن می‌توانید از آن‌ها در استودیو استفاده کنید.
        </p>

        {errorMsg && (
          <div
            role="alert"
            className="mt-3 px-3.5 py-2.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/70 flex items-start gap-2 text-xs text-red-800 dark:text-red-200 leading-6"
          >
            <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}
      </div>

      {/* 2 Bundled Voices Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {BUNDLED_OFFLINE_VOICES.map((pack) => {
          const status = packStatusMap[pack.id];
          const isSelected = selectedOfflineVoiceId === pack.id;
          const isLoading = loadingPackId === pack.id;
          const isPlaying = testingPackId === pack.id;
          const sizeLabel = status?.totalBytes
            ? formatBytesFa(status.totalBytes)
            : `حدود ${pack.approxSizeMb.toLocaleString("fa-IR")} مگابایت`;

          return (
            <article
              key={pack.id}
              className={`bg-white dark:bg-zinc-900 border rounded-xl p-5 flex flex-col justify-between transition-colors ${
                isSelected
                  ? "border-blue-700 dark:border-blue-500"
                  : "border-zinc-200 dark:border-zinc-800"
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                        {pack.nameFa}
                      </h3>
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                        <Check className="w-3.5 h-3.5" />
                        <span>
                          {isNativeAndroid && status?.ready
                            ? "آماده روی گوشی"
                            : "همراه فایل نصبی"}
                        </span>
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400 mt-1 tabular-nums">
                      <span>{pack.genderLabelFa}</span>
                      <span aria-hidden="true">·</span>
                      <span>{pack.styleFa}</span>
                      <span aria-hidden="true">·</span>
                      <span>{sizeLabel}</span>
                    </div>
                  </div>
                </div>

                <p className="text-sm text-zinc-600 dark:text-zinc-300 mt-3 leading-7">
                  {pack.descriptionFa}
                </p>

                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-3 pt-3 border-t border-zinc-100 dark:border-zinc-800 leading-6">
                  نمونه متن: «{pack.previewTextFa}»
                </p>
              </div>

              <div className="flex items-center justify-between gap-3 mt-5 pt-4 border-t border-zinc-100 dark:border-zinc-800">
                <button
                  type="button"
                  onClick={() => handleTestVoice(pack)}
                  disabled={isLoading}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isPlaying
                      ? "bg-blue-700 dark:bg-blue-600 text-white"
                      : "bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 hover:bg-zinc-200 dark:hover:bg-zinc-700"
                  }`}
                >
                  {isLoading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : isPlaying ? (
                    <Square className="w-3.5 h-3.5 fill-current" />
                  ) : (
                    <Play className="w-3.5 h-3.5 fill-current" />
                  )}
                  <span>
                    {isLoading
                      ? "در حال آماده‌سازی..."
                      : isPlaying
                      ? "توقف پخش"
                      : "شنیدن نمونه صدا"}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => onUseOfflineVoiceInStudio(pack.id)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-blue-700 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300 hover:bg-blue-50 dark:hover:bg-blue-950/40 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>استفاده در استودیو</span>
                  <ArrowUpLeft className="w-3.5 h-3.5" />
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
};
