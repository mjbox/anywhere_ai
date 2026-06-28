export const SHORTCUT_ACTIONS = [
  { id: "toggleVoice", label: "Voice input" },
  { id: "nextVoiceLanguage", label: "Next voice language" },
  { id: "newSession", label: "New session" },
  { id: "refreshSessions", label: "Refresh sessions" },
  { id: "previousSession", label: "Previous session" },
  { id: "nextSession", label: "Next session" },
  { id: "renameSession", label: "Rename session" },
  { id: "terminateSession", label: "Terminate session" }
] as const;

export type ShortcutAction = (typeof SHORTCUT_ACTIONS)[number]["id"];
export type ShortcutMap = Record<ShortcutAction, string | null>;

export const DEFAULT_SHORTCUTS: ShortcutMap = {
  toggleVoice: "Ctrl+M",
  nextVoiceLanguage: "Ctrl+Alt+L",
  newSession: "Ctrl+Alt+N",
  refreshSessions: "Ctrl+Alt+R",
  previousSession: "Ctrl+Alt+ArrowUp",
  nextSession: "Ctrl+Alt+ArrowDown",
  renameSession: "Ctrl+Alt+E",
  terminateSession: null
};

interface ShortcutTargetLike {
  tagName?: unknown;
  isContentEditable?: unknown;
  closest?: unknown;
  getAttribute?: unknown;
}

export interface ShortcutEventLike {
  key?: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
  target?: unknown;
}

const MODIFIER_KEYS = new Set(["Alt", "Control", "Meta", "Shift"]);

export function hydrateShortcuts(stored: Partial<Record<ShortcutAction, string | null>> | null | undefined): ShortcutMap {
  const shortcuts: ShortcutMap = { ...DEFAULT_SHORTCUTS };
  if (!stored) return shortcuts;

  for (const action of SHORTCUT_ACTIONS) {
    const value = stored[action.id];
    if (value === null || typeof value === "string") {
      shortcuts[action.id] = value || null;
    }
  }

  return shortcuts;
}

export function normalizeShortcutEvent(event: ShortcutEventLike): string | null {
  const key = normalizeKey(event.key);
  if (!key || MODIFIER_KEYS.has(key)) return null;

  const parts: string[] = [];
  if (event.ctrlKey) parts.push("Ctrl");
  if (event.metaKey) parts.push("Meta");
  if (event.altKey) parts.push("Alt");
  if (event.shiftKey) parts.push("Shift");
  parts.push(key);
  return parts.join("+");
}

export function getShortcutAction(shortcuts: ShortcutMap, shortcut: string | null): ShortcutAction | null {
  if (!shortcut) return null;

  for (const action of SHORTCUT_ACTIONS) {
    if (shortcuts[action.id] === shortcut) return action.id;
  }

  return null;
}

export function formatShortcut(shortcut: string | null): string {
  return shortcut ?? "Unset";
}

export function isShortcutEditableTarget(target: unknown): boolean {
  if (!target || typeof target !== "object") return false;

  const element = target as ShortcutTargetLike;
  if (isInsideTerminal(element)) return false;

  const tagName = typeof element.tagName === "string" ? element.tagName.toLowerCase() : "";
  const role = typeof element.getAttribute === "function" ? element.getAttribute("role") : null;
  return element.isContentEditable === true || tagName === "input" || tagName === "textarea" || tagName === "select" || role === "textbox";
}

export function isShortcutCaptureKey(event: ShortcutEventLike): boolean {
  return normalizeShortcutEvent(event) !== null && event.key !== "Escape";
}

export function isOutsideShortcutMenuClick(menu: Pick<HTMLElement, "contains"> | null, target: EventTarget | null): boolean {
  if (!menu || !isNodeTarget(target)) return false;
  return !menu.contains(target);
}

function normalizeKey(key: string | undefined): string | null {
  if (!key) return null;
  if (key.length === 1) return key.toUpperCase();
  if (key === " ") return "Space";
  return key;
}

function isInsideTerminal(element: ShortcutTargetLike): boolean {
  if (typeof element.closest !== "function") return false;
  return Boolean(element.closest(".terminal-host"));
}

function isNodeTarget(target: EventTarget | null): target is Node {
  return Boolean(target && typeof (target as Node).nodeType === "number");
}
