import type { TerminalInputEnvironment } from "./terminal-layout";

export function shouldUseMobileDrawerLayout(source: TerminalInputEnvironment): boolean {
  return (
    source.matchMedia("(max-width: 760px)").matches ||
    source.matchMedia("(max-height: 620px)").matches ||
    source.matchMedia("(pointer: coarse)").matches ||
    (source.navigator?.maxTouchPoints ?? 0) > 0
  );
}

export function shouldCloseDrawerAfterSessionSelect(isDrawerLayout: boolean): boolean {
  return isDrawerLayout;
}
