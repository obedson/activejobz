export default function Spinner({ full = false, label = 'Loading' }: { full?: boolean; label?: string }) {
  const spinner = (
    <div className="flex items-center gap-3 text-on-surface-variant" role="status" aria-live="polite">
      <span
        aria-hidden="true"
        className="h-5 w-5 animate-spin rounded-full border-2 border-primary-fixed border-t-primary"
      />
      <span className="text-sm font-medium">{label}...</span>
    </div>
  );

  if (full) {
    return <div className="flex min-h-[40vh] items-center justify-center">{spinner}</div>;
  }
  return spinner;
}
