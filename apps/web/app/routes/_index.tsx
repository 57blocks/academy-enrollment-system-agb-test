import { Navigate } from "react-router";
import { landingFor, useSession } from "../auth/use-session";

export default function Index() {
  const { user, loading, signedOut } = useSession();
  if (loading) return <p className="p-6 text-muted">Loading…</p>;
  if (signedOut || !user) return <Navigate to="/sign-in" replace />;
  return <Navigate to={landingFor(user.role)} replace />;
}
