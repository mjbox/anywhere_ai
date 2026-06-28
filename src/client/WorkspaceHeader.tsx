import { Check, ChevronDown, ChevronUp, Keyboard, Mic, MicOff, Pencil, Plus, Trash2, X } from "lucide-react";
import type { KeyboardEvent as ReactKeyboardEvent, RefObject } from "react";
import type { SessionSnapshot } from "./api";
import {
  SHORTCUT_ACTIONS,
  formatShortcut,
  type ShortcutAction,
  type ShortcutMap
} from "./shortcuts";
import { getVoiceLanguageLabel } from "./voice-languages";
import type { SpeechLanguage } from "./speech-recognition";

interface VoiceLanguageOption {
  readonly value: SpeechLanguage;
  readonly label: string;
}

interface WorkspaceHeaderProps {
  activeSession: SessionSnapshot | null;
  renamingSessionId: string | null;
  editingSessionName: string;
  voiceStatus: string | null;
  terminalStatus: string | null;
  speechSupported: boolean;
  speechLanguage: SpeechLanguage;
  voiceLanguages: SpeechLanguage[];
  voiceLanguageToAdd: SpeechLanguage;
  availableVoiceLanguages: readonly VoiceLanguageOption[];
  isListening: boolean;
  shortcuts: ShortcutMap;
  shortcutMenuRef: RefObject<HTMLDivElement | null>;
  shortcutMenuOpen: boolean;
  recordingShortcut: ShortcutAction | null;
  shortcutError: string | null;
  onEditingSessionNameChange: (name: string) => void;
  onSaveRename: () => void;
  onCancelRename: () => void;
  onStartRename: (session: SessionSnapshot) => void;
  onSpeechLanguageChange: (language: string) => void;
  onToggleVoiceInput: () => void;
  onTerminateSession: (id: string) => void;
  onRemoveSessionRecord: (id: string) => void;
  onToggleShortcutMenu: () => void;
  onResetShortcuts: () => void;
  onStartShortcutRecording: (action: ShortcutAction) => void;
  onRecordShortcut: (event: ReactKeyboardEvent<HTMLButtonElement>, action: ShortcutAction) => void;
  onClearShortcut: (action: ShortcutAction) => void;
  onVoiceLanguageToAddChange: (language: string) => void;
  onAddVoiceLanguage: () => void;
  onMoveVoiceLanguage: (language: SpeechLanguage, direction: 1 | -1) => void;
  onRemoveVoiceLanguage: (language: SpeechLanguage) => void;
}

export function WorkspaceHeader(props: WorkspaceHeaderProps) {
  const status = props.voiceStatus ?? props.terminalStatus;

  return (
    <header className="topbar">
      <SessionTitleArea {...props} />
      <div className="topbar-actions">
        {status && <span className="terminal-status">{status}</span>}
        <SessionActions {...props} />
        <ShortcutMenu {...props} />
      </div>
    </header>
  );
}

function SessionTitleArea({
  activeSession,
  renamingSessionId,
  editingSessionName,
  onEditingSessionNameChange,
  onSaveRename,
  onCancelRename,
  onStartRename
}: WorkspaceHeaderProps) {
  return (
    <div className="session-title-area">
      {activeSession && renamingSessionId === activeSession.id ? (
        <form
          className="rename-form"
          onSubmit={(event) => {
            event.preventDefault();
            onSaveRename();
          }}
        >
          <input value={editingSessionName} onChange={(event) => onEditingSessionNameChange(event.target.value)} autoFocus aria-label="Session name" />
          <button className="icon-button primary" type="submit" title="Save name" aria-label="Save name">
            <Check size={17} />
          </button>
          <button className="icon-button" type="button" title="Cancel rename" aria-label="Cancel rename" onClick={onCancelRename}>
            <X size={17} />
          </button>
        </form>
      ) : (
        <div className="title-row">
          <h2>{activeSession?.name ?? "No session"}</h2>
          {activeSession && (
            <button className="icon-button subtle" type="button" title="Rename session" aria-label="Rename session" onClick={() => onStartRename(activeSession)}>
              <Pencil size={16} />
            </button>
          )}
        </div>
      )}
      <p>{activeSession ? `${activeSession.shell} in ${activeSession.cwd}` : "Create a session to start a shell"}</p>
    </div>
  );
}

function SessionActions({
  activeSession,
  speechSupported,
  speechLanguage,
  voiceLanguages,
  isListening,
  shortcuts,
  onSpeechLanguageChange,
  onToggleVoiceInput,
  onTerminateSession,
  onRemoveSessionRecord
}: WorkspaceHeaderProps) {
  if (!activeSession) return null;

  return (
    <>
      {speechSupported && activeSession.status === "running" && (
        <>
          <select
            className="language-select"
            value={speechLanguage}
            onChange={(event) => onSpeechLanguageChange(event.target.value)}
            disabled={isListening}
            title="Voice language"
            aria-label="Voice language"
          >
            {voiceLanguages.map((language) => (
              <option key={language} value={language}>
                {getVoiceLanguageLabel(language)}
              </option>
            ))}
          </select>
          <button
            className={`icon-button ${isListening ? "recording" : ""}`}
            type="button"
            title={isListening ? `Stop voice input (${formatShortcut(shortcuts.toggleVoice)})` : `Voice input (${formatShortcut(shortcuts.toggleVoice)})`}
            aria-label={isListening ? "Stop voice input" : "Voice input"}
            onClick={onToggleVoiceInput}
          >
            {isListening ? <MicOff size={17} /> : <Mic size={17} />}
          </button>
        </>
      )}
      {activeSession.status === "running" ? (
        <button className="icon-button danger" type="button" title="Terminate session" aria-label="Terminate session" onClick={() => onTerminateSession(activeSession.id)}>
          <Trash2 size={17} />
        </button>
      ) : (
        <button
          className="danger-button"
          type="button"
          title="Permanently remove session"
          aria-label="Permanently remove session"
          onClick={() => onRemoveSessionRecord(activeSession.id)}
        >
          <Trash2 size={16} />
          Remove
        </button>
      )}
    </>
  );
}

function ShortcutMenu({
  shortcutMenuRef,
  shortcutMenuOpen,
  recordingShortcut,
  shortcutError,
  shortcuts,
  voiceLanguages,
  speechLanguage,
  voiceLanguageToAdd,
  availableVoiceLanguages,
  onToggleShortcutMenu,
  onResetShortcuts,
  onStartShortcutRecording,
  onRecordShortcut,
  onClearShortcut,
  onVoiceLanguageToAddChange,
  onAddVoiceLanguage,
  onMoveVoiceLanguage,
  onRemoveVoiceLanguage
}: WorkspaceHeaderProps) {
  return (
    <div className="shortcut-menu" ref={shortcutMenuRef}>
      <button
        className="icon-button"
        type="button"
        title="Keyboard shortcuts"
        aria-label="Keyboard shortcuts"
        aria-expanded={shortcutMenuOpen}
        onClick={onToggleShortcutMenu}
      >
        <Keyboard size={17} />
      </button>
      {shortcutMenuOpen && (
        <div className="shortcut-panel" role="dialog" aria-label="Keyboard shortcuts">
          <div className="shortcut-panel-header">
            <span>Shortcuts</span>
            <button className="text-button" type="button" onClick={onResetShortcuts}>
              Reset
            </button>
          </div>
          <div className="shortcut-list">
            {SHORTCUT_ACTIONS.map((action) => (
              <div className="shortcut-row" key={action.id}>
                <span>{action.label}</span>
                <button
                  className={`shortcut-key ${recordingShortcut === action.id ? "recording" : ""}`}
                  type="button"
                  onClick={() => onStartShortcutRecording(action.id)}
                  onKeyDown={(event) => onRecordShortcut(event, action.id)}
                >
                  {recordingShortcut === action.id ? "Press keys" : formatShortcut(shortcuts[action.id])}
                </button>
                <button className="text-button" type="button" onClick={() => onClearShortcut(action.id)}>
                  Clear
                </button>
              </div>
            ))}
          </div>
          <VoiceLanguageSettings
            voiceLanguages={voiceLanguages}
            speechLanguage={speechLanguage}
            voiceLanguageToAdd={voiceLanguageToAdd}
            availableVoiceLanguages={availableVoiceLanguages}
            onVoiceLanguageToAddChange={onVoiceLanguageToAddChange}
            onAddVoiceLanguage={onAddVoiceLanguage}
            onMoveVoiceLanguage={onMoveVoiceLanguage}
            onRemoveVoiceLanguage={onRemoveVoiceLanguage}
          />
          {shortcutError && <div className="shortcut-error">{shortcutError}</div>}
        </div>
      )}
    </div>
  );
}

interface VoiceLanguageSettingsProps {
  voiceLanguages: SpeechLanguage[];
  speechLanguage: SpeechLanguage;
  voiceLanguageToAdd: SpeechLanguage;
  availableVoiceLanguages: readonly VoiceLanguageOption[];
  onVoiceLanguageToAddChange: (language: string) => void;
  onAddVoiceLanguage: () => void;
  onMoveVoiceLanguage: (language: SpeechLanguage, direction: 1 | -1) => void;
  onRemoveVoiceLanguage: (language: SpeechLanguage) => void;
}

function VoiceLanguageSettings({
  voiceLanguages,
  speechLanguage,
  voiceLanguageToAdd,
  availableVoiceLanguages,
  onVoiceLanguageToAddChange,
  onAddVoiceLanguage,
  onMoveVoiceLanguage,
  onRemoveVoiceLanguage
}: VoiceLanguageSettingsProps) {
  return (
    <div className="shortcut-panel-section">
      <div className="shortcut-panel-header">
        <span>Voice languages</span>
      </div>
      <div className="voice-language-add">
        <select
          className="language-select"
          value={voiceLanguageToAdd}
          onChange={(event) => onVoiceLanguageToAddChange(event.target.value)}
          disabled={availableVoiceLanguages.length === 0}
          aria-label="Voice language to add"
        >
          {availableVoiceLanguages.map((language) => (
            <option key={language.value} value={language.value}>
              {language.label}
            </option>
          ))}
        </select>
        <button
          className="icon-button primary"
          type="button"
          title="Add voice language"
          aria-label="Add voice language"
          disabled={availableVoiceLanguages.length === 0}
          onClick={onAddVoiceLanguage}
        >
          <Plus size={17} />
        </button>
      </div>
      <div className="voice-language-list">
        {voiceLanguages.map((language, index) => (
          <div className={`voice-language-row ${language === speechLanguage ? "active" : ""}`} key={language}>
            <span>{getVoiceLanguageLabel(language)}</span>
            <button
              className="icon-button"
              type="button"
              title="Move up"
              aria-label="Move voice language up"
              disabled={index === 0}
              onClick={() => onMoveVoiceLanguage(language, -1)}
            >
              <ChevronUp size={16} />
            </button>
            <button
              className="icon-button"
              type="button"
              title="Move down"
              aria-label="Move voice language down"
              disabled={index === voiceLanguages.length - 1}
              onClick={() => onMoveVoiceLanguage(language, 1)}
            >
              <ChevronDown size={16} />
            </button>
            <button
              className="icon-button danger"
              type="button"
              title="Remove voice language"
              aria-label="Remove voice language"
              disabled={voiceLanguages.length === 1}
              onClick={() => onRemoveVoiceLanguage(language)}
            >
              <Trash2 size={16} />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
