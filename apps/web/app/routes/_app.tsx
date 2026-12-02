import { Navigate, Outlet, useLocation } from "react-router";
import { AppShell } from "../components/AppShell";
import { NoPermission, RetryButton } from "../components/ui";
import { ConnectedNetworkBanner } from "../components/Feedback";
import { ApiError } from "../api/client";
import { useSession } from "../auth/use-session";

/** Authenticated layout: redirect to Sign In without a session; wrong-role areas render No Permission. */
export default function AppLayout() {
  const { user, loading, signedOut, error } = useSession();
  const { pathname } = useLocation();
  if (loading) return <p className="p-6 text-muted">Loading…</p>;
  if (signedOut) return <Navigate to="/sign-in" replace />;
  if (error || !user) {
    return <div className="mx-auto mt-8 max-w-xl px-4"><ConnectedNetworkBanner /><p className="field-error">{error?.message ?? "Could not load your session."}</p>{error instanceof ApiError && error.status >= 500 && <RetryButton />}</div>;
  }
  const area = pathname.startsWith("/secretary") ? "secretary" : pathname.startsWith("/student") ? "student" : null;
  const allowed = area === null || area === user.role;
  return <AppShell user={user}>{allowed ? <Outlet /> : <NoPermission role={user.role} />}</AppShell>;
}
