import React, { useState } from "react";
import {
  ArrowUpLeft,
  Check,
  Cloud,
  HardDriveDownload,
  Loader2,
  Mic,
  Play,
  Square,
  Trash2,
} from "lucide-react";
import {
  TONES,
  VOICES,
  type VoiceGender,
  type VoiceProfile,
} from "../data/catalog.ts";
import { OfflineVoicesSection } from "./OfflineVoicesSection.tsx";

interface VoiceLibraryViewProps {
  customVoices: VoiceProfile[];
  onOpenCustomVoiceModal: () => void;
  onDeleteCustomVoice: (id: string) => void;
  selectedVoiceId: string;
  selectedOfflineVoiceId: string;
  selectedToneId: string;
  onSelectTone: (toneId: string) => void;
  onUseVoiceInStudio: (voiceId: string) => void;
  onUseOfflineVoiceInStudio: (packId: string) => void;
  previewingVoiceId: string | null;
  loadingPreviewVoiceId: string | null;
  onPreviewVoice: (voiceId: string) => void;
}

export const VoiceLibraryView: React.FC<VoiceLibraryViewProps> = ({
  customVoices,
  onOpenCustomVoiceModal,
  onDeleteCustomVoice,
  selectedVoiceId,
  selectedOfflineVoiceId,
  selectedToneId,
  onSelectTone,
  onUseVoiceInStudio,
  onUseOfflineVoiceInStudio,
  previewingVoiceId,
  loadingPreviewVoiceId,
  onPreviewVoice,
}) => {
  const [libraryTab, setLibraryTab] = useState<"cloud" | "offline">("cloud");
  const [genderFilter, setGenderFilter] = useState<"all" | VoiceGender>("all");
  const [searchQuery, setSearchQuery] = useState("");

  const allVoices = [...customVoices, ...VOICES];

  const filteredVoices = allVoices.filter((voice) => {
    const matchesGender =
      genderFilter === "all" || voice.gender === genderFilter;
    const q = searchQuery.trim();
    const matchesQuery =
      !q ||
      voice.nameFa.includes(q) ||
      voice.timbreFa.includes(q) ||
      voice.bestForFa.includes(q) ||
      voice.descriptionFa.includes(q);
    return matchesGender && matchesQuery;
  });

  const activeTone = TONES.find((t) => t.id === selectedToneId) ?? TONES[0];

  return (
    <section aria-label="کتابخانه صداهای فارسی" className="space-y-6">
      {/* Sub-navigation: Cloud Studio Voices vs Downloadable Offline Packs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="نوع صداهای کتابخانه"
          className="inline-flex items-center gap-1 p-1 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl"
        >
          <button
            type="button"
            role="tab"
            aria-selected={libraryTab === "cloud"}
            onClick={() => setLibraryTab("cloud")}
            className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              libraryTab === "cloud"
                ? "bg-blue-700 dark:bg-blue-600 text-white"
                : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
            }`}
          >
            <Cloud className="w-3.5 h-3.5" />
            <span>صداهای ابری (استودیویی)</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={libraryTab === "offline"}
            onClick={() => setLibraryTab("offline")}
            className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              libraryTab === "offline"
                ? "bg-blue-700 dark:bg-blue-600 text-white"
                : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
            }`}
          >
            <HardDriveDownload className="w-3.5 h-3.5" />
            <span>
              صداهای آفلاین داخل برنامه (۲ صدا)
            </span>
          </button>
        </div>
      </div>

      {libraryTab === "offline" ? (
        <OfflineVoicesSection
          selectedOfflineVoiceId={selectedOfflineVoiceId}
          onUseOfflineVoiceInStudio={onUseOfflineVoiceInStudio}
        />
      ) : (
        <>
      {/* Header & Controls */}
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-6">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">
          <div>
            <h1 className="text-xl font-bold text-zinc-900 dark:text-zinc-100">
              کتابخانه صداهای نریشن فارسی
            </h1>
            <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1.5 max-w-2xl leading-7">
              نمونه هر گوینده را با لحن انتخابی بشنوید، صدای اختصاصی خودتان را بسازید و مناسب‌ترین صدا را برای پروژه انتخاب کنید.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onOpenCustomVoiceModal}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Mic className="w-3.5 h-3.5" />
              <span>ساخت صدای اختصاصی</span>
            </button>

            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="جستجو در نام، سبک یا کاربرد..."
              aria-label="جستجو در کتابخانه صداها"
              className="w-52 px-3 py-2 text-xs bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:bg-white dark:focus:bg-zinc-900 focus:border-blue-700 dark:focus:border-blue-500 transition-colors"
            />

            <div className="flex items-center gap-0.5 p-0.5 bg-zinc-100 dark:bg-zinc-800 rounded-lg">
              {[
                { id: "all", label: "همه صداها" },
                { id: "female", label: "صدای زن" },
                { id: "male", label: "صدای مرد" },
              ].map((tab) => {
                const active = genderFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() =>
                      setGenderFilter(tab.id as "all" | VoiceGender)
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

        {/* Tone bar for auditioning voices in any tone */}
        <div className="mt-5 pt-5 border-t border-zinc-100 dark:border-zinc-800 flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400 ml-2">
            تست صدا با لحن:
          </span>
          {TONES.map((tone) => {
            const active = tone.id === selectedToneId;
            return (
              <button
                key={tone.id}
                type="button"
                onClick={() => onSelectTone(tone.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? "bg-blue-700 dark:bg-blue-600 text-white"
                    : "bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700"
                }`}
              >
                {tone.nameFa}
              </button>
            );
          })}
        </div>
      </div>

      {/* Voices Directory Grid */}
      {filteredVoices.length === 0 ? (
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-10 text-center">
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            صدایی با فیلتر انتخاب‌شده یافت نشد.
          </p>
          <button
            type="button"
            onClick={() => {
              setGenderFilter("all");
              setSearchQuery("");
            }}
            className="mt-3 px-4 py-2 text-xs font-medium text-blue-700 dark:text-blue-400 hover:text-blue-800 cursor-pointer"
          >
            پاک کردن فیلترها
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredVoices.map((voice) => {
            const isSelected = selectedVoiceId === voice.id;
            const isPreviewing = previewingVoiceId === voice.id;
            const isLoading = loadingPreviewVoiceId === voice.id;

            return (
              <article
                key={voice.id}
                className={`bg-white dark:bg-zinc-900 border rounded-xl p-5 flex flex-col justify-between transition-colors ${
                  isSelected
                    ? "border-blue-700 dark:border-blue-500"
                    : "border-zinc-200 dark:border-zinc-800"
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                          {voice.nameFa}
                        </h2>
                        {voice.isCustom && (
                          <span className="text-xs font-medium text-blue-700 dark:text-blue-400">
                            · صدای اختصاصی
                          </span>
                        )}
                        {isSelected && (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 dark:text-blue-400">
                            <Check className="w-3.5 h-3.5" />
                            <span>انتخاب فعلی</span>
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                        <span>{voice.genderLabelFa}</span>
                        <span aria-hidden="true">·</span>
                        <span>{voice.timbreFa}</span>
                        <span aria-hidden="true">·</span>
                        <span>{voice.bestForFa}</span>
                      </div>
                    </div>

                    {voice.isCustom && (
                      <button
                        type="button"
                        onClick={() => onDeleteCustomVoice(voice.id)}
                        aria-label={`حذف صدای ${voice.nameFa}`}
                        className="p-1.5 rounded-lg text-zinc-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  <p className="text-sm text-zinc-600 dark:text-zinc-300 mt-3 leading-7">
                    {voice.descriptionFa}
                  </p>

                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-3 pt-3 border-t border-zinc-100 dark:border-zinc-800 leading-6">
                    نمونه متن ({activeTone.nameFa}): «{voice.previewTextFa}»
                  </p>
                </div>

                <div className="flex items-center justify-between gap-3 mt-5 pt-4 border-t border-zinc-100 dark:border-zinc-800">
                  <button
                    type="button"
                    onClick={() => onPreviewVoice(voice.id)}
                    disabled={isLoading}
                    className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isPreviewing
                        ? "bg-blue-700 dark:bg-blue-600 text-white"
                        : "bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 hover:bg-zinc-200 dark:hover:bg-zinc-700"
                    }`}
                  >
                    {isLoading ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : isPreviewing ? (
                      <Square className="w-3.5 h-3.5 fill-current" />
                    ) : (
                      <Play className="w-3.5 h-3.5 fill-current" />
                    )}
                    <span>
                      {isLoading
                        ? "در حال آماده‌سازی..."
                        : isPreviewing
                        ? "توقف پخش"
                        : "شنیدن نمونه صدا"}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onUseVoiceInStudio(voice.id)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-blue-700 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300 hover:bg-blue-50 dark:hover:bg-blue-950/40 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>انتخاب در استودیو</span>
                    <ArrowUpLeft className="w-3.5 h-3.5" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
        </>
      )}
    </section>
  );
};
