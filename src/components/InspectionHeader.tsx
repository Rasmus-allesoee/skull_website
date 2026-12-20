import type { ReactNode } from "react";

export function InspectionHeader({
  titleId,
  title,
  context,
  closeLabel,
}: {
  titleId: string;
  title: string;
  context?: ReactNode;
  closeLabel: string;
}) {
  return (
    <header className="inspection-header">
      <h2 id={titleId}>{title}</h2>
      {context}
      <form method="dialog">
        <button type="submit" aria-label={closeLabel} title={closeLabel}>
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
            <path
              d="M5 5l14 14M5 19 19 5"
              stroke="currentColor"
              strokeLinecap="round"
              strokeWidth="2"
            />
          </svg>
        </button>
      </form>
    </header>
  );
}
