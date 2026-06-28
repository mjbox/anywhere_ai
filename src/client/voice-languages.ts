import {
  DEFAULT_SPEECH_LANGUAGE,
  SPEECH_LANGUAGE_OPTIONS,
  isSpeechLanguage,
  type SpeechLanguage
} from "./speech-recognition";

export const DEFAULT_VOICE_LANGUAGES: SpeechLanguage[] = [DEFAULT_SPEECH_LANGUAGE];

export function hydrateVoiceLanguages(stored: unknown): SpeechLanguage[] {
  if (!Array.isArray(stored)) return [...DEFAULT_VOICE_LANGUAGES];

  const languages: SpeechLanguage[] = [];
  for (const language of stored) {
    if (isSpeechLanguage(language) && !languages.includes(language)) {
      languages.push(language);
    }
  }

  return languages.length > 0 ? languages : [...DEFAULT_VOICE_LANGUAGES];
}

export function addVoiceLanguage(languages: SpeechLanguage[], language: string | null | undefined): SpeechLanguage[] {
  const hydrated = hydrateVoiceLanguages(languages);
  if (!isSpeechLanguage(language) || hydrated.includes(language)) return hydrated;
  return [...hydrated, language];
}

export function removeVoiceLanguage(languages: SpeechLanguage[], language: SpeechLanguage): SpeechLanguage[] {
  const next = hydrateVoiceLanguages(languages).filter((item) => item !== language);
  return next.length > 0 ? next : [...DEFAULT_VOICE_LANGUAGES];
}

export function moveVoiceLanguage(languages: SpeechLanguage[], language: SpeechLanguage, direction: 1 | -1): SpeechLanguage[] {
  const next = hydrateVoiceLanguages(languages);
  const index = next.indexOf(language);
  const targetIndex = index + direction;
  if (index < 0 || targetIndex < 0 || targetIndex >= next.length) return next;

  const [removed] = next.splice(index, 1);
  next.splice(targetIndex, 0, removed);
  return next;
}

export function getNextVoiceLanguage(languages: SpeechLanguage[], current: string | null | undefined): SpeechLanguage {
  const hydrated = hydrateVoiceLanguages(languages);
  const index = isSpeechLanguage(current) ? hydrated.indexOf(current) : -1;
  if (index < 0) return hydrated[0];
  return hydrated[(index + 1) % hydrated.length];
}

export function reconcileSpeechLanguage(language: string | null | undefined, languages: SpeechLanguage[]): SpeechLanguage {
  const hydrated = hydrateVoiceLanguages(languages);
  return isSpeechLanguage(language) && hydrated.includes(language) ? language : hydrated[0];
}

export function getVoiceLanguageLabel(language: SpeechLanguage): string {
  return SPEECH_LANGUAGE_OPTIONS.find((option) => option.value === language)?.label ?? language;
}
