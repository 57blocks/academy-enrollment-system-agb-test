import { useQuery } from "@tanstack/react-query";
import { api, type Role } from "../api/services";
import { ApiError } from "../api/client";
import { ME_KEY } from "../api/query-client";

export const landingFor = (role: Role) => (role === "secretary" ? "/secretary/cycles" : "/student/offerings");

export function useSession() {
  const q = useQuery({ queryKey: ME_KEY, queryFn: ({ signal }) => api.auth.me(signal), staleTime: Infinity });
  const signedOut = q.error instanceof ApiError && q.error.status === 401;
  return {
    // A failed refetch keeps the previous data; a 401 means that user is no longer signed in.
    user: signedOut ? undefined : q.data?.user,
    loading: q.isPending,
    signedOut,
    error: q.error && !(q.error instanceof ApiError && q.error.status === 401) ? q.error : null,
    refetch: q.refetch,
  };
}
