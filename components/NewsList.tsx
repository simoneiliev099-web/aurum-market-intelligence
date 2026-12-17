"use client";
import { useTr } from "@/components/Lang";
import { timeAgo } from "@/lib/format";

export interface News { title: string; url: string; source: string; published: number; sentiment: number }

export default function NewsList({ items }: { items: News[] }) {
  const tr = useTr();
  if (!items.length) return <p className="muted" style={{ fontSize: 14 }}>{tr("Няма заредени новини (провери интернет връзката).")}</p>;
  return (
    <div className="scroll">
      {items.map((n) => (
        <div className="news-item" key={n.url + n.title}>
          <span className="news-dot" style={{ background: n.sentiment > 0 ? "var(--up)" : n.sentiment < 0 ? "var(--down)" : "rgba(239,227,196,.35)" }} />
          <div>
            <a href={n.url} target="_blank" rel="noreferrer">{n.title}</a>
            <div className="news-meta">{n.source} · {timeAgo(n.published, tr)}</div>
          </div>
        </div>
      ))}
    </div>
  );
}
