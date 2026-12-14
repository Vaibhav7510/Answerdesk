import { FormEvent, useEffect, useRef, useState } from "react";
import { Msg, streamChat } from "./api";
import { IconButton } from "./Icons";
import Markdown from "./Markdown";

const SUGGESTIONS = ["Summarize this document", "What are the key points?", "मुख्य मुद्दे सांगा", "मुख्य बातें बताइए"];

function loadChat(key: string): Msg[] {
  try {
    return JSON.parse(sessionStorage.getItem(key) ?? "[]");
  } catch {
    return [];
  }
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <IconButton icon={copied ? "check" : "copy"} label={copied ? "Copied" : "Copy"}
                onClick={() => navigator.clipboard.writeText(text).then(() => {
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                })} />
  );
}

function Reply({ msg, status, onRetry }: { msg: Msg; status: string; onRetry: () => void }) {
  const [open, setOpen] = useState(0);
  const cited = msg.sources?.filter((s) => msg.content.includes(`[${s.n}]`)) ?? [];
  const source = cited.find((s) => s.n === open);

  if (!msg.content)
    return <div className="thinking"><i /><i /><i /><span>{status || "Thinking"}</span></div>;
  return (
    <>
      <Markdown text={msg.content} onCite={setOpen} />
      {cited.length > 0 && (
        <div className="chips">
          {cited.map((s) => (
            <button key={s.n} className={open === s.n ? "active" : ""} onClick={() => setOpen(open === s.n ? 0 : s.n)}>
              <b>{s.n}</b> {s.page ? `Page ${s.page}` : s.section || "Source"} · {s.source}
            </button>
          ))}
        </div>
      )}
      {source && <blockquote>{source.snippet}...</blockquote>}
      {!status && (
        <div className="meta">
          <CopyButton text={msg.content} />
          <IconButton icon="retry" label="Regenerate" onClick={onRetry} />
          {msg.ms !== undefined && <span>{(msg.ms / 1000).toFixed(1)}s</span>}
        </div>
      )}
    </>
  );
}

export default function Chat({ tenant, docCount, onMenu }: { tenant: string; docCount: number; onMenu: () => void }) {
  const key = `chat:${tenant}`;
  const [messages, setMessages] = useState<Msg[]>(() => loadChat(key));
  const [text, setText] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const abort = useRef<AbortController>();
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [messages, status]);
  useEffect(() => () => abort.current?.abort(), []);

  async function ask(question: string, history: Msg[] = messages) {
    if (!question || busy) return;
    const reply: Msg = { role: "assistant", content: "" };
    const all = () => [...history, { role: "user" as const, content: question }, { ...reply }];
    const show = () => setMessages(all());
    abort.current = new AbortController();
    setText(""); setStatus("Thinking"); setBusy(true); show();
    try {
      await streamChat(question, history, (event, data) => {
        if (event === "status") return setStatus(data);
        if (event === "token") reply.content += data;
        if (event === "sources") reply.sources = data;
        if (event === "done") reply.ms = data.ms;
        if (event === "error") reply.content += `\n${data}`;
        show();
      }, abort.current.signal);
    } catch (err) {
      const stopped = (err as Error).name === "AbortError";
      reply.content = stopped ? reply.content || "Stopped." : (err as Error).message;
      show();
    }
    // Saved only for this browser tab; cleared on logout
    if (sessionStorage.getItem("token")) sessionStorage.setItem(key, JSON.stringify(all().slice(-30)));
    setStatus(""); setBusy(false);
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    ask(text.trim());
  }

  return (
    <main>
      <header>
        <button className="menu" onClick={onMenu} aria-label="Open documents">☰</button>
        <div>
          <strong>Support assistant</strong>
          <small>{docCount} document{docCount === 1 ? "" : "s"} ready</small>
        </div>
        <button className="ghost" disabled={busy || !messages.length}
                onClick={() => { sessionStorage.removeItem(key); setMessages([]); }}>
          New chat
        </button>
      </header>
      <div className="messages">
        <div className="column">
          {!messages.length && (
            <div className="empty">
              <span className="logo big">A</span>
              <h2>{docCount ? "What would you like to know?" : "Upload a document to start"}</h2>
              <p>Answers come only from your documents.</p>
              {docCount > 0 && (
                <div className="suggestions">
                  {SUGGESTIONS.map((s) => <button key={s} onClick={() => ask(s)}>{s}</button>)}
                </div>
              )}
            </div>
          )}
          {messages.map((m, i) => (
            <div key={i} className={`row ${m.role}`}>
              {m.role === "assistant" && <span className="logo">A</span>}
              <div className="content">
                <div className="bubble">
                  {m.role === "user" ? m.content : (
                    <Reply msg={m} status={busy && i === messages.length - 1 ? status : ""}
                           onRetry={() => ask(messages[i - 1].content, messages.slice(0, i - 1))} />
                  )}
                </div>
                {m.role === "user" && (
                  <div className="meta">
                    <CopyButton text={m.content} />
                    <IconButton icon="retry" label="Resend" disabled={busy} onClick={() => ask(m.content)} />
                  </div>
                )}
              </div>
            </div>
          ))}
          <div ref={end} />
        </div>
      </div>
      <form className="composer" onSubmit={submit}>
        <div>
          <input value={text} onChange={(e) => setText(e.target.value)} maxLength={2000} autoFocus
                 placeholder="Ask in English, हिंदी or मराठी..." />
          {busy
            ? <button type="button" key="stop" onClick={() => abort.current?.abort()}>Stop</button>
            : <button key="send" disabled={!text.trim()}>Send</button>}
        </div>
      </form>
    </main>
  );
}
