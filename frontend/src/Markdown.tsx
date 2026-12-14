import { ReactNode } from "react";

// Small renderer for bold, code, bullets, headings and [n] citations
function inline(text: string, onCite: (n: number) => void): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|`[^`]+`|\[\d+\])/g).map((t, i) => {
    if (t.startsWith("**") && t.endsWith("**")) return <strong key={i}>{t.slice(2, -2)}</strong>;
    if (t.startsWith("`") && t.endsWith("`")) return <code key={i}>{t.slice(1, -1)}</code>;
    const cite = t.match(/^\[(\d+)\]$/);
    if (cite) return <button key={i} className="cite" onClick={() => onCite(+cite[1])}>{cite[1]}</button>;
    return t;
  });
}

export default function Markdown({ text, onCite }: { text: string; onCite: (n: number) => void }) {
  return (
    <div className="md">
      {text.split("\n").map((line, i) => {
        const bullet = line.match(/^\s*(?:[*\-•]|(\d+)\.)\s+(.*)/);
        if (bullet)
          return (
            <div key={i} className="li">
              <span>{bullet[1] ? `${bullet[1]}.` : "•"}</span>
              <div>{inline(bullet[2], onCite)}</div>
            </div>
          );
        const head = line.match(/^#{1,6}\s+(.*)/);
        if (head) return <h4 key={i}>{inline(head[1], onCite)}</h4>;
        return line.trim() ? <p key={i}>{inline(line, onCite)}</p> : null;
      })}
    </div>
  );
}
