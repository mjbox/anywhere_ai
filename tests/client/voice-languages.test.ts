import { describe, expect, test } from "vitest";
import {
  DEFAULT_VOICE_LANGUAGES,
  addVoiceLanguage,
  getNextVoiceLanguage,
  getVoiceLanguageLabel,
  hydrateVoiceLanguages,
  moveVoiceLanguage,
  reconcileSpeechLanguage,
  removeVoiceLanguage
} from "../../src/client/voice-languages";

describe("voice language registry helpers", () => {
  test("hydrates valid stored voice languages", () => {
    expect(hydrateVoiceLanguages(["en-US", "ko-KR"])).toEqual(["en-US", "ko-KR"]);
  });

  test("filters invalid and duplicate stored voice languages", () => {
    expect(hydrateVoiceLanguages(["en-US", "invalid", "en-US", "ja-JP"])).toEqual(["en-US", "ja-JP"]);
  });

  test("falls back to default voice languages when storage has no valid languages", () => {
    expect(hydrateVoiceLanguages(["invalid"])).toEqual(DEFAULT_VOICE_LANGUAGES);
    expect(DEFAULT_VOICE_LANGUAGES).toEqual(["en-US"]);
  });

  test("adds a valid language once", () => {
    expect(addVoiceLanguage(["ko-KR"], "en-US")).toEqual(["ko-KR", "en-US"]);
    expect(addVoiceLanguage(["ko-KR"], "ko-KR")).toEqual(["ko-KR"]);
  });

  test("removes a language without leaving an empty registry", () => {
    expect(removeVoiceLanguage(["ko-KR", "en-US"], "ko-KR")).toEqual(["en-US"]);
    expect(removeVoiceLanguage(["ko-KR"], "ko-KR")).toEqual(DEFAULT_VOICE_LANGUAGES);
  });

  test("moves voice languages within bounds", () => {
    expect(moveVoiceLanguage(["ko-KR", "en-US", "ja-JP"], "ja-JP", -1)).toEqual(["ko-KR", "ja-JP", "en-US"]);
    expect(moveVoiceLanguage(["ko-KR", "en-US"], "ko-KR", -1)).toEqual(["ko-KR", "en-US"]);
  });

  test("selects the next voice language in round-robin order", () => {
    expect(getNextVoiceLanguage(["ko-KR", "en-US", "ja-JP"], "ko-KR")).toBe("en-US");
    expect(getNextVoiceLanguage(["ko-KR", "en-US", "ja-JP"], "ja-JP")).toBe("ko-KR");
    expect(getNextVoiceLanguage(["ko-KR", "en-US"], "fr-FR")).toBe("ko-KR");
  });

  test("reconciles the selected speech language with the registry", () => {
    expect(reconcileSpeechLanguage("en-US", ["ko-KR", "en-US"])).toBe("en-US");
    expect(reconcileSpeechLanguage("ja-JP", ["ko-KR", "en-US"])).toBe("ko-KR");
  });

  test("returns labels for registered languages", () => {
    expect(getVoiceLanguageLabel("ko-KR")).toBe("Korean");
  });
});
