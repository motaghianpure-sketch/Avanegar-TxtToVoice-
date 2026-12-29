import React, { useState } from "react";
import { ArrowUpLeft, Check, Loader2, Play, Square } from "lucide-react";
import {
  TONES,
  VOICES,
  type VoiceGender,
} from "../data/catalog.ts";

interface VoiceLibraryViewProps {
  selectedVoiceId: string;
  selectedToneId: string;
  onSelectTone: (toneId: string) => void;
  onUseVoiceInStudio: (voiceId: string) => void;
  previewingVoiceId: string | null;
  loadingPreviewVoiceId: string | null;
  onPreviewVoice: (voiceId: string) => void;
}

export const VoiceLibraryView: React.FC<VoiceLibraryViewProps> = ({
  selectedVoiceId,
  selectedToneId,
  onSelectTone,
  onUseVoiceInStudio,
  previewingVoiceId,
  loadingPreviewVoiceId,
  onPreviewVoice,
}) => {
  const [genderFilter, setGenderFilter] = useState<"all" | VoiceGender>("all");
  const [searchQuery, setSearchQuery] = useState("");

  const filteredVoices = VOICES.filter((voice) => {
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
      {/* Header & Controls */}
      <div className="bg-white border border-zinc-200 rounded-xl p-6">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">
          <div>
            <h1 className="text-xl font-bold text-zinc-900">
              کتابخانه صداهای نریشن فارسی
            </h1>
            <p className="text-sm text-zinc-600 mt-1.5 max-w-2xl leading-7">
              نمونه هر گوینده را با لحن انتخابی بشنوید و صدای متناسب با پروژه مستند، کتاب صوتی، تبلیغات یا پادکست خود را انتخاب کنید.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="جستجو در نام، سبک یا کاربرد..."
              aria-label="جستجو در کتابخانه صداها"
              className="w-56 px-3 py-2 text-xs bg-zinc-50 border border-zinc-200 rounded-lg text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:bg-white focus:border-blue-700 transition-colors"
            />

            <div className="flex items-center gap-0.5 p-0.5 bg-zinc-100 rounded-lg">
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
                        ? "bg-white text-zinc-900 shadow-xs"
                        : "text-zinc-600 hover:text-zinc-900"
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
        <div className="mt-5 pt-5 border-t border-zinc-100 flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-zinc-500 ml-2">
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
                    ? "bg-blue-700 text-white"
                    : "bg-zinc-100 text-zinc-700 hover:bg-zinc-200"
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
        <div className="bg-white border border-zinc-200 rounded-xl p-10 text-center">
          <p className="text-sm text-zinc-600">
            صدایی با فیلتر انتخاب‌شده یافت نشد.
          </p>
          <button
            type="button"
            onClick={() => {
              setGenderFilter("all");
              setSearchQuery("");
            }}
            className="mt-3 px-4 py-2 text-xs font-medium text-blue-700 hover:text-blue-800 cursor-pointer"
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
                className={`bg-white border rounded-xl p-5 flex flex-col justify-between transition-colors ${
                  isSelected ? "border-blue-700" : "border-zinc-200"
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="text-base font-bold text-zinc-900">
                          {voice.nameFa}
                        </h2>
                        {isSelected && (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-blue-700">
                            <Check className="w-3.5 h-3.5" />
                            <span>انتخاب فعلی</span>
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-zinc-500 mt-1">
                        <span>{voice.genderLabelFa}</span>
                        <span aria-hidden="true">·</span>
                        <span>{voice.timbreFa}</span>
                        <span aria-hidden="true">·</span>
                        <span>{voice.bestForFa}</span>
                      </div>
                    </div>
                  </div>

                  <p className="text-sm text-zinc-600 mt-3 leading-7">
                    {voice.descriptionFa}
                  </p>

                  <p className="text-xs text-zinc-500 mt-3 pt-3 border-t border-zinc-100 leading-6">
                    نمونه متن ({activeTone.nameFa}): «{voice.previewTextFa}»
                  </p>
                </div>

                <div className="flex items-center justify-between gap-3 mt-5 pt-4 border-t border-zinc-100">
                  <button
                    type="button"
                    onClick={() => onPreviewVoice(voice.id)}
                    disabled={isLoading}
                    className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isPreviewing
                        ? "bg-blue-700 text-white"
                        : "bg-zinc-100 text-zinc-800 hover:bg-zinc-200"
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
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-blue-700 hover:text-blue-800 hover:bg-blue-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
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
    </section>
  );
};
