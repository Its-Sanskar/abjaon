import React from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';

interface QueryErrorBannerProps {
  message?: string;
  onRetry?: () => void;
  className?: string;
}

/**
 * Consistent inline error & retry banner for failed React Query loads.
 */
export const QueryErrorBanner: React.FC<QueryErrorBannerProps> = ({
  message = 'Unable to load latest data. Please check your connection and try again.',
  onRetry,
  className = '',
}) => {
  return (
    <div
      className={`rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-rose-800 ${className}`}
    >
      <div className="flex items-center gap-2.5 font-medium">
        <AlertCircle className="w-4 h-4 text-rose-600 flex-shrink-0" />
        <span>{message}</span>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-rose-200 text-rose-700 hover:bg-rose-100 font-semibold transition cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Retry</span>
        </button>
      )}
    </div>
  );
};
