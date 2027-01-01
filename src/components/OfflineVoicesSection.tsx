import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  Download,
  HardDrive,
  Loader2,
  Play,
  Settings2,
  Square,
  Trash2,
  WifiOff,
} from "lucide-react";
import {
  OFFLINE_VOICE_PACKS,
  formatBytesFa,
  isValidHttpsBaseUrl,
  loadOfflineVoicesBaseUrl,
  saveOfflineVoicesBaseUrl,
  type InstalledOfflinePack,
  type OfflineVoicePack,
} from "../data/offlineVoices.ts";
import {
  deleteOfflineVoicePack,
  downloadOfflineVoicePack,
  isNativeOfflineVoicesAvailable,
  listInstalledOfflinePacks,
  speakOfflineWithDeviceTts,
  stopOfflineDeviceTts,
  type OfflineDownloadProgress,
} from "../native/offlineVoices.ts";

interface OfflineVoicesSectionProps {
  onInstalledCountChange?: (count: number) => void;
}

export const OfflineVoicesSection: React.FC<OfflineVoicesSectionProps> = ({
  onInstalledCountChange,
}) => {
  const [installedMap, setInstalledMap] = useState<
    Record<string, InstalledOfflinePack>
  >({});
  const [loadingList, setLoadingList] = useState(true);
  const [baseUrl, setBaseUrl] = useState<string>(() => loadOfflineVoicesBaseUrl());
  const [baseUrlDraft, setBaseUrlDraft] = useState<string>(() =>
    loadOfflineVoicesBaseUrl()
  );
  const [showRepoSettings, setShowRepoSettings] = useState(false);
  const [repoMessage, setRepoMessage] = useState<string | null>(null);

  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [progress, setProgress] = useState<OfflineDownloadProgress | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const [speakingPackId, setSpeakingPackId] = useState<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const isNativeAndroid = isNativeOfflineVoicesAvailable();

  const refreshInstalled = useCallback(async () => {
    try {
      const packs = await listInstalledOfflinePacks();
      const map: Record<string, InstalledOfflinePack> = {};
      for (const p of packs) {
        map[p.id] = p;
      }
      setInstalledMap(map);
      onInstalledCountChange?.(packs.length);
    } catch {
      // Keep previous list on transient read failure
    } finally {
      setLoadingList(false);
    }
  }, [onInstalledCountChange]);

  useEffect(() => {
    refreshInstalled();
    return () => {
      abortControllerRef.current?.abort();
      stopOfflineDeviceTts().catch(() => {});
    };
  }, [refreshInstalled]);

  const installedList = Object.values(installedMap);
  const totalStoredBytes = installedList.reduce(
    (sum, p) => sum + (p.totalBytes || 0),
    0
  );

  const handleSaveBaseUrl = (e: React.FormEvent) => {
    e.preventDefault();
    setRepoMessage(null);
    const cleaned = baseUrlDraft.trim().replace(/\/+$/, "");
    if (!cleaned) {
      saveOfflineVoicesBaseUrl("");
      setBaseUrl("");
      setRepoMessage("نشانی مخزن دانلود پاک شد.");
      return;
    }
    if (!isValidHttpsBaseUrl(cleaned)) {
      setRepoMessage("فقط نشانی‌های معتبر با پروتکل HTTPS پذیرفته می‌شوند.");
      return;
    }
    saveOfflineVoicesBaseUrl(cleaned);
    setBaseUrl(cleaned);
    setBaseUrlDraft(cleaned);
    setRepoMessage("نشانی مخزن بسته‌های آفلاین ذخیره شد.");
  };

  const handleDownload = async (pack: OfflineVoicePack) => {
    setErrorMsg(null);
    setStatusMsg(null);

    if (!isValidHttpsBaseUrl(baseUrl)) {
      setShowRepoSettings(true);
      setErrorMsg(
        "برای دانلود واقعی فایل‌های مدل، ابتدا آدرس HTTPS مخزن بسته‌های آفلاین (سرور یا CDN خودتان) را در بخش تنظیمات مخزن وارد کنید."
      );
      return;
    }

    const controller = new AbortController();
    abortControllerRef.current = controller;
    setDownloadingId(pack.id);
    setProgress({
      packId: pack.id,
      loadedBytes: 0,
      totalBytes: 0,
      percent: 0,
      stage: "model",
    });

    try {
      const installed = await downloadOfflineVoicePack({
        pack,
        baseUrl,
        signal: controller.signal,
        onProgress: (p) => setProgress(p),
      });
      setInstalledMap((prev) => {
        const next = { ...prev, [installed.id]: installed };
        onInstalledCountChange?.(Object.keys(next).length);
        return next;
      });
      setStatusMsg(
        `بسته «${pack.nameFa}» (${formatBytesFa(installed.totalBytes)}) با موفقیت روی دستگاه ذخیره شد.`
      );
    } catch (err) {
      if ((err as Error)?.name === "AbortError") {
        setStatusMsg("دانلود بسته لغو شد.");
      } else {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : "دانلود بسته صدای آفلاین ناموفق بود."
        );
      }
    } finally {
      abortControllerRef.current = null;
      setDownloadingId(null);
      setProgress(null);
    }
  };

  const handleCancelDownload = () => {
    abortControllerRef.current?.abort();
  };

  const handleDelete = async (pack: OfflineVoicePack) => {
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await deleteOfflineVoicePack(pack.id);
      setInstalledMap((prev) => {
        const next = { ...prev };
        delete next[pack.id];
        onInstalledCountChange?.(Object.keys(next).length);
        return next;
      });
      setStatusMsg(`بسته «${pack.nameFa}» از حافظه دستگاه حذف شد.`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "حذف بسته صدا ناموفق بود."
      );
    }
  };

  const handleTestDeviceTts = async (pack: OfflineVoicePack) => {
    setErrorMsg(null);
    setStatusMsg(null);

    if (speakingPackId === pack.id) {
      await stopOfflineDeviceTts();
      setSpeakingPackId(null);
      return;
    }

    setSpeakingPackId(pack.id);
    try {
      const sampleText = `سلام، این یک نمونه تست پخش آفلاین با موتور صوتی دستگاه برای بسته ${pack.nameFa} است.`;
      const { usedFallbackLocale } = await speakOfflineWithDeviceTts(
        sampleText,
        1.0
      );
      if (usedFallbackLocale) {
        setStatusMsg(
          "پخش با موتور دستگاه انجام شد، اما بسته زبان فارسی در تنظیمات گفتار (TTS) این دستگاه فعال نیست."
        );
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "پخش آفلاین با موتور دستگاه امکان‌پذیر نشد."
      );
    } finally {
      setSpeakingPackId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Overview & Storage Summary */}
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <WifiOff className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0" />
              <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                بسته‌های صدای آفلاین (قابل دانلود روی دستگاه)
              </h2>
            </div>
            <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 max-w-2xl leading-7">
              فایل‌های مدل فشرده فارسی (Piper / ONNX) را یک‌بار روی گوشی یا مرورگر ذخیره کنید تا حجم نصب برنامه سبک بماند. در نسخه اندروید فایل‌ها در حافظه اختصاصی اپلیکیشن ذخیره می‌شوند و آماده اجرا با موتور محلی Sherpa-ONNX هستند.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-700 dark:text-zinc-300 tabular-nums">
              <HardDrive className="w-4 h-4 text-zinc-500 dark:text-zinc-400 shrink-0" />
              <span>
                {loadingList
                  ? "در حال بررسی حافظه..."
                  : `${installedList.length.toLocaleString("fa-IR")} بسته نصب‌شده · ${formatBytesFa(totalStoredBytes)}`}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setShowRepoSettings((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-200 bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <Settings2 className="w-3.5 h-3.5" />
              <span>تنظیم مخزن دانلود</span>
            </button>
          </div>
        </div>

        {/* Repository URL Settings */}
        {showRepoSettings && (
          <form
            onSubmit={handleSaveBaseUrl}
            className="pt-4 border-t border-zinc-100 dark:border-zinc-800 space-y-3"
          >
            <div className="space-y-1">
              <label
                htmlFor="offline-repo-url"
                className="block text-xs font-medium text-zinc-800 dark:text-zinc-200"
              >
                نشانی پایه مخزن HTTPS مدل‌های Piper فارسی
              </label>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-5">
                فایل‌های `.onnx` و `.onnx.json` باید در مسیر{" "}
                <span dir="ltr" className="font-mono">
                  fa/fa_IR/&lt;name&gt;/medium/
                </span>{" "}
                روی سرور یا CDN خودتان میزبانی شوند (یا از متغیر{" "}
                <span dir="ltr" className="font-mono">
                  VITE_OFFLINE_VOICES_BASE_URL
                </span>{" "}
                در بیلد استفاده کنید).
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                id="offline-repo-url"
                dir="ltr"
                type="url"
                value={baseUrlDraft}
                onChange={(e) => setBaseUrlDraft(e.target.value)}
                placeholder="https://cdn.example.com/piper-voices"
                className="flex-1 px-3 py-2 text-xs font-mono text-zinc-900 dark:text-zinc-100 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 rounded-lg focus:outline-none focus:border-blue-700 dark:focus:border-blue-500"
              />
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                ذخیره نشانی
              </button>
            </div>
            {repoMessage && (
              <p className="text-xs text-zinc-600 dark:text-zinc-300">
                {repoMessage}
              </p>
            )}
          </form>
        )}

        {/* Storage Context Line */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-zinc-500 dark:text-zinc-400">
          <span>
            محل ذخیره:{" "}
            {isNativeAndroid
              ? "حافظه داخلی اختصاصی اپلیکیشن اندروید"
              : "حافظه مرورگر (IndexedDB)"}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            وضعیت مخزن دانلود:{" "}
            {isValidHttpsBaseUrl(baseUrl) ? "متصل و آماده دریافت" : "تنظیم نشده"}
          </span>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="px-3.5 py-2.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/70 flex items-start gap-2 text-xs text-red-800 dark:text-red-200 leading-6"
          >
            <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {statusMsg && (
          <div
            role="status"
            className="px-3.5 py-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/70 flex items-start gap-2 text-xs text-emerald-800 dark:text-emerald-200 leading-6"
          >
            <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            <span>{statusMsg}</span>
          </div>
        )}
      </div>

      {/* Downloadable Packs Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {OFFLINE_VOICE_PACKS.map((pack) => {
          const installed = installedMap[pack.id];
          const isDownloading = downloadingId === pack.id;
          const isSpeaking = speakingPackId === pack.id;
          const currentProgress =
            isDownloading && progress?.packId === pack.id ? progress : null;

          return (
            <article
              key={pack.id}
              className={`bg-white dark:bg-zinc-900 border rounded-xl p-5 flex flex-col justify-between transition-colors ${
                installed
                  ? "border-emerald-600/60 dark:border-emerald-500/60"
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
                      {installed && (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                          <Check className="w-3.5 h-3.5" />
                          <span>دانلودشده</span>
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400 mt-1 tabular-nums">
                      <span>{pack.genderLabelFa}</span>
                      <span aria-hidden="true">·</span>
                      <span>{pack.styleFa}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {installed
                          ? formatBytesFa(installed.totalBytes)
                          : `حدود ${pack.approxSizeMb.toLocaleString("fa-IR")} مگابایت`}
                      </span>
                    </div>
                  </div>

                  {installed && (
                    <button
                      type="button"
                      onClick={() => handleDelete(pack)}
                      aria-label={`حذف بسته آفلاین ${pack.nameFa}`}
                      className="p-1.5 rounded-lg text-zinc-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <p className="text-sm text-zinc-600 dark:text-zinc-300 mt-3 leading-7">
                  {pack.descriptionFa}
                </p>

                <div className="mt-3 pt-3 border-t border-zinc-100 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-500 dark:text-zinc-400">
                  <span>مناسب برای: {pack.recommendedForFa}</span>
                  <span dir="ltr" className="font-mono">
                    {pack.modelName} · {(pack.sampleRateHz / 1000).toFixed(1)} kHz
                  </span>
                </div>

                {/* Live Download Progress */}
                {isDownloading && (
                  <div className="mt-3 space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] text-zinc-600 dark:text-zinc-300 tabular-nums">
                      <span>
                        {currentProgress?.stage === "config"
                          ? "در حال دریافت فایل پیکربندی..."
                          : "در حال دریافت فایل مدل صوتی..."}
                      </span>
                      <span>
                        {currentProgress && currentProgress.totalBytes > 0
                          ? `${currentProgress.percent.toLocaleString("fa-IR")}٪`
                          : currentProgress
                          ? formatBytesFa(currentProgress.loadedBytes)
                          : "در حال اتصال..."}
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                      <div
                        className="h-full bg-blue-700 dark:bg-blue-500 transition-all duration-150"
                        style={{
                          width: `${currentProgress?.percent || 8}%`,
                        }}
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 mt-5 pt-4 border-t border-zinc-100 dark:border-zinc-800">
                <button
                  type="button"
                  onClick={() => handleTestDeviceTts(pack)}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isSpeaking
                      ? "bg-blue-700 dark:bg-blue-600 text-white"
                      : "bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 hover:bg-zinc-200 dark:hover:bg-zinc-700"
                  }`}
                >
                  {isSpeaking ? (
                    <Square className="w-3.5 h-3.5 fill-current" />
                  ) : (
                    <Play className="w-3.5 h-3.5 fill-current" />
                  )}
                  <span>
                    {isSpeaking ? "توقف پخش" : "تست با موتور دستگاه"}
                  </span>
                </button>

                {isDownloading ? (
                  <button
                    type="button"
                    onClick={handleCancelDownload}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-red-700 dark:text-red-400 bg-red-50 hover:bg-red-100 dark:bg-red-950/40 dark:hover:bg-red-950/60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>لغو دانلود</span>
                  </button>
                ) : installed ? (
                  <button
                    type="button"
                    onClick={() => handleDelete(pack)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>حذف بسته</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleDownload(pack)}
                    disabled={downloadingId !== null}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-700 disabled:bg-zinc-300 dark:disabled:bg-zinc-700 disabled:text-zinc-500 dark:disabled:text-zinc-400 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>دانلود بسته آفلاین</span>
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
};
