import Icon from './Icon';

interface ErrorStateProps {
  title?: string;
  message: string;
  onRetry?: () => void;
}

export default function ErrorState({ title = 'Something went wrong', message, onRetry }: ErrorStateProps) {
  return (
    <div className="card border-error/30 bg-error-container px-6 py-6" role="alert">
      <div className="flex items-start gap-3">
        <Icon name="error" className="mt-0.5 text-[22px] text-on-error-container" filled />
        <div>
          <h3 className="font-display text-base font-semibold text-on-error-container">{title}</h3>
          <p className="mt-1 text-sm text-on-error-container/90">{message}</p>
          {onRetry && (
            <button type="button" onClick={onRetry} className="btn-secondary mt-4">
              <Icon name="refresh" className="text-[18px]" />
              Try again
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
