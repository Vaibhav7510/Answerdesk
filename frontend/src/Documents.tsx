import { DragEvent, useEffect, useState } from "react";
import { api, Doc } from "./api";
import { IconButton } from "./Icons";

type Result = { added: number; removed: number; unchanged: number };

export default function Documents({ onCount }: { onCount: (n: number) => void }) {
  const [docs, setDocs] = useState<Doc[]>([]);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);

  const load = () =>
    api<Doc[]>("/documents")
      .then((d) => { setDocs(d); onCount(d.length); })
      .catch((e) => setStatus(e.message));
  useEffect(() => { load(); }, []);

  async function upload(files: File[]) {
    if (!files.length || busy) return;
    setBusy(true);
    for (const file of files) {
      const form = new FormData();
      form.append("file", file);
      setStatus(`Indexing ${file.name}...`);
      try {
        const r = await api<Result>("/documents", { method: "POST", body: form });
        setStatus(`${file.name}: ${r.added} added, ${r.unchanged} unchanged, ${r.removed} removed`);
        await load();
      } catch (err) {
        setStatus(`${file.name}: ${(err as Error).message}`);
        break;
      }
    }
    setBusy(false);
  }

  async function remove(name: string) {
    if (!confirm(`Delete ${name}?`)) return;
    try {
      await api(`/documents/${encodeURIComponent(name)}`, { method: "DELETE" });
      setStatus("");
      load();
    } catch (err) {
      setStatus((err as Error).message);
    }
  }

  function drop(e: DragEvent) {
    e.preventDefault();
    setOver(false);
    upload([...e.dataTransfer.files]);
  }

  return (
    <div className="docs">
      <label className={`drop ${over ? "over" : ""}`} onDrop={drop}
             onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}>
        {busy ? <span className="spinner" /> : <b>+ Upload documents</b>}
        <small>Drop or click · PDF, DOCX, TXT, MD</small>
        <input type="file" multiple accept=".pdf,.docx,.txt,.md" disabled={busy}
               onChange={(e) => { upload([...(e.target.files ?? [])]); e.target.value = ""; }} />
      </label>
      {status && <p className="status">{status}</p>}
      <ul>
        {docs.map((d) => (
          <li key={d.source} title={d.source}>
            <span className="ext">{d.source.split(".").pop()}</span>
            <div><span>{d.source}</span><small>{d.chunks} chunks</small></div>
            <IconButton icon="trash" label={`Delete ${d.source}`} onClick={() => remove(d.source)} />
          </li>
        ))}
      </ul>
    </div>
  );
}
