import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { retryAfterNetworkError, useNetworkDown } from "../api/query-client";

const ToastContext = createContext<(message: string) => void>(() => undefined);
export const useToast = () => useContext(ToastContext);

/** A single toast slot (`app-toast`) mounted once at the root. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState<string | null>(null);
  const show = useCallback((m: string) => setMessage(m), []);
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => setMessage(null), 6000);
    return () => clearTimeout(t);
  }, [message]);
  return (
    <ToastContext.Provider value={show}>
      {children}
      {message && (
        <div data-testid="app-toast" role="status" className="fixed bottom-6 right-6 z-50 rounded-md bg-text px-4 py-3 text-sm text-white shadow-md">
          {message}
        </div>
      )}
    </ToastContext.Provider>
  );
}

export function NetworkErrorBanner({ down, onRetry }: { down: boolean; onRetry: () => void }) {
  if (!down) return null;
  return (
    <div data-testid="app-network-error" role="alert" className="mb-4 flex items-center justify-between gap-4 rounded-md border border-danger bg-surface px-4 py-3 text-danger">
      <span>Connection problem. Check your network and try again.</span>
      <button type="button" data-testid="app-network-retry-btn" className="btn-secondary" onClick={onRetry}>
        Retry
      </button>
    </div>
  );
}

/** Connected to the query cache: shown whenever the last request failed at the network level. */
export function ConnectedNetworkBanner() {
  return <NetworkErrorBanner down={useNetworkDown()} onRetry={retryAfterNetworkError} />;
}
