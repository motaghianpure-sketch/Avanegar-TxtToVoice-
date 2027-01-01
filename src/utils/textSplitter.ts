import { estimateReadingSeconds } from "./audio.ts";

export interface SplitTextChunk {
  index: number;
  text: string;
  charCount: number;
  wordCount: number;
  estimatedSec: number;
  startChar: number; // 1-based offset in original text
  endChar: number; // 1-based offset in original text
  startLine: number; // 1-based line number
  endLine: number; // 1-based line number
  lastWords: string;
  nextFirstWords: string;
  splitReasonFa: "پایان پاراگراف" | "پایان جمله" | "مرز واژه" | "";
}

export interface DialogueTurnInput {
  speaker: "A" | "B";
  text: string;
}

export interface DialogueSplitChunk {
  index: number;
  turns: DialogueTurnInput[];
  charCount: number;
  wordCount: number;
  estimatedSec: number;
  startTurn: number; // 1-based
  endTurn: number; // 1-based
  lastWords: string;
  nextFirstWords: string;
}

export const SAFE_SPLIT_LIMIT = 3600;
export const HARD_TEXT_LIMIT = 4000;

function countWords(text: string): number {
  return text
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
}

function getEdgeWords(text: string, fromEnd: boolean, count = 6): string {
  const words = text
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return "";
  if (words.length <= count) return words.join(" ");
  return fromEnd ? words.slice(-count).join(" ") : words.slice(0, count).join(" ");
}

function countNewlinesUpTo(text: string, index: number): number {
  let lines = 1;
  for (let i = 0; i < Math.min(index, text.length); i++) {
    if (text[i] === "\n") lines += 1;
  }
  return lines;
}

/**
 * Finds the best natural Persian split position inside `text` starting from `start`
 * with a maximum chunk length of `maxChars`.
 * Preference order:
 *  1) Paragraph break (\n\n) inside the last 45% of the window
 *  2) Single newline (\n) inside the last 40% of the window
 *  3) Persian/standard sentence ending (. ؟ ! ؛ ۔) followed by whitespace/newline
 *  4) Fallback word boundary
 */
function findBestCutIndex(
  text: string,
  start: number,
  maxChars: number
): { cutEnd: number; reason: "پایان پاراگراف" | "پایان جمله" | "مرز واژه" } {
  const windowEnd = Math.min(text.length, start + maxChars);
  const windowText = text.slice(start, windowEnd);
  const minPreferred = Math.floor(maxChars * 0.45);

  // 1. Look for paragraph break (\n\n)
  const paraBreak = windowText.lastIndexOf("\n\n");
  if (paraBreak >= minPreferred) {
    return { cutEnd: start + paraBreak + 2, reason: "پایان پاراگراف" };
  }

  // 2. Look for single line break (\n)
  const lineBreak = windowText.lastIndexOf("\n");
  if (lineBreak >= Math.floor(maxChars * 0.5)) {
    return { cutEnd: start + lineBreak + 1, reason: "پایان پاراگراف" };
  }

  // 3. Look for sentence ending punctuation followed by whitespace or end
  const sentenceRegex = /[.؟!؛۔](?=\s|$)/g;
  let lastSentenceCut = -1;
  let match: RegExpExecArray | null;
  while ((match = sentenceRegex.exec(windowText)) !== null) {
    if (match.index >= minPreferred * 0.7) {
      lastSentenceCut = match.index + 1;
    }
  }
  if (lastSentenceCut > 0) {
    return { cutEnd: start + lastSentenceCut, reason: "پایان جمله" };
  }

  // 4. Fallback to any earlier sentence break before hard cutoff
  sentenceRegex.lastIndex = 0;
  while ((match = sentenceRegex.exec(windowText)) !== null) {
    lastSentenceCut = match.index + 1;
  }
  if (lastSentenceCut > Math.floor(maxChars * 0.25)) {
    return { cutEnd: start + lastSentenceCut, reason: "پایان جمله" };
  }

  // 5. Fallback to word boundary
  const lastSpace = windowText.lastIndexOf(" ");
  if (lastSpace > 0) {
    return { cutEnd: start + lastSpace + 1, reason: "مرز واژه" };
  }

  return { cutEnd: windowEnd, reason: "مرز واژه" };
}

export function analyzeAndSplitPersianText(
  rawText: string,
  maxChunkChars = SAFE_SPLIT_LIMIT
): SplitTextChunk[] {
  const text = rawText.trim();
  if (!text) return [];
  if (text.length <= maxChunkChars) {
    return [
      {
        index: 1,
        text,
        charCount: text.length,
        wordCount: countWords(text),
        estimatedSec: estimateReadingSeconds(text),
        startChar: 1,
        endChar: text.length,
        startLine: 1,
        endLine: countNewlinesUpTo(text, text.length),
        lastWords: getEdgeWords(text, true),
        nextFirstWords: "",
        splitReasonFa: "",
      },
    ];
  }

  const rawChunks: Array<{
    text: string;
    startIdx: number;
    endIdx: number;
    reason: "پایان پاراگراف" | "پایان جمله" | "مرز واژه" | "";
  }> = [];

  let cursor = 0;
  while (cursor < text.length) {
    // Skip leading whitespace
    while (cursor < text.length && /\s/.test(text[cursor])) {
      cursor += 1;
    }
    if (cursor >= text.length) break;

    const remaining = text.length - cursor;
    if (remaining <= maxChunkChars) {
      const piece = text.slice(cursor).trim();
      rawChunks.push({
        text: piece,
        startIdx: cursor,
        endIdx: text.length,
        reason: "",
      });
      break;
    }

    const { cutEnd, reason } = findBestCutIndex(text, cursor, maxChunkChars);
    const piece = text.slice(cursor, cutEnd).trim();
    if (piece) {
      rawChunks.push({
        text: piece,
        startIdx: cursor,
        endIdx: cursor + piece.length,
        reason,
      });
    }
    cursor = Math.max(cutEnd, cursor + 1);
  }

  return rawChunks.map((chunk, i) => {
    const nextChunk = rawChunks[i + 1];
    return {
      index: i + 1,
      text: chunk.text,
      charCount: chunk.text.length,
      wordCount: countWords(chunk.text),
      estimatedSec: estimateReadingSeconds(chunk.text),
      startChar: chunk.startIdx + 1,
      endChar: chunk.endIdx,
      startLine: countNewlinesUpTo(text, chunk.startIdx),
      endLine: countNewlinesUpTo(text, chunk.endIdx),
      lastWords: getEdgeWords(chunk.text, true, 7),
      nextFirstWords: nextChunk ? getEdgeWords(nextChunk.text, false, 7) : "",
      splitReasonFa: nextChunk ? chunk.reason : "",
    };
  });
}

export function analyzeDialogueSplit(
  turns: DialogueTurnInput[],
  maxChunkChars = SAFE_SPLIT_LIMIT
): DialogueSplitChunk[] {
  const valid = turns.filter((t) => t.text.trim().length > 0);
  if (valid.length === 0) return [];

  const chunks: Array<{ turns: DialogueTurnInput[]; startTurn: number; endTurn: number }> = [];
  let current: DialogueTurnInput[] = [];
  let currentLen = 0;
  let startTurn = 1;

  valid.forEach((turn, idx) => {
    const len = turn.text.trim().length;
    if (current.length > 0 && currentLen + len > maxChunkChars) {
      chunks.push({
        turns: current,
        startTurn,
        endTurn: idx,
      });
      current = [{ speaker: turn.speaker, text: turn.text.trim() }];
      currentLen = len;
      startTurn = idx + 1;
    } else {
      current.push({ speaker: turn.speaker, text: turn.text.trim() });
      currentLen += len;
    }
  });

  if (current.length > 0) {
    chunks.push({
      turns: current,
      startTurn,
      endTurn: valid.length,
    });
  }

  return chunks.map((chunk, i) => {
    const combined = chunk.turns.map((t) => t.text).join(" ");
    const nextChunk = chunks[i + 1];
    const nextCombined = nextChunk
      ? nextChunk.turns[0]?.text ?? ""
      : "";
    return {
      index: i + 1,
      turns: chunk.turns,
      charCount: chunk.turns.reduce((sum, t) => sum + t.text.length, 0),
      wordCount: countWords(combined),
      estimatedSec: estimateReadingSeconds(combined),
      startTurn: chunk.startTurn,
      endTurn: chunk.endTurn,
      lastWords: getEdgeWords(chunk.turns[chunk.turns.length - 1]?.text ?? "", true, 7),
      nextFirstWords: nextChunk ? getEdgeWords(nextCombined, false, 7) : "",
    };
  });
}
