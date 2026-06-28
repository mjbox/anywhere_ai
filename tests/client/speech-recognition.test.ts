import { describe, expect, test } from "vitest";
import {
  createSpeechTranscript,
  DEFAULT_SPEECH_LANGUAGE,
  getSpeechRecognitionConstructor,
  getSpeechRecognitionErrorMessage,
  getSpeechRecognitionLanguage,
  isVoiceInputShortcut
} from "../../src/client/speech-recognition";

class StandardRecognition {}
class WebkitRecognition {}

describe("speech recognition helpers", () => {
  test("prefers the standard SpeechRecognition constructor", () => {
    expect(
      getSpeechRecognitionConstructor({
        SpeechRecognition: StandardRecognition,
        webkitSpeechRecognition: WebkitRecognition
      })
    ).toBe(StandardRecognition);
  });

  test("falls back to the webkit SpeechRecognition constructor", () => {
    expect(getSpeechRecognitionConstructor({ webkitSpeechRecognition: WebkitRecognition })).toBe(WebkitRecognition);
  });

  test("uses English when the browser does not provide a language", () => {
    expect(getSpeechRecognitionLanguage(undefined)).toBe("en-US");
  });

  test("uses a selected speech language", () => {
    expect(getSpeechRecognitionLanguage("en-US")).toBe("en-US");
  });

  test("falls back to the default speech language for invalid selections", () => {
    expect(getSpeechRecognitionLanguage("invalid-language")).toBe(DEFAULT_SPEECH_LANGUAGE);
  });

  test("explains not-allowed errors on insecure origins", () => {
    expect(getSpeechRecognitionErrorMessage("not-allowed", false)).toContain("HTTPS");
  });

  test("uses the latest interim transcript when no final result arrives", () => {
    const transcript = createSpeechTranscript();

    transcript.add({ finalText: "", interimText: "npm test" });

    expect(transcript.getInputText()).toBe("npm test");
  });

  test("detects ctrl-m as the voice input shortcut", () => {
    expect(isVoiceInputShortcut({ key: "m", ctrlKey: true })).toBe(true);
    expect(isVoiceInputShortcut({ key: "M", ctrlKey: true })).toBe(true);
  });

  test("does not trigger the voice shortcut in editable form fields", () => {
    expect(isVoiceInputShortcut({ key: "m", ctrlKey: true, target: { tagName: "INPUT" } })).toBe(false);
    expect(isVoiceInputShortcut({ key: "m", ctrlKey: true, target: { tagName: "SELECT" } })).toBe(false);
  });

  test("allows the voice shortcut from the terminal input area", () => {
    expect(
      isVoiceInputShortcut({
        key: "m",
        ctrlKey: true,
        target: {
          tagName: "TEXTAREA",
          closest: (selector: string) => (selector === ".terminal-host" ? {} : null)
        }
      })
    ).toBe(true);
  });
});
