export type Source = { n: number; source: string; page: number | null; section: string; snippet: string };
export type Msg = { role: "user" | "assistant"; content: string; sources?: Source[]; ms?: number };
export type Doc = { source: string; chunks: number };

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = sessionStorage.getItem("token");
  const res = await fetch("/api" + path, {
    ...init,
    headers: {
      ...(init.body && !(init.body instanceof FormData) ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });
  if (res.status === 401 && token) {
    sessionStorage.clear();
    location.reload();
  }
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(typeof body.detail === "string" ? body.detail : "Request failed. Check your input.");
  }
  return res.json();
}

// fetch instead of EventSource, because EventSource cannot send the JWT header
export async function streamChat(
  question: string,
  history: Msg[],
  onEvent: (event: string, data: any) => void,
  signal?: AbortSignal,
) {
  const res = await fetch("/api/chat", {
    signal,
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${sessionStorage.getItem("token")}` },
    body: JSON.stringify({
      question,
      history: history.slice(-6).map((m) => ({ role: m.role, content: m.content.slice(0, 8000) })),
    }),
  });
  if (res.status === 401) {
    sessionStorage.clear();
    location.reload();
  }
  if (!res.ok || !res.body) throw new Error("Request failed. Is the backend running?");
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += value;
    const blocks = buffer.split("\n\n");
    buffer = blocks.pop()!;
    for (const block of blocks) {
      const [eventLine, dataLine] = block.split("\n");
      onEvent(eventLine.slice(7), JSON.parse(dataLine.slice(6)));
    }
  }
}

/** Minutes left before the login token expires. */
export function sessionMinutes(): number {
  try {
    const part = sessionStorage.getItem("token")!.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    return Math.max(0, Math.floor((JSON.parse(atob(part)).exp * 1000 - Date.now()) / 60000));
  } catch {
    return 0;
  }
}
