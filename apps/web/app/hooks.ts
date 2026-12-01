import { useQuery } from "@tanstack/react-query";
import { api, type Cycle } from "./api/services";
import type { Page } from "./api/client";

/** Walks every page of cycles: the list is ordered by period, so a processing cycle can be on any page. */
export async function anyCycleProcessing(list: (page: number) => Promise<Page<Cycle>>): Promise<boolean> {
  for (let page = 1; ; page++) {
    const res = await list(page);
    if (res.items.some((c) => c.status === "decision_processing")) return true;
    if (res.items.length === 0 || page * res.pageSize >= res.total) return false;
  }
}

/** True while any cycle is in Decision Processing: setup/preload edits are locked (Q-019). */
export function useEditLocked(): boolean {
  const q = useQuery({
    queryKey: ["secretary", "edit-lock"],
    queryFn: ({ signal }) => anyCycleProcessing((page) => api.cycles.list(page, signal)),
    refetchInterval: (query) => (query.state.data ? 3000 : false),
    staleTime: 0,
  });
  return !!q.data;
}
