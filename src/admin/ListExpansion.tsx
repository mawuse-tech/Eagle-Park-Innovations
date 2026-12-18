export const adminListPreviewSize = 3;

export default function ListExpansion({
  total,
  expanded,
  controls,
  onToggle,
}: {
  total: number;
  expanded: boolean;
  controls: string;
  onToggle: () => void;
}) {
  if (total <= adminListPreviewSize) return null;

  return (
    <div className="flex items-center justify-between gap-3 border-t border-[#edf0ed] px-5 py-3 max-[650px]:px-3">
      <p className="text-xs text-[#66766b]" role="status">
        Showing {expanded ? total : adminListPreviewSize} of {total}
      </p>
      <button
        type="button"
        className="inline-flex min-h-9 shrink-0 items-center gap-2 rounded-md border border-[#e0e7e1] px-3 text-xs font-bold text-[#386347] hover:bg-[#eff4ef]"
        aria-expanded={expanded}
        aria-controls={controls}
        onClick={onToggle}
      >
        {expanded ? "View less" : "View more"}
        <span className="dropdown-arrow" aria-hidden="true" />
      </button>
    </div>
  );
}
