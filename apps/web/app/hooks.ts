import { useQuery } from "@tanstack/react-query";
import { api } from "./api/services";

/** True while any cycle is in Decision Processing: setup/preload edits are locked (Q-019). */
export function useEditLocked(): boolean {
  const q = useQuery({
    queryKey: ["secretary", "edit-lock"],
    queryFn: ({ signal }) => api.cycles.list(1, signal),
    refetchInterval: (query) => (query.state.data?.items.some((c) => c.status === "decision_processing") ? 3000 : false),
    staleTime: 0,
  });
  return !!q.data?.items.some((c) => c.status === "decision_processing");
}
