import { DEFAULT_SHORTCUTS, isShortcutEditableTarget, normalizeShortcutEvent, type ShortcutEventLike } from "./shortcuts";

type AnyRecognitionConstructor = new () => unknown;

export const DEFAULT_SPEECH_LANGUAGE = "en-US";

export const SPEECH_LANGUAGE_OPTIONS = [
  { value: "en-US", label: "English" },
  { value: "ko-KR", label: "Korean" },
  { value: "ja-JP", label: "Japanese" },
  { value: "zh-CN", label: "Chinese (Simplified)" },
  { value: "es-ES", label: "Spanish" },
  { value: "fr-FR", label: "French" }
] as const;

export type SpeechLanguage = (typeof SPEECH_LANGUAGE_OPTIONS)[number]["value"];

export interface SpeechRecognitionAlternativeLike {
  transcript?: string;
}

export interface SpeechRecognitionResultLike {
  readonly isFinal: boolean;
  readonly length: number;
  [index: number]: SpeechRecognitionAlternativeLike | undefined;
}

export interface SpeechRecognitionResultListLike {
  readonly length: number;
  [index: number]: SpeechRecognitionResultLike | undefined;
}

export interface SpeechRecognitionResultEventLike {
  readonly resultIndex: number;
  readonly results: SpeechRecognitionResultListLike;
}

export interface SpeechRecognitionErrorEventLike {
  readonly error?: string;
}

export interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionResultEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

export type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

export interface SpeechRecognitionSource {
  SpeechRecognition?: AnyRecognitionConstructor;
  webkitSpeechRecognition?: AnyRecognitionConstructor;
}

export function getSpeechRecognitionConstructor(source: SpeechRecognitionSource): SpeechRecognitionConstructor | null {
  return (source.SpeechRecognition ?? source.webkitSpeechRecognition ?? null) as SpeechRecognitionConstructor | null;
}

export function getSpeechRecognitionLanguage(language: string | null | undefined): SpeechLanguage {
  return isSpeechLanguage(language) ? language : DEFAULT_SPEECH_LANGUAGE;
}

export function isSpeechLanguage(language: string | null | undefined): language is SpeechLanguage {
  return SPEECH_LANGUAGE_OPTIONS.some((option) => option.value === language);
}

export function isVoiceInputShortcut(event: ShortcutEventLike): boolean {
  return normalizeShortcutEvent(event) === DEFAULT_SHORTCUTS.toggleVoice && !isShortcutEditableTarget(event.target);
}

export function getSpeechRecognitionErrorMessage(error: string | undefined, isSecureContext: boolean): string {
  if (!isSecureContext) {
    return "Voice input needs HTTPS or localhost. Open the Tailscale HTTPS URL and try again.";
  }

  if (error === "not-allowed") {
    return "Microphone access was blocked. Allow microphone permission in the browser and try again.";
  }

  return `Voice input failed: ${error ?? "unknown error"}`;
}

export interface SpeechTranscript {
  add: (result: { finalText: string; interimText: string }) => string;
  getInputText: () => string;
}

export function createSpeechTranscript(): SpeechTranscript {
  let finalTranscript = "";
  let latestTranscript = "";

  return {
    add: (result) => {
      finalTranscript += result.finalText;
      latestTranscript = `${finalTranscript}${result.interimText}`.trim();
      return latestTranscript;
    },
    getInputText: () => finalTranscript.trim() || latestTranscript
  };
}

export function readSpeechResult(event: SpeechRecognitionResultEventLike): { finalText: string; interimText: string } {
  let finalText = "";
  let interimText = "";

  for (let index = event.resultIndex; index < event.results.length; index += 1) {
    const result = event.results[index];
    const transcript = result?.[0]?.transcript ?? "";
    if (result?.isFinal) {
      finalText += transcript;
    } else {
      interimText += transcript;
    }
  }

  return { finalText, interimText };
}
