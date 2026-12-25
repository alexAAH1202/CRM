/**
 * Voice typing (D104) with the browser's own speech recognition (Web Speech API): free, no keys,
 * nothing of ours stores audio. Chrome, Edge and Safari support it; where it's missing the mic
 * simply doesn't appear. Chrome sends the audio to Google's speech service to turn it into text.
 */

interface RecognitionResult {
  readonly isFinal: boolean;
  readonly 0: { readonly transcript: string };
}
interface RecognitionEvent {
  readonly resultIndex: number;
  readonly results: ArrayLike<RecognitionResult>;
}
export interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: RecognitionEvent) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
}
type RecognitionCtor = new () => Recognition;

export function recognitionCtor(): RecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: RecognitionCtor;
    webkitSpeechRecognition?: RecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export const dictationSupported = () => recognitionCtor() !== null;

/** Text boxes voice typing can fill (not passwords, numbers, dates, checkboxes…). */
export function isDictatable(el: Element | null): el is HTMLInputElement | HTMLTextAreaElement {
  if (el instanceof HTMLTextAreaElement) return !el.readOnly && !el.disabled;
  if (!(el instanceof HTMLInputElement)) return false;
  if (el.readOnly || el.disabled) return false;
  return ['text', 'search', ''].includes(el.type);
}

/**
 * Puts spoken words in at the caret, with a space before them when needed, the way typing would:
 * React (and every onChange handler) sees an ordinary input event.
 */
export function insertSpoken(el: HTMLInputElement | HTMLTextAreaElement, spoken: string) {
  const words = spoken.trim();
  if (!words) return;
  const value = el.value;
  const start = el.selectionStart ?? value.length;
  const end = el.selectionEnd ?? value.length;
  const before = value.slice(0, start);
  const after = value.slice(end);
  const lead = before && !/\s$/.test(before) ? ' ' : '';
  const trail = after && !/^\s/.test(after) ? ' ' : '';
  // Capitalise the first word of a box, or after a full stop.
  const capital = !before.trim() || /[.!?]\s*$/.test(before);
  const text = capital ? words.charAt(0).toUpperCase() + words.slice(1) : words;
  let next = `${before}${lead}${text}${trail}${after}`;
  if (el.maxLength > 0) next = next.slice(0, el.maxLength);
  const proto =
    el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value')?.set?.call(el, next);
  el.dispatchEvent(new Event('input', { bubbles: true }));
  const caret = Math.min(next.length, (before + lead + text).length);
  el.setSelectionRange(caret, caret);
}
