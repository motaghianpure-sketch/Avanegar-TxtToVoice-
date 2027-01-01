import React, { useState } from "react";
import {
  AlertTriangle,
  ArrowUpLeft,
  Check,
  Copy,
  Scissors,
  X,
} from "lucide-react";
import type {
  DialogueSplitChunk,
  SplitTextChunk,
} from "../utils/textSplitter.ts";

interface TextSplitGuideProps {
  mode: "single" | "dialogue";
  totalChars: number;
  maxLimit: number;
  singleChunks: SplitTextChunk[];
  dialogueChunks: DialogueSplitChunk[];
  isQueuedView?: boolean;
  activeChunkIndex?: number | null;
  onLoadSingleChunk: (chunk: SplitTextChunk) => void;
  onLoadDialogueChunk: (chunk: DialogueSplitChunk) => void;
  onRestoreOriginal?: () => void;
  onDismiss?: () => void;
}

export const TextSplitGuide: React.FC<TextSplitGuideProps> = ({
  mode,
  totalChars,
  maxLimit,
  singleChunks,
  dialogueChunks,
  isQueuedView = false,
  activeChunkIndex = null,
  onLoadSingleChunk,
  onLoadDialogueChunk,
  onRestoreOriginal,
  onDismiss,
}) => {
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);
  const partCount =
    mode === "single" ? singleChunks.length : dialogueChunks.length;
  const isOverLimit = totalChars > maxLimit;

  const handleCopy = async (text: string, idx: number) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIndex(idx);
      window.setTimeout(() => setCopiedIndex(null), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  if (partCount <= 1 && !isOverLimit) return null;

  return (
    <section
      id="text-split-guide"
      aria-label="راهنمای تقسیم متن طولانی"
      className={`mx-6 mb-5 rounded-xl border overflow-hidden ${
        isQueuedView
          ? "border-blue-200 dark:border-blue-800/70 bg-blue-50/50 dark:bg-blue-950/25"
          : isOverLimit
          ? "border-amber-300 dark:border-amber-700/80 bg-amber-50/70 dark:bg-amber-950/25"
          : "border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
      }`}
    >
      {/* Header */}
      <div className="px-4 py-3 border-b border-black/5 dark:border-white/10 flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          {isQueuedView ? (
            <Scissors className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          )}
          <div className="min-w-0">
            <h3 className="text-xs font-bold text-zinc-900 dark:text-zinc-100">
              {isQueuedView
                ? `متن کامل شما به ${partCount.toLocaleString("fa-IR")} بخش تقسیم شده است`
                : `متن طولانی است — دقیقاً به ${partCount.toLocaleString("fa-IR")} بخش تقسیم کنید`}
            </h3>
            <p className="text-xs text-zinc-600 dark:text-zinc-300 mt-0.5 leading-5">
              {isQueuedView
                ? "هر بخش را به ترتیب بارگذاری و تولید کنید؛ در پایان می‌توانید متن کامل اولیه را بازگردانید."
                : `طول فعلی ${totalChars.toLocaleString("fa-IR")} کاراکتر است (حداکثر مجاز هر نوبت: ${maxLimit.toLocaleString("fa-IR")} کاراکتر). بهترین نقاط برش طبیعی در پایان پاراگراف یا جمله مشخص شده‌اند:`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isQueuedView && onRestoreOriginal && (
            <button
              type="button"
              onClick={onRestoreOriginal}
              className="px-2.5 py-1 text-xs font-medium text-blue-700 dark:text-blue-300 hover:underline whitespace-nowrap cursor-pointer"
            >
              بازگردانی متن کامل
            </button>
          )}
          {onDismiss && !isOverLimit && !isQueuedView && (
            <button
              type="button"
              onClick={onDismiss}
              aria-label="بستن راهنمای تقسیم متن"
              className="p-1 text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Exact Split Points List */}
      <div className="divide-y divide-black/5 dark:divide-white/10 max-h-[300px] overflow-y-auto">
        {mode === "single"
          ? singleChunks.map((chunk) => {
              const isActive = activeChunkIndex === chunk.index;
              return (
                <div
                  key={chunk.index}
                  className={`px-4 py-3 space-y-2 ${
                    isActive
                      ? "bg-white/80 dark:bg-zinc-900/70"
                      : ""
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-400 tabular-nums">
                      <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                        بخش {chunk.index.toLocaleString("fa-IR")}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        خط {chunk.startLine.toLocaleString("fa-IR")} تا{" "}
                        {chunk.endLine.toLocaleString("fa-IR")}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        کاراکتر {chunk.startChar.toLocaleString("fa-IR")} تا{" "}
                        {chunk.endChar.toLocaleString("fa-IR")}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {chunk.charCount.toLocaleString("fa-IR")} کاراکتر (حدود{" "}
                        {chunk.estimatedSec.toLocaleString("fa-IR")} ثانیه)
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleCopy(chunk.text, chunk.index)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-zinc-700 dark:text-zinc-200 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-700 rounded-md transition-colors whitespace-nowrap cursor-pointer"
                      >
                        {copiedIndex === chunk.index ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                            <span>کپی شد</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span>کپی</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => onLoadSingleChunk(chunk)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                          isActive
                            ? "bg-blue-700 text-white dark:bg-blue-600"
                            : "bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-white"
                        }`}
                      >
                        <span>
                          {isActive ? "در حال ویرایش" : "بارگذاری این بخش"}
                        </span>
                        {!isActive && <ArrowUpLeft className="w-3 h-3" />}
                      </button>
                    </div>
                  </div>

                  {/* Exact Visual Split Landmark */}
                  {chunk.nextFirstWords && (
                    <div className="text-xs text-zinc-700 dark:text-zinc-300 bg-white/80 dark:bg-zinc-900/80 border border-zinc-200/80 dark:border-zinc-700/80 rounded-lg px-3 py-2 leading-6">
                      <span className="font-semibold text-amber-800 dark:text-amber-300">
                        نقطه برش دقیق ({chunk.splitReasonFa} — پایان خط{" "}
                        {chunk.endLine.toLocaleString("fa-IR")}):
                      </span>{" "}
                      <span>پایان بخش {chunk.index.toLocaleString("fa-IR")}:</span>{" "}
                      <span className="font-medium text-zinc-900 dark:text-zinc-100">
                        «...{chunk.lastWords}»
                      </span>{" "}
                      <span aria-hidden="true" className="text-amber-700 dark:text-amber-400 font-bold mx-1">
                        |
                      </span>{" "}
                      <span>شروع بخش {(chunk.index + 1).toLocaleString("fa-IR")}:</span>{" "}
                      <span className="font-medium text-zinc-900 dark:text-zinc-100">
                        «{chunk.nextFirstWords}...»
                      </span>
                    </div>
                  )}
                </div>
              );
            })
          : dialogueChunks.map((chunk) => {
              const isActive = activeChunkIndex === chunk.index;
              const combinedText = chunk.turns.map((t) => t.text).join("\n");
              return (
                <div
                  key={chunk.index}
                  className={`px-4 py-3 space-y-2 ${
                    isActive ? "bg-white/80 dark:bg-zinc-900/70" : ""
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-400 tabular-nums">
                      <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                        بخش {chunk.index.toLocaleString("fa-IR")}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        دیالوگ {chunk.startTurn.toLocaleString("fa-IR")} تا{" "}
                        {chunk.endTurn.toLocaleString("fa-IR")}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {chunk.charCount.toLocaleString("fa-IR")} کاراکتر (حدود{" "}
                        {chunk.estimatedSec.toLocaleString("fa-IR")} ثانیه)
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleCopy(combinedText, chunk.index)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-zinc-700 dark:text-zinc-200 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-700 rounded-md transition-colors whitespace-nowrap cursor-pointer"
                      >
                        {copiedIndex === chunk.index ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                            <span>کپی شد</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span>کپی</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => onLoadDialogueChunk(chunk)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                          isActive
                            ? "bg-blue-700 text-white dark:bg-blue-600"
                            : "bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-white"
                        }`}
                      >
                        <span>
                          {isActive ? "در حال ویرایش" : "بارگذاری این بخش"}
                        </span>
                        {!isActive && <ArrowUpLeft className="w-3 h-3" />}
                      </button>
                    </div>
                  </div>

                  {chunk.nextFirstWords && (
                    <div className="text-xs text-zinc-700 dark:text-zinc-300 bg-white/80 dark:bg-zinc-900/80 border border-zinc-200/80 dark:border-zinc-700/80 rounded-lg px-3 py-2 leading-6">
                      <span className="font-semibold text-amber-800 dark:text-amber-300">
                        نقطه برش پیشنهادی (پس از دیالوگ{" "}
                        {chunk.endTurn.toLocaleString("fa-IR")}):
                      </span>{" "}
                      <span>«...{chunk.lastWords}»</span>{" "}
                      <span aria-hidden="true" className="text-amber-700 dark:text-amber-400 font-bold mx-1">
                        |
                      </span>{" "}
                      <span>«{chunk.nextFirstWords}...»</span>
                    </div>
                  )}
                </div>
              );
            })}
      </div>
    </section>
  );
};
