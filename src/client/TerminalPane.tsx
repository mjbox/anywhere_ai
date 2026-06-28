import { forwardRef, useEffect, useImperativeHandle, useRef, useState, type FormEvent, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { FitAddon } from "@xterm/addon-fit";
import { Terminal } from "@xterm/xterm";
import { Mic } from "lucide-react";
import { createWebSocketUrl } from "./api";
import {
  createMobileInputSubmission,
  getTerminalHelperInputPolicy,
  getTerminalFontOptions,
  hasTerminalSizeChanged,
  isCompactTerminalViewport,
  MOBILE_INPUT_FRAME_DELAY_MS,
  readLiveMobileInputValue,
  shouldUseMobileTerminalInput,
  type TerminalGridSize
} from "./terminal-layout";

interface TerminalPaneProps {
  sessionId: string;
  token: string;
  onStatus: (message: string | null) => void;
  voiceEnabled: boolean;
  isListening: boolean;
  onToggleVoiceInput: () => void;
}

export interface TerminalPaneHandle {
  writeInput: (data: string) => void;
}

type ServerMessage =
  | { type: "session" }
  | { type: "output"; data: string }
  | { type: "exit"; session: { status: string; exitCode: number | null } }
  | { type: "error"; message: string };

export const TerminalPane = forwardRef<TerminalPaneHandle, TerminalPaneProps>(function TerminalPane(
  { sessionId, token, onStatus, voiceEnabled, isListening, onToggleVoiceInput },
  ref
) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const mobileInputRef = useRef<HTMLTextAreaElement | null>(null);
  const terminalRef = useRef<Terminal | null>(null);
  const socketRef = useRef<WebSocket | null>(null);
  const mobileSendInFlightRef = useRef(false);
  const [mobileInput, setMobileInput] = useState("");
  const [mobileSending, setMobileSending] = useState(false);
  const [useMobileInput, setUseMobileInput] = useState(false);
  const isComposingRef = useRef(false);

  const sendInput = (data: string) => {
    if (socketRef.current?.readyState !== WebSocket.OPEN) {
      onStatus("Terminal is reconnecting");
      return false;
    }
    socketRef.current.send(JSON.stringify({ type: "input", data }));
    terminalRef.current?.scrollToBottom();
    return true;
  };

  useImperativeHandle(
    ref,
    () => ({
      writeInput: (data: string) => {
        if (useMobileInput) {
          setMobileInput((current) => {
            const next = `${readLiveMobileInputValue(mobileInputRef.current, current)}${data}`;
            window.requestAnimationFrame(() => {
              if (!mobileInputRef.current) return;
              mobileInputRef.current.focus();
              mobileInputRef.current.setSelectionRange(next.length, next.length);
            });
            return next;
          });
          return;
        }

        terminalRef.current?.focus();
        sendInput(data);
      }
    }),
    [useMobileInput]
  );

  async function sendMobileInputFrames(frames: string[]) {
    for (const frame of frames) {
      if (!sendInput(frame)) return false;
      await new Promise((resolve) => window.setTimeout(resolve, MOBILE_INPUT_FRAME_DELAY_MS));
    }
    return true;
  }

  async function submitMobileInput(submitWithEnter: boolean) {
    if (mobileSendInFlightRef.current) return;

    const currentInput = readLiveMobileInputValue(mobileInputRef.current, mobileInput);
    const submission = createMobileInputSubmission(currentInput, submitWithEnter, socketRef.current?.readyState === WebSocket.OPEN);

    if (submission.status) onStatus(submission.status);
    if (!submission.payload || !submission.shouldSend) {
      setMobileInput(currentInput);
      return;
    }

    mobileSendInFlightRef.current = true;
    setMobileSending(true);
    try {
      if (!(await sendMobileInputFrames(submission.frames))) {
        setMobileInput(currentInput);
        return;
      }
    } finally {
      mobileSendInFlightRef.current = false;
      setMobileSending(false);
    }

    if (submission.shouldClear) setMobileInput("");

    window.requestAnimationFrame(() => {
      terminalRef.current?.scrollToBottom();
      mobileInputRef.current?.focus();
    });
  }

  function handleMobileSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void submitMobileInput(true);
  }

  function handleMobileKeyDown(event: ReactKeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== "Enter" || event.shiftKey || isComposingRef.current) return;
    event.preventDefault();
    void submitMobileInput(true);
  }

  useEffect(() => {
    if (!hostRef.current) return;

    const compact = isCompactTerminalViewport(window);
    const mobileInputMode = shouldUseMobileTerminalInput(window);
    setUseMobileInput(mobileInputMode);
    const fontOptions = getTerminalFontOptions(compact);
    const terminal = new Terminal({
      cursorBlink: true,
      convertEol: true,
      disableStdin: mobileInputMode,
      fontFamily: 'ui-monospace, "SFMono-Regular", "Menlo", "Consolas", monospace',
      fontSize: fontOptions.fontSize,
      lineHeight: fontOptions.lineHeight,
      letterSpacing: 0,
      theme: {
        background: "#111315",
        foreground: "#e7e3dc",
        cursor: "#f4b94f",
        selectionBackground: "#315b52"
      }
    });
    const fitAddon = new FitAddon();
    const ws = new WebSocket(createWebSocketUrl(`/ws/sessions/${encodeURIComponent(sessionId)}`, token));
    terminalRef.current = terminal;
    socketRef.current = ws;

    terminal.loadAddon(fitAddon);
    terminal.open(hostRef.current);
    hostRef.current.classList.toggle("mobile-terminal-readonly", mobileInputMode);
    fitAddon.fit();
    onStatus("connecting");

    let resizeTimer: number | null = null;
    let lastSentSize: TerminalGridSize | null = null;

    const sendResize = () => {
      fitAddon.fit();
      const nextSize = { cols: terminal.cols, rows: terminal.rows };
      if (!hasTerminalSizeChanged(lastSentSize, nextSize)) return;
      lastSentSize = nextSize;
      ws.send(JSON.stringify({ type: "resize", ...nextSize }));
    };

    const scheduleResize = () => {
      if (resizeTimer !== null) window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => {
        resizeTimer = null;
        if (ws.readyState === WebSocket.OPEN) sendResize();
      }, 120);
    };

    const resizeObserver = new ResizeObserver(() => {
      if (ws.readyState === WebSocket.OPEN) scheduleResize();
    });
    resizeObserver.observe(hostRef.current);

    const dataDisposable = terminal.onData((data) => {
      if (mobileInputMode) return;
      if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: "input", data }));
    });

    const applyHelperInputPolicy = () => {
      const helperInput = hostRef.current?.querySelector<HTMLTextAreaElement>(".xterm-helper-textarea");
      if (!helperInput) return;

      const policy = getTerminalHelperInputPolicy(mobileInputMode);
      helperInput.readOnly = policy.readOnly;
      helperInput.inputMode = policy.inputMode;
      helperInput.tabIndex = policy.tabIndex;
      if (policy.ariaHidden) {
        helperInput.setAttribute("aria-hidden", policy.ariaHidden);
      } else {
        helperInput.removeAttribute("aria-hidden");
      }
    };

    const redirectTerminalFocus = (event: FocusEvent) => {
      if (!mobileInputMode) return;
      if (!(event.target instanceof HTMLTextAreaElement) || !event.target.classList.contains("xterm-helper-textarea")) return;

      event.target.blur();
      window.requestAnimationFrame(() => {
        mobileInputRef.current?.focus({ preventScroll: true });
      });
    };

    applyHelperInputPolicy();
    window.requestAnimationFrame(applyHelperInputPolicy);
    hostRef.current.addEventListener("focusin", redirectTerminalFocus);

    ws.addEventListener("open", () => {
      onStatus(null);
      sendResize();
      if (!mobileInputMode) terminal.focus();
    });

    ws.addEventListener("message", (event) => {
      const message = JSON.parse(String(event.data)) as ServerMessage;
      if (message.type === "output") {
        terminal.write(message.data, () => {
          terminal.scrollToBottom();
        });
      }
      if (message.type === "exit") onStatus(`exited ${message.session.exitCode ?? ""}`.trim());
      if (message.type === "error") onStatus(message.message);
    });

    ws.addEventListener("close", () => {
      onStatus("disconnected");
    });

    ws.addEventListener("error", () => {
      onStatus("connection error");
    });

    return () => {
      if (resizeTimer !== null) window.clearTimeout(resizeTimer);
      dataDisposable.dispose();
      resizeObserver.disconnect();
      hostRef.current?.removeEventListener("focusin", redirectTerminalFocus);
      hostRef.current?.classList.remove("mobile-terminal-readonly");
      ws.close();
      terminal.dispose();
      if (terminalRef.current === terminal) terminalRef.current = null;
      if (socketRef.current === ws) socketRef.current = null;
      onStatus(null);
    };
  }, [onStatus, sessionId, token]);

  return (
    <div className="terminal-pane">
      <div className="terminal-host" ref={hostRef} />
      {useMobileInput && (
        <form className="mobile-terminal-input" onSubmit={handleMobileSubmit}>
          <textarea
            ref={mobileInputRef}
            value={mobileInput}
            onChange={(event) => setMobileInput(event.target.value)}
            onCompositionStart={() => {
              isComposingRef.current = true;
            }}
            onCompositionEnd={(event) => {
              isComposingRef.current = false;
              setMobileInput(event.currentTarget.value);
            }}
            onKeyDown={handleMobileKeyDown}
            placeholder="Type text or command"
            rows={1}
            aria-label="Mobile terminal input"
          />
          <button
            className={`mobile-input-voice-button ${isListening ? "recording" : ""}`}
            type="button"
            title={isListening ? "Stop voice input" : "Voice input"}
            aria-label={isListening ? "Stop voice input" : "Voice input"}
            onClick={onToggleVoiceInput}
            disabled={!voiceEnabled && !isListening}
          >
            <Mic size={16} />
          </button>
          <button type="button" onClick={() => void submitMobileInput(false)} disabled={mobileSending}>
            Insert
          </button>
          <button type="submit" disabled={mobileSending}>
            Send
          </button>
        </form>
      )}
    </div>
  );
});
