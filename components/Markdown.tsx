import React from "react";

// Малък и безопасен Markdown рендер (заглавия, списъци, удебелен текст, линкове).
function inline(text: string, key: string): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  const re = /(\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\))/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) parts.push(text.slice(last, m.index));
    const tok = m[0];
    if (tok.startsWith("**")) parts.push(<strong key={`${key}-${i++}`}>{tok.slice(2, -2)}</strong>);
    else {
      const mm = tok.match(/\[([^\]]+)\]\(([^)]+)\)/)!;
      const safe = /^https?:\/\//.test(mm[2]) ? mm[2] : "#";
      parts.push(<a key={`${key}-${i++}`} href={safe} target="_blank" rel="noreferrer" style={{ color: "var(--gold-2)" }}>{mm[1]}</a>);
    }
    last = m.index + tok.length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}

export default function Markdown({ text }: { text: string }) {
  const lines = text.split("\n");
  const out: React.ReactNode[] = [];
  let list: string[] = [];
  const flush = () => {
    if (list.length) {
      const items = list;
      out.push(<ul key={`ul-${out.length}`}>{items.map((l, i) => <li key={i}>{inline(l, `li${out.length}-${i}`)}</li>)}</ul>);
      list = [];
    }
  };
  lines.forEach((raw, idx) => {
    const l = raw.trimEnd();
    if (/^\s*[-*•]\s+/.test(l)) { list.push(l.replace(/^\s*[-*•]\s+/, "")); return; }
    if (/^\s*\d+\.\s+/.test(l)) { list.push(l.replace(/^\s*/, "")); return; }
    flush();
    if (/^_.+_$/.test(l)) { out.push(<p key={idx}><em>{inline(l.slice(1, -1), `e${idx}`)}</em></p>); return; }
    if (!l.trim()) return;
    if (l.startsWith("### ")) out.push(<h3 key={idx}>{inline(l.slice(4), `h${idx}`)}</h3>);
    else if (l.startsWith("## ") || l.startsWith("# ")) out.push(<h2 key={idx}>{inline(l.replace(/^#+\s/, ""), `h${idx}`)}</h2>);
    else if (/^-{3,}$/.test(l.trim())) out.push(<hr key={idx} style={{ border: 0, borderTop: "1px solid var(--line-soft)" }} />);
    else out.push(<p key={idx}>{inline(l, `p${idx}`)}</p>);
  });
  flush();
  return <div className="ai">{out}</div>;
}
