import { MutationCache, QueryCache, QueryClient } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";
import { ApiError, NetworkError } from "./client";

/** Whether the last failed request was a network failure (drives the shell's banner, AC-070). */
let networkDown = false;
const listeners = new Set<() => void>();
const setNetworkDown = (v: boolean) => {
  if (networkDown !== v) {
    networkDown = v;
    listeners.forEach((l) => l());
  }
};
export const useNetworkDown = () => useSyncExternalStore((cb) => (listeners.add(cb), () => listeners.delete(cb)), () => networkDown, () => false);

/** A 401 from any request other than /me means the session ended: re-ask /me so the shell goes to Sign In. */
function sessionEnded(e: unknown, queryKey?: readonly unknown[]) {
  if (e instanceof ApiError && e.status === 401 && queryKey?.[0] !== ME_KEY[0]) void queryClient.invalidateQueries({ queryKey: ME_KEY });
}

export const queryClient = new QueryClient({
  queryCache: new QueryCache({
    onError: (e, q) => {
      if (e instanceof NetworkError) setNetworkDown(true);
      sessionEnded(e, q.queryKey);
    },
    onSuccess: () => setNetworkDown(false),
  }),
  mutationCache: new MutationCache({
    onError: (e) => {
      if (e instanceof NetworkError) setNetworkDown(true);
      sessionEnded(e);
    },
    onSuccess: () => setNetworkDown(false),
  }),
  defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false, staleTime: 5_000 } },
});

export function retryAfterNetworkError() {
  setNetworkDown(false);
  void queryClient.invalidateQueries();
}

export const ME_KEY = ["me"] as const;

/** Sign-in, sign-out and account switches share this: everything fetched as the previous identity is dropped. */
export async function switchSessionUser(user: import("./services").User | null) {
  await queryClient.cancelQueries({ queryKey: ME_KEY });
  queryClient.removeQueries({ predicate: (q) => q.queryKey[0] !== ME_KEY[0] });
  if (user) queryClient.setQueryData(ME_KEY, { user });
  else queryClient.removeQueries({ queryKey: ME_KEY });
}
