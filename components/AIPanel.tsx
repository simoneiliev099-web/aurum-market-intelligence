"use client";
import { useTr } from "@/components/Lang";
import { useRef, useState } from "react";
import Markdown from "./Markdown";

interface Props {
  title: string;
  subtitle: string;
  buttonLabel: string;
  buildPayload: () => unknown;
}

export default function AIPanel({ title, subtitle, buttonLabel, buildPayload }: Props) {
  const tr = useTr();
  const [text, setText] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sources, setSources] = useState<{ title: string; url: string }[]>([]);
  const [running, setRunning] = useState(false);
  const [provider, setProvider] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);

  async function run() {
    abort.current?.abort();
    const ac = new AbortController();
    abort.current = ac;
    setText(""); setError(null); setSources([]); setRunning(true); setStatus(tr("Свързвам се с AI анализатора…"));
    try {
      const res = await fetch("/api/analyze", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(buildPayload()), signal: ac.signal });
      const reader = res.body!.getReader();
      const dec = new TextDecoder();
      let buf = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const lines = buf.split("\n");
        buf = lines.pop() || "";
        for (const line of lines) {
          if (!line.trim()) continue;
          const ev = JSON.parse(line);
          if (ev.type === "text") setText((t) => t + ev.text);
          else if (ev.type === "status") setStatus(ev.text);
          else if (ev.type === "provider") setProvider(ev.text);
          else if (ev.type === "sources") setSources((s) => {
            const seen = new Set(s.map((x) => x.url));
            return [...s, ...ev.items.filter((x: any) => !seen.has(x.url))].slice(0, 24);
          });
          else if (ev.type === "error") setError(ev.text);
        }
      }
    } catch (e) {
      if ((e as Error).name !== "AbortError") setError(tr("Връзката прекъсна. Опитай отново."));
    } finally {
      setRunning(false); setStatus(null);
    }
  }

  return (
    <div className="panel panel-pad">
      <div className="panel-title">
        <div>
          <div className="eyebrow">{tr("Анализ")}{provider ? ` · ${provider}` : ""}</div>
          <h2 style={{ marginTop: 6 }}>{title}</h2>
          <div className="hint" style={{ marginTop: 4 }}>{subtitle}</div>
        </div>
        <button className="btn" onClick={run} disabled={running}>
          {running ? tr("Анализирам…") : text ? tr("Обнови анализа") : buttonLabel}
        </button>
      </div>
      {status && <div className="ai-status" style={{ margin: "6px 0 14px" }}><span className="pulse" />{status}</div>}
      {error && <div className="demo-banner" style={{ marginTop: 0 }}>{tr(error)}</div>}
      {text && <div className={running ? "cursor" : ""}><Markdown text={text} /></div>}
      {!text && !running && !error && (
        <p className="muted" style={{ margin: 0, fontSize: 14 }}>
          {tr("Събира числата и новините в кратък текст. Безплатно, работи на твоя компютър.")}</p>
      )}
      {sources.length > 0 && (
        <>
          <div className="stat-label" style={{ marginTop: 22 }}>{tr("Източници")}</div>
          <div className="sources">
            {sources.map((s) => <a key={s.url} href={s.url} target="_blank" rel="noreferrer" title={s.title}>{s.title || new URL(s.url).hostname}</a>)}
          </div>
        </>
      )}
    </div>
  );
}
