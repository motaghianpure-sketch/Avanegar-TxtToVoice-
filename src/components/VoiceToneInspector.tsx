import React, { useState } from "react";
import { Check, Loader2, Mic, Play, Square, Trash2 } from "lucide-react";
import {
  EXPRESSIVENESS_OPTIONS,
  PACE_OPTIONS,
  TONES,
  VOICES,
  type EngineQuality,
  type ExpressivenessLevel,
  type NarrationMode,
  type SpeakingPace,
  type VoiceGender,
  type VoiceProfile,
} from "../data/catalog.ts";

interface VoiceToneInspectorProps {
  mode: NarrationMode;
  customVoices: VoiceProfile[];
  onOpenCustomVoiceModal: () => void;
  onDeleteCustomVoice: (id: string) => void;
  selectedVoiceId: string;
  onSelectVoice: (id: string) => void;
  selectedVoiceBId: string;
  onSelectVoiceB: (id: string) => void;
  selectedToneId: string;
  onSelectTone: (id: string) => void;
  pace: SpeakingPace;
  onSelectPace: (pace: SpeakingPace) => void;
  intensity: ExpressivenessLevel;
  onSelectIntensity: (level: ExpressivenessLevel) => void;
  engine: EngineQuality;
  onSelectEngine: (engine: EngineQuality) => void;
  customDirection: string;
  onChangeCustomDirection: (value: string) => void;
  previewingVoiceId: string | null;
  loadingPreviewVoiceId: string | null;
  onPreviewVoice: (voiceId: string) => void;
}

export const VoiceToneInspector: React.FC<VoiceToneInspectorProps> = ({
  mode,
  customVoices,
  onOpenCustomVoiceModal,
  onDeleteCustomVoice,
  selectedVoiceId,
  onSelectVoice,
  selectedVoiceBId,
  onSelectVoiceB,
  selectedToneId,
  onSelectTone,
  pace,
  onSelectPace,
  intensity,
  onSelectIntensity,
  engine,
  onSelectEngine,
  customDirection,
  onChangeCustomDirection,
  previewingVoiceId,
  loadingPreviewVoiceId,
  onPreviewVoice,
}) => {
  const [genderFilter, setGenderFilter] = useState<"all" | VoiceGender>("all");
  const [activeSpeakerSlot, setActiveSpeakerSlot] = useState<"A" | "B">("A");

  const allVoices = [...customVoices, ...VOICES];

  const filteredVoices = allVoices.filter(
    (v) => genderFilter === "all" || v.gender === genderFilter
  );

  const currentSlotVoiceId =
    mode === "dialogue" && activeSpeakerSlot === "B"
      ? selectedVoiceBId
      : selectedVoiceId;

  const handleVoiceChoose = (voiceId: string) => {
    if (mode === "dialogue" && activeSpeakerSlot === "B") {
      onSelectVoiceB(voiceId);
    } else {
      onSelectVoice(voiceId);
    }
  };

  const selectedVoiceObj =
    allVoices.find((v) => v.id === currentSlotVoiceId) ?? VOICES[0];

  return (
    <aside
      aria-label="تنظیمات صدا و لحن نریشن"
      className="flex flex-col divide-y divide-zinc-200 dark:divide-zinc-800"
    >
      {/* Section 1: Voice Selection */}
      <div className="p-5 sm:p-6">
        <div className="flex items-center justify-between gap-3 mb-3.5">
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            انتخاب صدای گوینده
          </h2>

          {/* Functional gender filter segmented control */}
          <div
            role="tablist"
            aria-label="فیلتر جنسیت صدا"
            className="flex items-center gap-0.5 p-0.5 bg-zinc-100 dark:bg-zinc-800 rounded-lg"
          >
            {[
              { id: "all", label: "همه" },
              { id: "female", label: "زن" },
              { id: "male", label: "مرد" },
            ].map((tab) => {
              const active = genderFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() =>
                    setGenderFilter(tab.id as "all" | VoiceGender)
                  }
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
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

        {/* Custom Voice Recording Entry Point */}
        <button
          type="button"
          onClick={onOpenCustomVoiceModal}
          className="w-full mb-3.5 inline-flex items-center justify-center gap-2 px-3.5 py-2.5 text-xs font-medium text-blue-800 dark:text-blue-200 bg-blue-50/80 dark:bg-blue-950/35 border border-dashed border-blue-300 dark:border-blue-700/80 hover:bg-blue-100/70 dark:hover:bg-blue-950/60 rounded-lg transition-colors cursor-pointer"
        >
          <Mic className="w-3.5 h-3.5 shrink-0" />
          <span>ساخت صدای اختصاصی با ضبط صدای خودتان</span>
        </button>

        {/* Dialogue speaker slot selector when in dual-speaker mode */}
        {mode === "dialogue" && (
          <div className="flex items-center gap-1 p-1 bg-zinc-100 dark:bg-zinc-800 rounded-lg mb-3.5">
            <button
              type="button"
              onClick={() => setActiveSpeakerSlot("A")}
              className={`flex-1 py-1.5 px-3 text-xs font-medium rounded-md transition-colors whitespace-nowrap truncate cursor-pointer ${
                activeSpeakerSlot === "A"
                  ? "bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 shadow-xs"
                  : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
              }`}
            >
              گوینده اول:{" "}
              {allVoices.find((v) => v.id === selectedVoiceId)?.nameFa}
            </button>
            <button
              type="button"
              onClick={() => setActiveSpeakerSlot("B")}
              className={`flex-1 py-1.5 px-3 text-xs font-medium rounded-md transition-colors whitespace-nowrap truncate cursor-pointer ${
                activeSpeakerSlot === "B"
                  ? "bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 shadow-xs"
                  : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
              }`}
            >
              گوینده دوم:{" "}
              {allVoices.find((v) => v.id === selectedVoiceBId)?.nameFa}
            </button>
          </div>
        )}

        {/* Voice List — clean single-elevation rows with hairline dividers */}
        <div className="divide-y divide-zinc-100 dark:divide-zinc-800 border border-zinc-200 dark:border-zinc-800 rounded-lg overflow-hidden bg-white dark:bg-zinc-900 max-h-[300px] overflow-y-auto">
          {filteredVoices.map((voice) => {
            const isSelected = currentSlotVoiceId === voice.id;
            const isPreviewing = previewingVoiceId === voice.id;
            const isLoadingPreview = loadingPreviewVoiceId === voice.id;

            return (
              <div
                key={voice.id}
                className={`flex items-center justify-between gap-2.5 px-3.5 py-2.5 transition-colors ${
                  isSelected
                    ? "bg-blue-50/70 dark:bg-blue-950/35"
                    : "hover:bg-zinc-50 dark:hover:bg-zinc-800/60"
                }`}
              >
                <button
                  type="button"
                  onClick={() => handleVoiceChoose(voice.id)}
                  className="flex-1 min-w-0 text-right cursor-pointer focus-visible:outline-2 focus-visible:outline-blue-700 rounded"
                >
                  <div className="flex items-center gap-2">
                    <span
                      className={`text-sm font-semibold truncate ${
                        isSelected
                          ? "text-blue-800 dark:text-blue-200"
                          : "text-zinc-900 dark:text-zinc-100"
                      }`}
                    >
                      {voice.nameFa}
                    </span>
                    {voice.isCustom && (
                      <span className="text-[11px] font-medium text-blue-700 dark:text-blue-400 shrink-0">
                        · سفارشی
                      </span>
                    )}
                    {isSelected && (
                      <Check
                        className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400 shrink-0"
                        aria-hidden="true"
                      />
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 truncate">
                    <span>{voice.genderLabelFa}</span>
                    <span aria-hidden="true">·</span>
                    <span>{voice.timbreFa}</span>
                    <span aria-hidden="true">·</span>
                    <span className="truncate">{voice.bestForFa}</span>
                  </div>
                </button>

                <div className="flex items-center gap-1 shrink-0">
                  {voice.isCustom && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteCustomVoice(voice.id);
                      }}
                      aria-label={`حذف صدای ${voice.nameFa}`}
                      title="حذف صدای اختصاصی"
                      className="inline-flex items-center justify-center w-7 h-7 rounded-md text-zinc-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onPreviewVoice(voice.id);
                    }}
                    disabled={isLoadingPreview}
                    aria-label={
                      isPreviewing
                        ? `توقف نمونه صدای ${voice.nameFa}`
                        : `پخش نمونه صدای ${voice.nameFa}`
                    }
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isPreviewing
                        ? "bg-blue-700 dark:bg-blue-600 text-white"
                        : "text-zinc-700 dark:text-zinc-200 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700"
                    }`}
                  >
                    {isLoadingPreview ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : isPreviewing ? (
                      <Square className="w-3 h-3 fill-current" />
                    ) : (
                      <Play className="w-3 h-3 fill-current" />
                    )}
                    <span>{isPreviewing ? "توقف" : "نمونه"}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Section 2: Narration Tone Selection */}
      <div className="p-5 sm:p-6">
        <div className="mb-3.5">
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            لحن و سبک نریشن
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
            لحن انتخابی روی ریتم، فرازوفرود و حس اجرای گوینده اثر می‌گذارد.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {TONES.map((tone) => {
            const active = selectedToneId === tone.id;
            return (
              <button
                key={tone.id}
                type="button"
                onClick={() => onSelectTone(tone.id)}
                className={`text-right px-3 py-2.5 rounded-lg border transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-blue-700 ${
                  active
                    ? "border-blue-700 dark:border-blue-500 bg-blue-50/70 dark:bg-blue-950/35 text-blue-900 dark:text-blue-100"
                    : "border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200 hover:border-zinc-300 dark:hover:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800/60"
                }`}
              >
                <div className="text-xs font-semibold truncate">
                  {tone.nameFa}
                </div>
                <div
                  className={`text-[11px] mt-0.5 truncate ${
                    active
                      ? "text-blue-700/90 dark:text-blue-300"
                      : "text-zinc-500 dark:text-zinc-400"
                  }`}
                >
                  {tone.shortDescFa}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Section 3: Fine Delivery Controls */}
      <div className="p-5 sm:p-6 space-y-4">
        <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
          تنظیمات دقیق اجرا
        </h2>

        {/* Speaking Pace */}
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
            سرعت گفتار
          </span>
          <div className="flex items-center gap-0.5 p-0.5 bg-zinc-100 dark:bg-zinc-800 rounded-lg">
            {PACE_OPTIONS.map((opt) => {
              const active = pace === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onSelectPace(opt.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? "bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 shadow-xs"
                      : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
                  }`}
                >
                  {opt.labelFa}
                </button>
              );
            })}
          </div>
        </div>

        {/* Expressiveness */}
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
            شدت احساس و تأکید
          </span>
          <div className="flex items-center gap-0.5 p-0.5 bg-zinc-100 dark:bg-zinc-800 rounded-lg">
            {EXPRESSIVENESS_OPTIONS.map((opt) => {
              const active = intensity === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onSelectIntensity(opt.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? "bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 shadow-xs"
                      : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
                  }`}
                >
                  {opt.labelFa}
                </button>
              );
            })}
          </div>
        </div>

        {/* Synthesis Engine (Single speaker & non-custom only) */}
        {mode === "single" && !selectedVoiceObj.isCustom && (
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
              حالت پردازش
            </span>
            <div className="flex items-center gap-0.5 p-0.5 bg-zinc-100 dark:bg-zinc-800 rounded-lg">
              <button
                type="button"
                onClick={() => onSelectEngine("standard")}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  engine === "standard"
                    ? "bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 shadow-xs"
                    : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
                }`}
              >
                سریع و استاندارد
              </button>
              <button
                type="button"
                onClick={() => onSelectEngine("studio")}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  engine === "studio"
                    ? "bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 shadow-xs"
                    : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
                }`}
              >
                استودیویی پراحساس
              </button>
            </div>
          </div>
        )}

        {/* Custom Persian Direction */}
        <div className="pt-1">
          <label
            htmlFor="custom-direction-input"
            className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5"
          >
            هدایت لحن سفارشی (اختیاری)
          </label>
          <input
            id="custom-direction-input"
            type="text"
            maxLength={300}
            value={customDirection}
            onChange={(e) => onChangeCustomDirection(e.target.value)}
            placeholder="مثلاً: با مکث‌های کوتاه و لحن رادیویی شبانه اجرا شود..."
            className="w-full px-3 py-2 text-xs text-zinc-900 dark:text-zinc-100 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-lg placeholder:text-zinc-400 focus:outline-none focus:border-blue-700 dark:focus:border-blue-500 transition-colors"
          />
        </div>
      </div>
    </aside>
  );
};
