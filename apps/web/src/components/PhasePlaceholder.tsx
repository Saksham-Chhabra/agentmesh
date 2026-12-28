export function PhasePlaceholder({
  title,
  phase,
  summary,
  deliverables,
}: {
  title: string;
  phase: string;
  summary: string;
  deliverables: string[];
}) {
  return (
    <div className="animate-view-in panel rounded-xl">
      <div className="border-b border-white/[0.06] px-6 py-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-[18px] font-semibold tracking-[-0.015em] text-[#f1f3f5]">{title}</h1>
          <span className="font-mono text-[12px] text-[#8b93a1]">Scheduled · {phase}</span>
        </div>
        <p className="body-copy mt-2 max-w-[65ch] text-[13px] text-[#8b93a1]">{summary}</p>
      </div>

      <div className="px-6 py-5">
        <div className="text-[12px] font-medium text-[#b4bac4]">Planned scope</div>
        <ul className="mt-3 grid gap-2 text-[13px] text-[#8b93a1] sm:grid-cols-2">
          {deliverables.map((item) => (
            <li key={item} className="flex items-start gap-2.5">
              <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-[#8b93a1]" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
        <p className="mt-5 border-t border-white/[0.06] pt-4 text-[12px] text-[#8b93a1]">
          No simulated outputs or fake billing states are shown before the backing service phase lands.
        </p>
      </div>
    </div>
  );
}
