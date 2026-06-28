import { describe, expect, test } from "vitest";
import {
  DEFAULT_SHORTCUTS,
  formatShortcut,
  getShortcutAction,
  hydrateShortcuts,
  isOutsideShortcutMenuClick,
  isShortcutCaptureKey,
  isShortcutEditableTarget,
  normalizeShortcutEvent,
  type ShortcutAction,
  type ShortcutMap
} from "../../src/client/shortcuts";

describe("shortcut helpers", () => {
  test("normalizes key events into stable shortcut strings", () => {
    expect(normalizeShortcutEvent({ key: "m", ctrlKey: true })).toBe("Ctrl+M");
    expect(normalizeShortcutEvent({ key: "ArrowDown", ctrlKey: true, altKey: true })).toBe("Ctrl+Alt+ArrowDown");
    expect(normalizeShortcutEvent({ key: "n", metaKey: true, shiftKey: true })).toBe("Meta+Shift+N");
  });

  test("ignores modifier-only keys", () => {
    expect(normalizeShortcutEvent({ key: "Control", ctrlKey: true })).toBeNull();
    expect(normalizeShortcutEvent({ key: "Alt", altKey: true })).toBeNull();
  });

  test("formats empty shortcuts", () => {
    expect(formatShortcut(null)).toBe("Unset");
  });

  test("hydrates stored shortcuts over defaults", () => {
    const hydrated = hydrateShortcuts({ toggleVoice: "Ctrl+Alt+V", nextVoiceLanguage: "Ctrl+Alt+K", terminateSession: "Ctrl+Alt+T" });

    expect(hydrated.toggleVoice).toBe("Ctrl+Alt+V");
    expect(hydrated.nextVoiceLanguage).toBe("Ctrl+Alt+K");
    expect(hydrated.terminateSession).toBe("Ctrl+Alt+T");
    expect(hydrated.refreshSessions).toBe(DEFAULT_SHORTCUTS.refreshSessions);
  });

  test("drops unknown stored shortcut actions", () => {
    const hydrated = hydrateShortcuts({ unknown: "Ctrl+U" } as Partial<Record<ShortcutAction | "unknown", string>>);

    expect((hydrated as ShortcutMap & { unknown?: string }).unknown).toBeUndefined();
  });

  test("finds the action assigned to a shortcut", () => {
    expect(getShortcutAction(DEFAULT_SHORTCUTS, "Ctrl+M")).toBe("toggleVoice");
    expect(getShortcutAction(DEFAULT_SHORTCUTS, "Ctrl+Alt+L")).toBe("nextVoiceLanguage");
    expect(getShortcutAction(DEFAULT_SHORTCUTS, "Ctrl+Q")).toBeNull();
  });

  test("detects editable targets outside the terminal", () => {
    expect(isShortcutEditableTarget({ tagName: "INPUT" })).toBe(true);
    expect(isShortcutEditableTarget({ tagName: "SELECT" })).toBe(true);
    expect(isShortcutEditableTarget({ isContentEditable: true })).toBe(true);
  });

  test("allows shortcuts inside the terminal host", () => {
    expect(
      isShortcutEditableTarget({
        tagName: "TEXTAREA",
        closest: (selector: string) => (selector === ".terminal-host" ? {} : null)
      })
    ).toBe(false);
  });

  test("records regular keyboard combinations", () => {
    expect(isShortcutCaptureKey({ key: "Escape" })).toBe(false);
    expect(isShortcutCaptureKey({ key: "r", ctrlKey: true, altKey: true })).toBe(true);
  });

  test("detects clicks outside the shortcut menu", () => {
    const inside = { nodeType: 1 } as Node;
    const outside = { nodeType: 1 } as Node;
    const menu = { contains: (target: Node | null) => target === inside };

    expect(isOutsideShortcutMenuClick(menu, inside)).toBe(false);
    expect(isOutsideShortcutMenuClick(menu, outside)).toBe(true);
    expect(isOutsideShortcutMenuClick(null, outside)).toBe(false);
  });
});
