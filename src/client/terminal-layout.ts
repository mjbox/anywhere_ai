export interface TerminalGridSize {
  cols: number;
  rows: number;
}

export const MOBILE_INPUT_FRAME_DELAY_MS = 24;

export interface TerminalFontOptions {
  fontSize: number;
  lineHeight: number;
}

export interface TerminalInputEnvironment {
  matchMedia: (query: string) => { matches: boolean };
  navigator?: Pick<Navigator, "maxTouchPoints">;
}

export interface MobileInputSubmission {
  payload: string | null;
  frames: string[];
  shouldSend: boolean;
  shouldClear: boolean;
  status: string | null;
}

export interface TerminalHelperInputPolicy {
  readOnly: boolean;
  inputMode: "none" | "text";
  tabIndex: number;
  ariaHidden: "true" | null;
}

export function hasTerminalSizeChanged(previous: TerminalGridSize | null, next: TerminalGridSize): boolean {
  return !previous || previous.cols !== next.cols || previous.rows !== next.rows;
}

export function getTerminalFontOptions(isCompact: boolean): TerminalFontOptions {
  return isCompact ? { fontSize: 12, lineHeight: 1.3 } : { fontSize: 13, lineHeight: 1.15 };
}

export function isCompactTerminalViewport(source: Pick<Window, "matchMedia">): boolean {
  return source.matchMedia("(max-width: 760px)").matches;
}

export function shouldUseMobileTerminalInput(source: TerminalInputEnvironment): boolean {
  return source.matchMedia("(max-width: 760px)").matches || source.matchMedia("(pointer: coarse)").matches || (source.navigator?.maxTouchPoints ?? 0) > 0;
}

export function createTerminalInputPayload(input: string, submitWithEnter: boolean): string | null {
  if (input.length === 0) return null;
  const normalized = input.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  return submitWithEnter ? `${normalized}\r` : normalized;
}

export function createTerminalInputFrames(input: string, submitWithEnter: boolean): string[] {
  const normalized = input.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  if (normalized.length === 0) return [];
  const frames = Array.from(normalized);
  if (submitWithEnter) frames.push("\r");
  return frames;
}

export function createMobileInputSubmission(input: string, submitWithEnter: boolean, isSocketOpen: boolean): MobileInputSubmission {
  const payload = createTerminalInputPayload(input, submitWithEnter);
  const frames = createTerminalInputFrames(input, submitWithEnter);
  if (!payload) {
    return { payload: null, frames, shouldSend: false, shouldClear: false, status: null };
  }
  if (!isSocketOpen) {
    return { payload, frames, shouldSend: false, shouldClear: false, status: "Terminal is reconnecting" };
  }
  return { payload, frames, shouldSend: true, shouldClear: true, status: null };
}

export function readLiveMobileInputValue(textarea: Pick<HTMLTextAreaElement, "value"> | null, fallback: string): string {
  return textarea?.value ?? fallback;
}

export function getTerminalHelperInputPolicy(useMobileInput: boolean): TerminalHelperInputPolicy {
  return useMobileInput
    ? { readOnly: true, inputMode: "none", tabIndex: -1, ariaHidden: "true" }
    : { readOnly: false, inputMode: "text", tabIndex: 0, ariaHidden: null };
}
