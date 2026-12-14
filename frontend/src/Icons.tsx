const PATHS = {
  copy: "M9 9h11v11H9z M5 15H4V4h11v1",
  check: "M5 12l5 5L20 7",
  retry: "M3 12a9 9 0 1 0 3-6.7L3 8 M3 3v5h5",
  trash: "M4 7h16 M9 7V4h6v3 M6 7l1 13h10l1-13 M10 11v5 M14 11v5",
};

export function IconButton({ icon, label, onClick, disabled }: {
  icon: keyof typeof PATHS; label: string; onClick: () => void; disabled?: boolean;
}) {
  return (
    <button type="button" className="icon" title={label} aria-label={label} onClick={onClick} disabled={disabled}>
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2"
           strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d={PATHS[icon]} />
      </svg>
    </button>
  );
}
