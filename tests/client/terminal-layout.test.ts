import { describe, expect, test } from "vitest";
import {
  createMobileInputSubmission,
  createTerminalInputFrames,
  createTerminalInputPayload,
  getTerminalHelperInputPolicy,
  getTerminalFontOptions,
  hasTerminalSizeChanged,
  readLiveMobileInputValue,
  MOBILE_INPUT_FRAME_DELAY_MS,
  shouldUseMobileTerminalInput
} from "../../src/client/terminal-layout";

describe("terminal layout helpers", () => {
  test("deduplicates terminal resize messages when cols and rows do not change", () => {
    expect(hasTerminalSizeChanged(null, { cols: 80, rows: 24 })).toBe(true);
    expect(hasTerminalSizeChanged({ cols: 80, rows: 24 }, { cols: 80, rows: 24 })).toBe(false);
    expect(hasTerminalSizeChanged({ cols: 80, rows: 24 }, { cols: 81, rows: 24 })).toBe(true);
    expect(hasTerminalSizeChanged({ cols: 80, rows: 24 }, { cols: 80, rows: 25 })).toBe(true);
  });

  test("uses more forgiving terminal metrics on compact screens", () => {
    expect(getTerminalFontOptions(false)).toEqual({ fontSize: 13, lineHeight: 1.15 });
    expect(getTerminalFontOptions(true)).toEqual({ fontSize: 12, lineHeight: 1.3 });
  });

  test("creates one terminal payload for composed mobile text with punctuation", () => {
    expect(createTerminalInputPayload("\uC548\uB155?", true)).toBe("\uC548\uB155?\r");
    expect(createTerminalInputPayload("\uC548\uB155?", false)).toBe("\uC548\uB155?");
  });

  test("splits mobile submit into key-like frames with enter separated", () => {
    expect(createTerminalInputFrames("\uC548\uB155?", true)).toEqual(["\uC548", "\uB155", "?", "\r"]);
    expect(createTerminalInputFrames("pwd", false)).toEqual(["p", "w", "d"]);
  });

  test("uses a visible delay between mobile input frames for raw terminal apps", () => {
    expect(MOBILE_INPUT_FRAME_DELAY_MS).toBeGreaterThanOrEqual(20);
  });

  test("does not send empty mobile input", () => {
    expect(createTerminalInputPayload("", true)).toBeNull();
  });

  test("keeps mobile input when the terminal socket is not ready", () => {
    expect(createMobileInputSubmission("pwd", true, false)).toEqual({
      payload: "pwd\r",
      frames: ["p", "w", "d", "\r"],
      shouldSend: false,
      shouldClear: false,
      status: "Terminal is reconnecting"
    });
  });

  test("clears mobile input only after a sendable payload is ready", () => {
    expect(createMobileInputSubmission("pwd", true, true)).toEqual({
      payload: "pwd\r",
      frames: ["p", "w", "d", "\r"],
      shouldSend: true,
      shouldClear: true,
      status: null
    });
  });

  test("reads the live textarea value before falling back to React state", () => {
    expect(readLiveMobileInputValue({ value: "latest text" }, "stale text")).toBe("latest text");
    expect(readLiveMobileInputValue(null, "state text")).toBe("state text");
  });

  test("locks the xterm helper textarea in mobile input mode", () => {
    expect(getTerminalHelperInputPolicy(true)).toEqual({
      readOnly: true,
      inputMode: "none",
      tabIndex: -1,
      ariaHidden: "true"
    });
    expect(getTerminalHelperInputPolicy(false)).toEqual({
      readOnly: false,
      inputMode: "text",
      tabIndex: 0,
      ariaHidden: null
    });
  });

  test("uses the mobile input path for touch tablets even with a wide viewport", () => {
    expect(
      shouldUseMobileTerminalInput({
        matchMedia: (query) => ({ matches: query === "(pointer: coarse)" }),
        navigator: { maxTouchPoints: 5 }
      })
    ).toBe(true);
  });

  test("keeps direct terminal input for non-touch desktop browsers", () => {
    expect(
      shouldUseMobileTerminalInput({
        matchMedia: () => ({ matches: false }),
        navigator: { maxTouchPoints: 0 }
      })
    ).toBe(false);
  });
});
