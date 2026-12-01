import { MutationCache, QueryCache, QueryClient } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";
import { NetworkError } from "./client";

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

export const queryClient = new QueryClient({
  queryCache: new QueryCache({
    onError: (e) => e instanceof NetworkError && setNetworkDown(true),
    onSuccess: () => setNetworkDown(false),
  }),
  mutationCache: new MutationCache({
    onError: (e) => e instanceof NetworkError && setNetworkDown(true),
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
