export default function ScoreBar({ value, max = 100 }: { value: number; max?: number }) {
  const pct = Math.min(Math.abs(value) / max, 1) * 50;
  const pos = value >= 0;
  return (
    <div className="bar">
      <span style={{
        left: pos ? "50%" : `${50 - pct}%`, width: `${pct}%`,
        background: pos ? "linear-gradient(90deg, rgba(79,209,165,.4), #4fd1a5)" : "linear-gradient(90deg, #e8737d, rgba(232,115,125,.4))",
      }} />
      <div className="bar-center" />
    </div>
  );
}
