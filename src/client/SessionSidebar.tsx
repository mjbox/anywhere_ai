import { Bell, LogOut, Plus, RefreshCw, Terminal } from "lucide-react";
import type { SessionSnapshot } from "./api";

interface SessionSidebarProps {
  sessions: SessionSnapshot[];
  activeSessionId: string | null;
  unreadSessionIds: Set<string>;
  newSessionName: string;
  showAlertsButton: boolean;
  onNewSessionNameChange: (name: string) => void;
  onCreateSession: () => void;
  onRefreshSessions: () => void;
  onSelectSession: (id: string) => void;
  onRequestNotificationPermission: () => void;
  onLogout: () => void;
}

export function SessionSidebar({
  sessions,
  activeSessionId,
  unreadSessionIds,
  newSessionName,
  showAlertsButton,
  onNewSessionNameChange,
  onCreateSession,
  onRefreshSessions,
  onSelectSession,
  onRequestNotificationPermission,
  onLogout
}: SessionSidebarProps) {
  return (
    <aside className="sidebar">
      <div className="brand-row">
        <Terminal size={21} aria-hidden="true" />
        <span>anywhere_ai</span>
        <button className="icon-button" type="button" title="Log out" aria-label="Log out" onClick={onLogout}>
          <LogOut size={16} />
        </button>
      </div>

      <div className="new-session-row">
        <input
          value={newSessionName}
          onChange={(event) => onNewSessionNameChange(event.target.value)}
          placeholder="Session name"
          onKeyDown={(event) => {
            if (event.key === "Enter") onCreateSession();
          }}
        />
        <button className="icon-button primary" type="button" title="New session" aria-label="New session" onClick={onCreateSession}>
          <Plus size={17} />
        </button>
      </div>

      <div className="sidebar-actions">
        <button className="small-button" type="button" onClick={onRefreshSessions}>
          <RefreshCw size={15} />
          Refresh
        </button>
        {showAlertsButton && (
          <button className="small-button" type="button" onClick={onRequestNotificationPermission}>
            <Bell size={15} />
            Alerts
          </button>
        )}
      </div>

      <nav className="session-list" aria-label="Sessions">
        {sessions.map((session) => (
          <button
            className={`session-item ${session.id === activeSessionId ? "active" : ""}`}
            type="button"
            key={session.id}
            onClick={() => onSelectSession(session.id)}
          >
            <span className={`status-dot ${session.status}`} />
            <span className="session-meta">
              <span className="session-name">{session.name}</span>
              <span className="session-detail">{session.status}</span>
            </span>
            {unreadSessionIds.has(session.id) && <span className="unread-dot" aria-label="Unread output" />}
          </button>
        ))}
      </nav>
    </aside>
  );
}
