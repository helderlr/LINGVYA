export function LevelMeter({
  level,
  active,
  label = "Nível do microfone",
}: {
  level: number;
  active: boolean;
  label?: string;
}) {
  const percent = Math.round(Math.min(1, Math.max(0, level)) * 100);

  return (
    <div className="space-y-2" aria-label={label}>
      <div className="flex items-center justify-between text-sm">
        <span className="text-muted-foreground">{label}</span>
        <span className="tabular-nums text-muted-foreground">{active ? `${percent}%` : "—"}</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-muted">
        <div
          className="h-full rounded-full bg-primary transition-[width] duration-75"
          style={{ width: active ? `${percent}%` : "0%" }}
        />
      </div>
    </div>
  );
}
