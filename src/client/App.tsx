import { FormEvent, type KeyboardEvent as ReactKeyboardEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Menu, Terminal } from "lucide-react";
import { ApiError, apiFetch, createWebSocketUrl, type SessionSnapshot } from "./api";
import { LoginScreen } from "./LoginScreen";
import { shouldCloseDrawerAfterSessionSelect, shouldUseMobileDrawerLayout } from "./mobile-layout";
import { SessionSidebar } from "./SessionSidebar";
import {
  DEFAULT_SHORTCUTS,
  SHORTCUT_ACTIONS,
  formatShortcut,
  getShortcutAction,
  hydrateShortcuts,
  isOutsideShortcutMenuClick,
  isShortcutCaptureKey,
  isShortcutEditableTarget,
  normalizeShortcutEvent,
  type ShortcutAction,
  type ShortcutMap
} from "./shortcuts";
import { TerminalPane, type TerminalPaneHandle } from "./TerminalPane";
import {
  DEFAULT_SPEECH_LANGUAGE,
  SPEECH_LANGUAGE_OPTIONS,
  createSpeechTranscript,
  getSpeechRecognitionConstructor,
  getSpeechRecognitionErrorMessage,
  getSpeechRecognitionLanguage,
  isSpeechLanguage,
  readSpeechResult,
  type SpeechLanguage,
  type SpeechRecognitionLike,
  type SpeechRecognitionSource
} from "./speech-recognition";
import {
  DEFAULT_VOICE_LANGUAGES,
  addVoiceLanguage,
  getNextVoiceLanguage,
  getVoiceLanguageLabel,
  hydrateVoiceLanguages,
  moveVoiceLanguage,
  reconcileSpeechLanguage,
  removeVoiceLanguage
} from "./voice-languages";
import { WorkspaceHeader } from "./WorkspaceHeader";

const TOKEN_KEY = "anywhere_ai_admin_token";
const SPEECH_LANGUAGE_KEY = "anywhere_ai_speech_language";
const VOICE_LANGUAGES_KEY = "anywhere_ai_voice_languages";
const SHORTCUTS_KEY = "anywhere_ai_shortcuts";

type EventMessage =
  | { type: "session-output"; session: SessionSnapshot }
  | { type: "session-exit"; session: SessionSnapshot }
  | { type: "session-update"; session: SessionSnapshot }
  | { type: "session-remove"; session: SessionSnapshot };

export function App() {
  const [token, setToken] = useState(() => sessionStorage.getItem(TOKEN_KEY) ?? "");
  const [loginToken, setLoginToken] = useState("");
  const [sessions, setSessions] = useState<SessionSnapshot[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [newSessionName, setNewSessionName] = useState("");
  const [editingSessionName, setEditingSessionName] = useState("");
  const [renamingSessionId, setRenamingSessionId] = useState<string | null>(null);
  const [unreadSessionIds, setUnreadSessionIds] = useState<Set<string>>(() => new Set());
  const [error, setError] = useState<string | null>(null);
  const [terminalStatus, setTerminalStatus] = useState<string | null>(null);
  const [speechSupported, setSpeechSupported] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [voiceStatus, setVoiceStatus] = useState<string | null>(null);
  const [speechLanguage, setSpeechLanguage] = useState<SpeechLanguage>(() => {
    const stored = localStorage.getItem(SPEECH_LANGUAGE_KEY);
    return isSpeechLanguage(stored) ? stored : DEFAULT_SPEECH_LANGUAGE;
  });
  const [voiceLanguages, setVoiceLanguages] = useState<SpeechLanguage[]>(() => readStoredVoiceLanguages());
  const [voiceLanguageToAdd, setVoiceLanguageToAdd] = useState<SpeechLanguage>(DEFAULT_SPEECH_LANGUAGE);
  const [shortcuts, setShortcuts] = useState<ShortcutMap>(() => readStoredShortcuts());
  const [shortcutMenuOpen, setShortcutMenuOpen] = useState(false);
  const [recordingShortcut, setRecordingShortcut] = useState<ShortcutAction | null>(null);
  const [shortcutError, setShortcutError] = useState<string | null>(null);
  const [mobileDrawerLayout, setMobileDrawerLayout] = useState(() => shouldUseMobileDrawerLayout(window));
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const activeSessionRef = useRef<string | null>(null);
  const terminalPaneRef = useRef<TerminalPaneHandle | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const shortcutMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    activeSessionRef.current = activeSessionId;
  }, [activeSessionId]);

  useEffect(() => {
    const updateMobileDrawerLayout = () => setMobileDrawerLayout(shouldUseMobileDrawerLayout(window));
    const queries = ["(max-width: 760px)", "(max-height: 620px)", "(pointer: coarse)"].map((query) => window.matchMedia(query));

    updateMobileDrawerLayout();
    window.addEventListener("resize", updateMobileDrawerLayout);
    for (const query of queries) {
      query.addEventListener("change", updateMobileDrawerLayout);
    }

    return () => {
      window.removeEventListener("resize", updateMobileDrawerLayout);
      for (const query of queries) {
        query.removeEventListener("change", updateMobileDrawerLayout);
      }
    };
  }, []);

  useEffect(() => {
    if (!mobileDrawerLayout) setMobileDrawerOpen(false);
  }, [mobileDrawerLayout]);

  useEffect(() => {
    setSpeechSupported(Boolean(getSpeechRecognitionConstructor(window as SpeechRecognitionSource)));

    return () => {
      recognitionRef.current?.abort();
      recognitionRef.current = null;
    };
  }, []);

  useEffect(() => {
    recognitionRef.current?.abort();
    recognitionRef.current = null;
    setIsListening(false);
    setVoiceStatus(null);
  }, [activeSessionId]);

  useEffect(() => {
    if (!voiceStatus || isListening) return;
    const timeout = window.setTimeout(() => setVoiceStatus(null), 2400);
    return () => window.clearTimeout(timeout);
  }, [isListening, voiceStatus]);

  useEffect(() => {
    localStorage.setItem(SPEECH_LANGUAGE_KEY, speechLanguage);
  }, [speechLanguage]);

  useEffect(() => {
    localStorage.setItem(VOICE_LANGUAGES_KEY, JSON.stringify(voiceLanguages));
    setSpeechLanguage((current) => reconcileSpeechLanguage(current, voiceLanguages));
  }, [voiceLanguages]);

  useEffect(() => {
    localStorage.setItem(SHORTCUTS_KEY, JSON.stringify(shortcuts));
  }, [shortcuts]);

  const availableVoiceLanguages = useMemo(
    () => SPEECH_LANGUAGE_OPTIONS.filter((language) => !voiceLanguages.includes(language.value)),
    [voiceLanguages]
  );

  useEffect(() => {
    if (availableVoiceLanguages.some((language) => language.value === voiceLanguageToAdd)) return;
    setVoiceLanguageToAdd(availableVoiceLanguages[0]?.value ?? DEFAULT_VOICE_LANGUAGES[0]);
  }, [availableVoiceLanguages, voiceLanguageToAdd]);

  const activeSession = useMemo(
    () => sessions.find((session) => session.id === activeSessionId) ?? null,
    [activeSessionId, sessions]
  );

  useEffect(() => {
    if (!shortcutMenuOpen) return;

    function handlePointerDown(event: PointerEvent) {
      if (!isOutsideShortcutMenuClick(shortcutMenuRef.current, event.target)) return;
      setShortcutMenuOpen(false);
      setRecordingShortcut(null);
      setShortcutError(null);
    }

    window.addEventListener("pointerdown", handlePointerDown, { capture: true });
    return () => window.removeEventListener("pointerdown", handlePointerDown, { capture: true });
  }, [shortcutMenuOpen]);

  useEffect(() => {
    function handleShortcut(event: KeyboardEvent) {
      if (shortcutMenuOpen || recordingShortcut || isShortcutEditableTarget(event.target)) return;

      const shortcut = normalizeShortcutEvent(event);
      const action = getShortcutAction(shortcuts, shortcut);
      if (!action || !canRunShortcutAction(action)) return;

      event.preventDefault();
      event.stopPropagation();
      runShortcutAction(action);
    }

    window.addEventListener("keydown", handleShortcut, { capture: true });
    return () => window.removeEventListener("keydown", handleShortcut, { capture: true });
  }, [activeSession?.id, activeSession?.status, isListening, recordingShortcut, shortcutMenuOpen, shortcuts, speechLanguage, speechSupported, sessions, voiceLanguages]);

  const refreshSessions = useCallback(async () => {
    if (!token) return;
    try {
      const body = await apiFetch<{ sessions: SessionSnapshot[] }>("/api/sessions", token);
      setSessions(body.sessions);
      if (!activeSessionRef.current && body.sessions[0]) {
        setActiveSessionId(body.sessions[0].id);
      }
      setError(null);
    } catch (caught) {
      handleApiError(caught, setError, () => {
        setToken("");
        sessionStorage.removeItem(TOKEN_KEY);
      });
    }
  }, [token]);

  useEffect(() => {
    void refreshSessions();
  }, [refreshSessions]);

  useEffect(() => {
    if (!token) return;
    const ws = new WebSocket(createWebSocketUrl("/ws/events", token));

    ws.addEventListener("message", (event) => {
      const message = JSON.parse(String(event.data)) as EventMessage;
      if (message.type === "session-remove") {
        removeSessionFromState(message.session.id);
        return;
      }

      setSessions((current) => upsertSession(current, message.session));
      if (message.type === "session-output" && message.session.id !== activeSessionRef.current) {
        setUnreadSessionIds((current) => new Set(current).add(message.session.id));
        notifyInactiveSession(message.session);
      }
    });

    return () => ws.close();
  }, [token]);

  function submitToken(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextToken = loginToken.trim();
    if (!nextToken) return;
    sessionStorage.setItem(TOKEN_KEY, nextToken);
    setToken(nextToken);
    setLoginToken("");
  }

  async function createSession() {
    if (!token) return;
    try {
      const body = await apiFetch<{ session: SessionSnapshot }>("/api/sessions", token, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: newSessionName.trim() || undefined })
      });
      setSessions((current) => upsertSession(current, body.session));
      setActiveSessionId(body.session.id);
      setUnreadSessionIds((current) => withoutValue(current, body.session.id));
      setNewSessionName("");
      setError(null);
    } catch (caught) {
      handleApiError(caught, setError);
    }
  }

  async function createSessionFromSidebar() {
    await createSession();
    if (mobileDrawerLayout) setMobileDrawerOpen(false);
  }

  async function deleteSession(id: string) {
    if (!token) return;
    try {
      const body = await apiFetch<{ session: SessionSnapshot }>(`/api/sessions/${encodeURIComponent(id)}`, token, {
        method: "DELETE"
      });
      setSessions((current) => upsertSession(current, body.session));
      setUnreadSessionIds((current) => withoutValue(current, id));
      setError(null);
    } catch (caught) {
      handleApiError(caught, setError);
    }
  }

  async function removeSessionRecord(id: string) {
    if (!token) return;
    try {
      await apiFetch<{ session: SessionSnapshot }>(`/api/sessions/${encodeURIComponent(id)}/record`, token, {
        method: "DELETE"
      });
      removeSessionFromState(id);
      setError(null);
    } catch (caught) {
      handleApiError(caught, setError);
    }
  }

  function removeSessionFromState(id: string) {
    setSessions((current) => current.filter((session) => session.id !== id));
    setUnreadSessionIds((current) => withoutValue(current, id));
    setActiveSessionId((current) => (current === id ? null : current));
  }

  function selectSession(id: string) {
    setActiveSessionId(id);
    setRenamingSessionId(null);
    setUnreadSessionIds((current) => withoutValue(current, id));
  }

  function selectSessionFromSidebar(id: string) {
    selectSession(id);
    if (shouldCloseDrawerAfterSessionSelect(mobileDrawerLayout)) setMobileDrawerOpen(false);
  }

  function startRename(session: SessionSnapshot) {
    setRenamingSessionId(session.id);
    setEditingSessionName(session.name);
  }

  async function saveRename() {
    if (!token || !renamingSessionId) return;
    try {
      const body = await apiFetch<{ session: SessionSnapshot }>(`/api/sessions/${encodeURIComponent(renamingSessionId)}`, token, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: editingSessionName })
      });
      setSessions((current) => upsertSession(current, body.session));
      setRenamingSessionId(null);
      setEditingSessionName("");
      setError(null);
    } catch (caught) {
      handleApiError(caught, setError);
    }
  }

  function cancelRename() {
    setRenamingSessionId(null);
    setEditingSessionName("");
  }

  function updateSpeechLanguage(language: string) {
    setSpeechLanguage(reconcileSpeechLanguage(language, voiceLanguages));
  }

  function updateVoiceLanguageToAdd(language: string) {
    if (!isSpeechLanguage(language)) return;
    setVoiceLanguageToAdd(language);
  }

  function runShortcutAction(action: ShortcutAction) {
    if (action === "toggleVoice") {
      toggleVoiceInput();
      return;
    }
    if (action === "nextVoiceLanguage") {
      selectNextVoiceLanguage();
      return;
    }
    if (action === "newSession") {
      void createSession();
      return;
    }
    if (action === "refreshSessions") {
      void refreshSessions();
      return;
    }
    if (action === "previousSession") {
      selectRelativeSession(-1);
      return;
    }
    if (action === "nextSession") {
      selectRelativeSession(1);
      return;
    }
    if (action === "renameSession" && activeSession) {
      startRename(activeSession);
      return;
    }
    if (action === "terminateSession" && activeSession?.status === "running") {
      void deleteSession(activeSession.id);
    }
  }

  function canRunShortcutAction(action: ShortcutAction) {
    if (action === "toggleVoice") return speechSupported && activeSession?.status === "running";
    if (action === "nextVoiceLanguage") return !isListening && voiceLanguages.length > 1;
    if (action === "newSession") return Boolean(token);
    if (action === "refreshSessions") return Boolean(token);
    if (action === "previousSession" || action === "nextSession") return sessions.length > 0;
    if (action === "renameSession") return Boolean(activeSession);
    if (action === "terminateSession") return activeSession?.status === "running";
    return false;
  }

  function selectNextVoiceLanguage() {
    const nextLanguage = getNextVoiceLanguage(voiceLanguages, speechLanguage);
    setSpeechLanguage(nextLanguage);
    setVoiceStatus(`Voice language: ${getVoiceLanguageLabel(nextLanguage)}`);
  }

  function addRegisteredVoiceLanguage() {
    setVoiceLanguages((current) => addVoiceLanguage(current, voiceLanguageToAdd));
  }

  function removeRegisteredVoiceLanguage(language: SpeechLanguage) {
    setVoiceLanguages((current) => removeVoiceLanguage(current, language));
  }

  function moveRegisteredVoiceLanguage(language: SpeechLanguage, direction: 1 | -1) {
    setVoiceLanguages((current) => moveVoiceLanguage(current, language, direction));
  }

  function selectRelativeSession(direction: 1 | -1) {
    if (sessions.length === 0) return;
    const activeIndex = sessions.findIndex((session) => session.id === activeSessionId);
    const startIndex = activeIndex >= 0 ? activeIndex : 0;
    const nextIndex = (startIndex + direction + sessions.length) % sessions.length;
    selectSession(sessions[nextIndex].id);
  }

  function startShortcutRecording(action: ShortcutAction) {
    setRecordingShortcut(action);
    setShortcutError(null);
  }

  function recordShortcut(event: ReactKeyboardEvent<HTMLButtonElement>, action: ShortcutAction) {
    event.preventDefault();
    event.stopPropagation();

    if (event.key === "Escape") {
      setRecordingShortcut(null);
      return;
    }

    if (event.key === "Backspace" || event.key === "Delete") {
      setShortcuts((current) => ({ ...current, [action]: null }));
      setRecordingShortcut(null);
      setShortcutError(null);
      return;
    }

    if (!isShortcutCaptureKey(event)) return;

    const shortcut = normalizeShortcutEvent(event);
    const assignedAction = getShortcutAction(shortcuts, shortcut);
    if (assignedAction && assignedAction !== action) {
      setShortcutError(`${formatShortcut(shortcut)} is already assigned to ${getShortcutLabel(assignedAction)}`);
      return;
    }

    setShortcuts((current) => ({ ...current, [action]: shortcut }));
    setRecordingShortcut(null);
    setShortcutError(null);
  }

  function clearShortcut(action: ShortcutAction) {
    setShortcuts((current) => ({ ...current, [action]: null }));
    setShortcutError(null);
    if (recordingShortcut === action) setRecordingShortcut(null);
  }

  function resetShortcuts() {
    setShortcuts(DEFAULT_SHORTCUTS);
    setShortcutError(null);
    setRecordingShortcut(null);
  }

  function toggleShortcutMenu() {
    setShortcutMenuOpen((open) => !open);
    setRecordingShortcut(null);
    setShortcutError(null);
  }

  function toggleVoiceInput() {
    if (isListening) {
      try {
        recognitionRef.current?.stop();
        setVoiceStatus("Processing");
      } catch (caught) {
        recognitionRef.current = null;
        setIsListening(false);
        setVoiceStatus(null);
        setError(caught instanceof Error ? caught.message : "Voice input failed");
      }
      return;
    }

    startVoiceInput();
  }

  function startVoiceInput() {
    if (!activeSession || activeSession.status !== "running") return;

    const Recognition = getSpeechRecognitionConstructor(window as SpeechRecognitionSource);
    if (!Recognition) {
      setError("Voice input is not supported in this browser");
      return;
    }
    if (!window.isSecureContext) {
      setError(getSpeechRecognitionErrorMessage("not-allowed", false));
      return;
    }

    recognitionRef.current?.abort();

    const recognition = new Recognition();
    const transcript = createSpeechTranscript();
    let failed = false;

    recognition.lang = getSpeechRecognitionLanguage(speechLanguage);
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.onresult = (event) => {
      const result = readSpeechResult(event);
      setVoiceStatus(transcript.add(result) || "Listening");
    };
    recognition.onerror = (event) => {
      failed = true;
      recognitionRef.current = null;
      setIsListening(false);
      setVoiceStatus(null);
      setError(getSpeechRecognitionErrorMessage(event.error, window.isSecureContext));
    };
    recognition.onend = () => {
      if (recognitionRef.current === recognition) {
        recognitionRef.current = null;
      }
      setIsListening(false);
      if (failed) return;

      const text = transcript.getInputText();
      if (text) {
        terminalPaneRef.current?.writeInput(text);
        setVoiceStatus("Inserted voice text");
      } else {
        setVoiceStatus(null);
      }
    };

    try {
      recognitionRef.current = recognition;
      recognition.start();
      setError(null);
      setIsListening(true);
      setVoiceStatus("Listening");
    } catch (caught) {
      recognitionRef.current = null;
      setIsListening(false);
      setVoiceStatus(null);
      setError(caught instanceof Error ? caught.message : "Voice input failed");
    }
  }

  function logout() {
    sessionStorage.removeItem(TOKEN_KEY);
    setToken("");
    setSessions([]);
    setActiveSessionId(null);
  }

  function logoutFromSidebar() {
    setMobileDrawerOpen(false);
    logout();
  }

  if (!token) {
    return <LoginScreen token={loginToken} onTokenChange={setLoginToken} onSubmit={submitToken} />;
  }

  return (
    <main className={`app-shell ${mobileDrawerLayout ? "mobile-drawer-layout" : ""} ${mobileDrawerOpen ? "drawer-open" : ""}`}>
      {mobileDrawerLayout && (
        <button
          className="mobile-drawer-button"
          type="button"
          title="Sessions"
          aria-label="Open sessions menu"
          aria-expanded={mobileDrawerOpen}
          onClick={() => setMobileDrawerOpen((open) => !open)}
        >
          <Menu size={20} />
        </button>
      )}

      {mobileDrawerLayout && mobileDrawerOpen && (
        <button className="mobile-drawer-backdrop" type="button" aria-label="Close sessions menu" onClick={() => setMobileDrawerOpen(false)} />
      )}

      <SessionSidebar
        sessions={sessions}
        activeSessionId={activeSessionId}
        unreadSessionIds={unreadSessionIds}
        newSessionName={newSessionName}
        showAlertsButton={canRequestNotificationPermission()}
        onNewSessionNameChange={setNewSessionName}
        onCreateSession={() => void createSessionFromSidebar()}
        onRefreshSessions={() => void refreshSessions()}
        onSelectSession={selectSessionFromSidebar}
        onRequestNotificationPermission={() => void Notification.requestPermission()}
        onLogout={logoutFromSidebar}
      />

      <section className="workspace">
        <WorkspaceHeader
          activeSession={activeSession}
          renamingSessionId={renamingSessionId}
          editingSessionName={editingSessionName}
          voiceStatus={voiceStatus}
          terminalStatus={terminalStatus}
          speechSupported={speechSupported}
          speechLanguage={speechLanguage}
          voiceLanguages={voiceLanguages}
          voiceLanguageToAdd={voiceLanguageToAdd}
          availableVoiceLanguages={availableVoiceLanguages}
          isListening={isListening}
          shortcuts={shortcuts}
          shortcutMenuRef={shortcutMenuRef}
          shortcutMenuOpen={shortcutMenuOpen}
          recordingShortcut={recordingShortcut}
          shortcutError={shortcutError}
          onEditingSessionNameChange={setEditingSessionName}
          onSaveRename={() => void saveRename()}
          onCancelRename={cancelRename}
          onStartRename={startRename}
          onSpeechLanguageChange={updateSpeechLanguage}
          onToggleVoiceInput={toggleVoiceInput}
          onTerminateSession={(id) => void deleteSession(id)}
          onRemoveSessionRecord={(id) => void removeSessionRecord(id)}
          onToggleShortcutMenu={toggleShortcutMenu}
          onResetShortcuts={resetShortcuts}
          onStartShortcutRecording={startShortcutRecording}
          onRecordShortcut={recordShortcut}
          onClearShortcut={clearShortcut}
          onVoiceLanguageToAddChange={updateVoiceLanguageToAdd}
          onAddVoiceLanguage={addRegisteredVoiceLanguage}
          onMoveVoiceLanguage={moveRegisteredVoiceLanguage}
          onRemoveVoiceLanguage={removeRegisteredVoiceLanguage}
        />

        <div className="terminal-frame">
          {activeSession ? (
            <TerminalPane
              ref={terminalPaneRef}
              key={activeSession.id}
              sessionId={activeSession.id}
              token={token}
              onStatus={setTerminalStatus}
              voiceEnabled={speechSupported && activeSession.status === "running"}
              isListening={isListening}
              onToggleVoiceInput={toggleVoiceInput}
            />
          ) : (
            <div className="empty-terminal">
              <Terminal size={26} aria-hidden="true" />
              <span>No active session</span>
            </div>
          )}
        </div>

        {error && <div className="error-bar">{error}</div>}
      </section>
    </main>
  );
}

function upsertSession(sessions: SessionSnapshot[], next: SessionSnapshot): SessionSnapshot[] {
  const found = sessions.some((session) => session.id === next.id);
  if (!found) return [...sessions, next];
  return sessions.map((session) => (session.id === next.id ? next : session));
}

function withoutValue(values: Set<string>, value: string): Set<string> {
  const next = new Set(values);
  next.delete(value);
  return next;
}

function canRequestNotificationPermission(): boolean {
  return "Notification" in window && Notification.permission === "default";
}

function notifyInactiveSession(session: SessionSnapshot): void {
  if (!("Notification" in window) || Notification.permission !== "granted") return;
  new Notification("anywhere_ai", {
    body: `${session.name} has new terminal output`
  });
}

function handleApiError(caught: unknown, setError: (message: string) => void, onUnauthorized?: () => void): void {
  if (caught instanceof ApiError && caught.status === 401) {
    onUnauthorized?.();
  }
  setError(caught instanceof Error ? caught.message : "Request failed");
}

function readStoredShortcuts(): ShortcutMap {
  try {
    const raw = localStorage.getItem(SHORTCUTS_KEY);
    if (!raw) return hydrateShortcuts(null);
    return hydrateShortcuts(JSON.parse(raw) as Partial<Record<ShortcutAction, string | null>>);
  } catch {
    return hydrateShortcuts(null);
  }
}

function readStoredVoiceLanguages(): SpeechLanguage[] {
  try {
    const raw = localStorage.getItem(VOICE_LANGUAGES_KEY);
    return hydrateVoiceLanguages(raw ? JSON.parse(raw) : null);
  } catch {
    return hydrateVoiceLanguages(null);
  }
}

function getShortcutLabel(action: ShortcutAction): string {
  return SHORTCUT_ACTIONS.find((shortcutAction) => shortcutAction.id === action)?.label ?? action;
}
