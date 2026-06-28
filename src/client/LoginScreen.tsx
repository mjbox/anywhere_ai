import { Terminal } from "lucide-react";
import type { FormEvent } from "react";

interface LoginScreenProps {
  token: string;
  onTokenChange: (token: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}

export function LoginScreen({ token, onTokenChange, onSubmit }: LoginScreenProps) {
  return (
    <main className="login-screen">
      <form className="login-panel" onSubmit={onSubmit}>
        <Terminal size={28} aria-hidden="true" />
        <h1>anywhere_ai</h1>
        <label htmlFor="admin-token">Admin token</label>
        <input id="admin-token" type="password" value={token} onChange={(event) => onTokenChange(event.target.value)} autoFocus />
        <button type="submit">Connect</button>
      </form>
    </main>
  );
}
