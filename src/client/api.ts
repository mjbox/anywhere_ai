export interface SessionSnapshot {
  id: string;
  name: string;
  shell: string;
  cwd: string;
  status: "running" | "exited";
  createdAt: string;
  lastOutputAt: string | null;
  exitCode: number | null;
  signal: number | null;
}

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export async function apiFetch<T>(path: string, token: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: {
      ...init.headers,
      authorization: `Bearer ${token}`
    }
  });

  if (!response.ok) {
    const fallback = response.status === 401 ? "Unauthorized" : `Request failed with ${response.status}`;
    throw new ApiError(await readError(response, fallback), response.status);
  }

  return (await response.json()) as T;
}

export function createWebSocketUrl(path: string, token: string): string {
  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  const url = new URL(path, `${protocol}//${window.location.host}`);
  url.searchParams.set("token", token);
  return url.toString();
}

async function readError(response: Response, fallback: string): Promise<string> {
  try {
    const body = (await response.json()) as { error?: string };
    return body.error ?? fallback;
  } catch {
    return fallback;
  }
}
