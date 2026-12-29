import React, { useState } from "react";
import { Check, Loader2, Play, Square } from "lucide-react";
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
} from "../data/catalog.ts";

interface VoiceToneInspectorProps {
  mode: NarrationMode;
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

  const filteredVoices = VOICES.filter(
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

  return (
    <aside
      aria-label="تنظیمات صدا و لحن نریشن"
      className="flex flex-col divide-y divide-zinc-200"
    >
      {/* Section 1: Voice Selection */}
      <div className="p-5 sm:p-6">
        <div className="flex items-center justify-between gap-3 mb-4">
          <h2 className="text-sm font-semibold text-zinc-900">
            انتخاب صدای گوینده
          </h2>

          {/* Functional gender filter segmented control */}
          <div
            role="tablist"
            aria-label="فیلتر جنسیت صدا"
            className="flex items-center gap-0.5 p-0.5 bg-zinc-100 rounded-lg"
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

        {/* Dialogue speaker slot selector when in dual-speaker mode */}
        {mode === "dialogue" && (
          <div className="flex items-center gap-1 p-1 bg-zinc-100 rounded-lg mb-4">
            <button
              type="button"
              onClick={() => setActiveSpeakerSlot("A")}
              className={`flex-1 py-1.5 px-3 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                activeSpeakerSlot === "A"
                  ? "bg-white text-zinc-900 shadow-xs"
                  : "text-zinc-600 hover:text-zinc-900"
              }`}
            >
              گوینده اول:{" "}
              {VOICES.find((v) => v.id === selectedVoiceId)?.nameFa}
            </button>
            <button
              type="button"
              onClick={() => setActiveSpeakerSlot("B")}
              className={`flex-1 py-1.5 px-3 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                activeSpeakerSlot === "B"
                  ? "bg-white text-zinc-900 shadow-xs"
                  : "text-zinc-600 hover:text-zinc-900"
              }`}
            >
              گوینده دوم:{" "}
              {VOICES.find((v) => v.id === selectedVoiceBId)?.nameFa}
            </button>
          </div>
        )}

        {/* Voice List — clean single-elevation rows with hairline dividers */}
        <div className="divide-y divide-zinc-100 border border-zinc-200 rounded-lg overflow-hidden bg-white max-h-[300px] overflow-y-auto">
          {filteredVoices.map((voice) => {
            const isSelected = currentSlotVoiceId === voice.id;
            const isPreviewing = previewingVoiceId === voice.id;
            const isLoadingPreview = loadingPreviewVoiceId === voice.id;

            return (
              <div
                key={voice.id}
                className={`flex items-center justify-between gap-3 px-3.5 py-2.5 transition-colors ${
                  isSelected ? "bg-blue-50/70" : "hover:bg-zinc-50"
                }`}
              >
                <button
                  type="button"
                  onClick={() => handleVoiceChoose(voice.id)}
                  className="flex-1 min-w-0 text-right cursor-pointer focus-visible:outline-2 focus-visible:outline-blue-700 rounded"
                >
                  <div className="flex items-center gap-2">
                    <span
                      className={`text-sm font-semibold ${
                        isSelected ? "text-blue-800" : "text-zinc-900"
                      }`}
                    >
                      {voice.nameFa}
                    </span>
                    {isSelected && (
                      <Check
                        className="w-3.5 h-3.5 text-blue-700 shrink-0"
                        aria-hidden="true"
                      />
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 text-xs text-zinc-500 mt-0.5 truncate">
                    <span>{voice.genderLabelFa}</span>
                    <span aria-hidden="true">·</span>
                    <span>{voice.timbreFa}</span>
                    <span aria-hidden="true">·</span>
                    <span className="truncate">{voice.bestForFa}</span>
                  </div>
                </button>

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
                      ? "bg-blue-700 text-white"
                      : "text-zinc-700 bg-zinc-100 hover:bg-zinc-200"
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
            );
          })}
        </div>
      </div>

      {/* Section 2: Narration Tone Selection */}
      <div className="p-5 sm:p-6">
        <div className="mb-3.5">
          <h2 className="text-sm font-semibold text-zinc-900">
            لحن و سبک نریشن
          </h2>
          <p className="text-xs text-zinc-500 mt-1">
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
                    ? "border-blue-700 bg-blue-50/70 text-blue-900"
                    : "border-zinc-200 bg-white text-zinc-800 hover:border-zinc-300 hover:bg-zinc-50"
                }`}
              >
                <div className="text-xs font-semibold truncate">
                  {tone.nameFa}
                </div>
                <div
                  className={`text-[11px] mt-0.5 truncate ${
                    active ? "text-blue-700/90" : "text-zinc-500"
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
        <h2 className="text-sm font-semibold text-zinc-900">
          تنظیمات دقیق اجرا
        </h2>

        {/* Speaking Pace */}
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs font-medium text-zinc-700 whitespace-nowrap">
            سرعت گفتار
          </span>
          <div className="flex items-center gap-0.5 p-0.5 bg-zinc-100 rounded-lg">
            {PACE_OPTIONS.map((opt) => {
              const active = pace === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onSelectPace(opt.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? "bg-white text-zinc-900 shadow-xs"
                      : "text-zinc-600 hover:text-zinc-900"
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
          <span className="text-xs font-medium text-zinc-700 whitespace-nowrap">
            شدت احساس و تأکید
          </span>
          <div className="flex items-center gap-0.5 p-0.5 bg-zinc-100 rounded-lg">
            {EXPRESSIVENESS_OPTIONS.map((opt) => {
              const active = intensity === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onSelectIntensity(opt.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? "bg-white text-zinc-900 shadow-xs"
                      : "text-zinc-600 hover:text-zinc-900"
                  }`}
                >
                  {opt.labelFa}
                </button>
              );
            })}
          </div>
        </div>

        {/* Synthesis Engine (Single speaker only — Dialogue always uses studio engine) */}
        {mode === "single" && (
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-medium text-zinc-700 whitespace-nowrap">
              حالت پردازش
            </span>
            <div className="flex items-center gap-0.5 p-0.5 bg-zinc-100 rounded-lg">
              <button
                type="button"
                onClick={() => onSelectEngine("standard")}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  engine === "standard"
                    ? "bg-white text-zinc-900 shadow-xs"
                    : "text-zinc-600 hover:text-zinc-900"
                }`}
              >
                سریع و استاندارد
              </button>
              <button
                type="button"
                onClick={() => onSelectEngine("studio")}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  engine === "studio"
                    ? "bg-white text-zinc-900 shadow-xs"
                    : "text-zinc-600 hover:text-zinc-900"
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
            className="block text-xs font-medium text-zinc-700 mb-1.5"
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
            className="w-full px-3 py-2 text-xs text-zinc-900 bg-white border border-zinc-200 rounded-lg placeholder:text-zinc-400 focus:outline-none focus:border-blue-700 transition-colors"
          />
        </div>
      </div>
    </aside>
  );
};
