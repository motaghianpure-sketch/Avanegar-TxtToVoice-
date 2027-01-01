import React, { useMemo, useState } from "react";
import {
  ArrowUpLeft,
  Download,
  Pause,
  Play,
  Trash2,
} from "lucide-react";
import {
  downloadAudioWav,
  formatPersianDate,
  formatTimecode,
  type NarrationRecord,
} from "../utils/audio.ts";

interface ArchiveViewProps {
  records: NarrationRecord[];
  playingArchiveId: string | null;
  onTogglePlayRecord: (record: NarrationRecord) => void;
  onLoadIntoStudio: (record: NarrationRecord) => void;
  onDeleteRecord: (id: string) => void;
  onGoToStudio: () => void;
}

export const ArchiveView: React.FC<ArchiveViewProps> = ({
  records,
  playingArchiveId,
  onTogglePlayRecord,
  onLoadIntoStudio,
  onDeleteRecord,
  onGoToStudio,
}) => {
  const [search, setSearch] = useState("");
  const [modeFilter, setModeFilter] = useState<"all" | "single" | "dialogue">(
    "all"
  );

  const filtered = useMemo(() => {
    const q = search.trim();
    return records.filter((rec) => {
      const matchesMode = modeFilter === "all" || rec.mode === modeFilter;
      const matchesText =
        !q ||
        rec.fullText.includes(q) ||
        rec.voiceLabelFa.includes(q) ||
        rec.toneLabelFa.includes(q);
      return matchesMode && matchesText;
    });
  }, [records, search, modeFilter]);

  return (
    <section aria-label="آرشیو نریشن‌های ساخته‌شده" className="space-y-6">
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-zinc-900 dark:text-zinc-100">
              آرشیو نریشن‌های تولیدشده
            </h1>
            <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1.5">
              فایل‌های صوتی ساخته‌شده روی مرورگر شما ذخیره می‌شوند و در هر زمان قابل پخش، ویرایش مجدد یا دانلود هستند.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="جستجو در متن، صدا یا لحن..."
              aria-label="جستجو در آرشیو"
              className="w-52 px-3 py-2 text-xs bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:bg-white dark:focus:bg-zinc-900 focus:border-blue-700 dark:focus:border-blue-500 transition-colors"
            />

            <div className="flex items-center gap-0.5 p-0.5 bg-zinc-100 dark:bg-zinc-800 rounded-lg">
              {[
                { id: "all", label: "همه" },
                { id: "single", label: "تک‌گوینده" },
                { id: "dialogue", label: "دو نفره" },
              ].map((tab) => {
                const active = modeFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() =>
                      setModeFilter(tab.id as "all" | "single" | "dialogue")
                    }
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? "bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 shadow-xs"
                        : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {records.length === 0 ? (
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-12 text-center">
          <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
            هنوز نریشنی در آرشیو شما ثبت نشده است
          </h2>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-2 max-w-md mx-auto leading-7">
            متن فارسی خود را در استودیو وارد کنید، صدا و لحن مناسب را برگزینید و اولین نریشن صوتی خود را بسازید.
          </p>
          <button
            type="button"
            onClick={onGoToStudio}
            className="mt-5 px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            ساخت اولین نریشن
          </button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-10 text-center">
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            موردی مطابق جستجوی شما در آرشیو یافت نشد.
          </p>
        </div>
      ) : (
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl divide-y divide-zinc-200 dark:divide-zinc-800 overflow-hidden">
          {filtered.map((rec) => {
            const isPlaying = playingArchiveId === rec.id;
            return (
              <div
                key={rec.id}
                className="flex flex-col md:flex-row md:items-center justify-between gap-4 px-5 py-4 hover:bg-zinc-50/70 dark:hover:bg-zinc-800/40 transition-colors"
              >
                <div className="flex items-start gap-3.5 min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => onTogglePlayRecord(rec)}
                    aria-label={isPlaying ? "توقف پخش" : "پخش فایل صوتی"}
                    className={`mt-0.5 inline-flex items-center justify-center w-9 h-9 rounded-lg transition-colors shrink-0 cursor-pointer ${
                      isPlaying
                        ? "bg-blue-700 dark:bg-blue-600 text-white"
                        : "bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 hover:bg-zinc-200 dark:hover:bg-zinc-700"
                    }`}
                  >
                    {isPlaying ? (
                      <Pause className="w-4 h-4 fill-current" />
                    ) : (
                      <Play className="w-4 h-4 fill-current translate-x-[1px]" />
                    )}
                  </button>

                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-zinc-900 dark:text-zinc-100 font-medium line-clamp-2 leading-6">
                      {rec.textPreview}
                    </p>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400 mt-1.5">
                      <span className="font-medium text-zinc-700 dark:text-zinc-300">
                        {rec.voiceLabelFa}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>لحن {rec.toneLabelFa}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {rec.mode === "dialogue" ? "گفت‌وگوی دو نفره" : "تک‌گوینده"}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span dir="ltr" className="font-mono tabular-nums">
                        {formatTimecode(rec.durationSec)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{formatPersianDate(rec.createdAt)}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 self-end md:self-center">
                  <button
                    type="button"
                    onClick={() => onLoadIntoStudio(rec)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <span>بازکردن در استودیو</span>
                    <ArrowUpLeft className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      downloadAudioWav(
                        rec.audioBase64,
                        rec.mimeType,
                        `avanegar-${rec.voiceId}-${rec.toneId}`
                      )
                    }
                    aria-label="دانلود فایل WAV"
                    title="دانلود فایل WAV"
                    className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => onDeleteRecord(rec.id)}
                    aria-label="حذف از آرشیو"
                    title="حذف از آرشیو"
                    className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-zinc-500 dark:text-zinc-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
