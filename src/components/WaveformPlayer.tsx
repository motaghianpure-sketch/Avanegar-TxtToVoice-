import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Download,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  base64ToBlob,
  downloadAudioWav,
  formatTimecode,
  type NarrationRecord,
} from "../utils/audio.ts";

interface WaveformPlayerProps {
  record: NarrationRecord | null;
  isGenerating: boolean;
  onPlaybackStart?: () => void;
  stopSignal: number;
}

const SPEED_OPTIONS = [0.75, 1, 1.15, 1.25, 1.5];

export const WaveformPlayer: React.FC<WaveformPlayerProps> = ({
  record,
  isGenerating,
  onPlaybackStart,
  stopSignal,
}) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [isMuted, setIsMuted] = useState(false);

  const objectUrl = useMemo(() => {
    if (!record) return null;
    const blob = base64ToBlob(record.audioBase64, record.mimeType);
    return URL.createObjectURL(blob);
  }, [record]);

  useEffect(() => {
    return () => {
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [objectUrl]);

  useEffect(() => {
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(record?.durationSec ?? 0);
  }, [record]);

  useEffect(() => {
    if (stopSignal > 0 && audioRef.current && !audioRef.current.paused) {
      audioRef.current.pause();
      setIsPlaying(false);
    }
  }, [stopSignal]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate, objectUrl]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.muted = isMuted;
    }
  }, [isMuted, objectUrl]);

  const togglePlay = async () => {
    const audio = audioRef.current;
    if (!audio || !objectUrl) return;
    if (audio.paused) {
      onPlaybackStart?.();
      try {
        await audio.play();
        setIsPlaying(true);
      } catch {
        setIsPlaying(false);
      }
    } else {
      audio.pause();
      setIsPlaying(false);
    }
  };

  const seekBy = (delta: number) => {
    const audio = audioRef.current;
    if (!audio || !Number.isFinite(audio.duration)) return;
    const next = Math.max(0, Math.min(audio.duration, audio.currentTime + delta));
    audio.currentTime = next;
    setCurrentTime(next);
  };

  const handleSeekRatio = (ratio: number) => {
    const audio = audioRef.current;
    const targetDuration =
      audio && Number.isFinite(audio.duration) && audio.duration > 0
        ? audio.duration
        : duration;
    if (!audio || targetDuration <= 0) return;
    const clamped = Math.max(0, Math.min(1, ratio));
    const nextTime = clamped * targetDuration;
    audio.currentTime = nextTime;
    setCurrentTime(nextTime);
  };

  const cycleSpeed = () => {
    const idx = SPEED_OPTIONS.indexOf(playbackRate);
    const nextSpeed = SPEED_OPTIONS[(idx + 1) % SPEED_OPTIONS.length];
    setPlaybackRate(nextSpeed);
  };

  const handleDownload = () => {
    if (!record) return;
    const filename = `avanegar-${record.voiceId}-${record.toneId}`;
    downloadAudioWav(record.audioBase64, record.mimeType, filename);
  };

  const effectiveDuration = duration || record?.durationSec || 0;
  const progressRatio =
    effectiveDuration > 0 ? Math.min(1, currentTime / effectiveDuration) : 0;

  if (isGenerating) {
    return (
      <section
        aria-label="در حال ساخت فایل صوتی"
        className="border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/50 px-6 py-6"
      >
        <div className="flex items-center justify-between gap-4 mb-5">
          <div>
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              در حال پردازش و تولید نریشن صوتی...
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
              فایل صوتی با کیفیت استودیویی ۲۴ کیلوهرتز آماده خواهد شد.
            </p>
          </div>
          <span
            dir="ltr"
            className="font-mono text-xs text-zinc-400 dark:text-zinc-500 tabular-nums"
          >
            --:-- / --:--
          </span>
        </div>

        <div
          dir="ltr"
          className="h-14 flex items-center gap-[3px] px-1"
          aria-hidden="true"
        >
          {Array.from({ length: 64 }).map((_, i) => {
            const h = 18 + Math.round(((Math.sin(i * 0.4) + 1) / 2) * 32);
            return (
              <div
                key={i}
                className="flex-1 rounded-xs bg-zinc-200 dark:bg-zinc-800 animate-pulse"
                style={{
                  height: `${h}px`,
                  animationDelay: `${(i % 8) * 90}ms`,
                }}
              />
            );
          })}
        </div>
      </section>
    );
  }

  if (!record || !objectUrl) {
    return (
      <section
        aria-label="پخش‌کننده نریشن"
        className="border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-950/40 px-6 py-7"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              خروجی نریشن صوتی
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 leading-6">
              پس از وارد کردن متن فارسی و انتخاب صدا و لحن دلخواه، روی «تولید نریشن صوتی» کلیک کنید تا موج صوتی و امکان دانلود فایل WAV در این بخش فعال شود.
            </p>
          </div>
          <span
            dir="ltr"
            className="font-mono text-xs text-zinc-400 dark:text-zinc-500 tabular-nums shrink-0"
          >
            00:00 / 00:00
          </span>
        </div>
      </section>
    );
  }

  const peaks = record.peaks.length > 0 ? record.peaks : Array(64).fill(0.35);

  return (
    <section
      aria-label="پخش‌کننده نریشن صوتی"
      className="border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-6 py-5"
    >
      <audio
        ref={audioRef}
        src={objectUrl}
        preload="metadata"
        onLoadedMetadata={(e) => {
          const el = e.currentTarget;
          if (Number.isFinite(el.duration) && el.duration > 0) {
            setDuration(el.duration);
          }
        }}
        onTimeUpdate={(e) => {
          setCurrentTime(e.currentTarget.currentTime);
        }}
        onEnded={() => {
          setIsPlaying(false);
          setCurrentTime(0);
        }}
        onPause={() => setIsPlaying(false)}
        onPlay={() => setIsPlaying(true)}
      />

      {/* Metadata header — unboxed inline typography */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
            <span className="font-semibold text-zinc-900 dark:text-zinc-100 text-sm">
              {record.voiceLabelFa}
            </span>
            <span aria-hidden="true">·</span>
            <span>لحن {record.toneLabelFa}</span>
            <span aria-hidden="true">·</span>
            <span>سرعت {record.paceLabelFa}</span>
            <span aria-hidden="true">·</span>
            <span>WAV 24kHz</span>
          </div>
        </div>

        <div
          dir="ltr"
          className="font-mono text-xs font-medium text-zinc-600 dark:text-zinc-400 tabular-nums shrink-0"
        >
          <span className="text-zinc-900 dark:text-zinc-100">
            {formatTimecode(currentTime)}
          </span>
          <span className="text-zinc-400 dark:text-zinc-600 mx-1">/</span>
          <span>{formatTimecode(effectiveDuration)}</span>
        </div>
      </div>

      {/* Interactive Decoded Waveform */}
      <div
        dir="ltr"
        role="slider"
        tabIndex={0}
        aria-label="نوار زمان صوت"
        aria-valuemin={0}
        aria-valuemax={Math.round(effectiveDuration)}
        aria-valuenow={Math.round(currentTime)}
        onClick={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const ratio = (e.clientX - rect.left) / rect.width;
          handleSeekRatio(ratio);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") seekBy(5);
          if (e.key === "ArrowLeft") seekBy(-5);
          if (e.key === " ") {
            e.preventDefault();
            togglePlay();
          }
        }}
        className="group h-14 flex items-center gap-[3px] cursor-pointer select-none py-1 focus-visible:outline-2 focus-visible:outline-blue-700 focus-visible:outline-offset-2 rounded"
      >
        {peaks.map((peak, index) => {
          const barRatio = (index + 0.5) / peaks.length;
          const isPlayed = barRatio <= progressRatio;
          const heightPx = Math.max(6, Math.round(peak * 46));
          return (
            <div
              key={index}
              className={`flex-1 rounded-[1px] transition-colors duration-150 ${
                isPlayed
                  ? "bg-blue-700 dark:bg-blue-500"
                  : "bg-zinc-200 dark:bg-zinc-700 group-hover:bg-zinc-300 dark:group-hover:bg-zinc-600"
              }`}
              style={{ height: `${heightPx}px` }}
            />
          );
        })}
      </div>

      {/* Transport Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4 mt-4 pt-4 border-t border-zinc-100 dark:border-zinc-800">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={togglePlay}
            aria-label={isPlaying ? "توقف پخش" : "پخش نریشن"}
            className="inline-flex items-center justify-center w-10 h-10 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 hover:bg-zinc-800 dark:hover:bg-white active:scale-[0.98] transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-blue-700 focus-visible:outline-offset-2 shrink-0"
          >
            {isPlaying ? (
              <Pause className="w-4 h-4 fill-current" />
            ) : (
              <Play className="w-4 h-4 fill-current translate-x-[1px]" />
            )}
          </button>

          <button
            type="button"
            onClick={() => seekBy(-5)}
            aria-label="۵ ثانیه به عقب"
            title="۵ ثانیه به عقب"
            className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
          >
            <RotateCcw className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => seekBy(5)}
            aria-label="۵ ثانیه به جلو"
            title="۵ ثانیه به جلو"
            className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
          >
            <RotateCw className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setIsMuted((m) => !m)}
            aria-label={isMuted ? "وصل صدا" : "قطع صدا"}
            className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
          >
            {isMuted ? (
              <VolumeX className="w-4 h-4" />
            ) : (
              <Volume2 className="w-4 h-4" />
            )}
          </button>

          <button
            type="button"
            onClick={cycleSpeed}
            aria-label="تغییر سرعت پخش"
            dir="ltr"
            className="px-2.5 h-9 rounded-lg text-xs font-mono font-medium text-zinc-700 dark:text-zinc-200 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors tabular-nums whitespace-nowrap shrink-0 cursor-pointer"
          >
            {playbackRate}x
          </button>
        </div>

        <button
          type="button"
          onClick={handleDownload}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-zinc-900 dark:text-zinc-100 bg-white dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 rounded-lg hover:bg-zinc-50 dark:hover:bg-zinc-700 hover:border-zinc-400 dark:hover:border-zinc-600 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-blue-700 focus-visible:outline-offset-2"
        >
          <Download className="w-4 h-4" />
          <span>دانلود فایل WAV</span>
        </button>
      </div>
    </section>
  );
};
