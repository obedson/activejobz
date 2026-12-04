interface ErrorStateProps {
  title?: string;
  message: string;
  onRetry?: () => void;
}

export default function ErrorState({ title = 'Something went wrong', message, onRetry }: ErrorStateProps) {
  return (
    <div className="card border-rose-200 bg-rose-50 px-6 py-8" role="alert">
      <h3 className="text-base font-semibold text-rose-800">{title}</h3>
      <p className="mt-1 text-sm text-rose-700">{message}</p>
      {onRetry && (
        <button type="button" onClick={onRetry} className="btn-secondary mt-4">Try again</button>
      )}
    </div>
  );
}