import { useState } from "react";
import { Navigate, useNavigate } from "react-router";
import { api } from "../api/services";
import { switchSessionUser } from "../api/query-client";
import { ConnectedNetworkBanner } from "../components/Feedback";
import { errorMessage } from "../api/client";
import { landingFor, useSession } from "../auth/use-session";

export default function SignIn() {
  const navigate = useNavigate();
  const { user } = useSession();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (user) return <Navigate to={landingFor(user.role)} replace />;

  // Uncontrolled inputs: the form reads its own values on submit.
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    try {
      const { user } = await api.auth.login(String(form.get("email") ?? ""), String(form.get("password") ?? ""));
      await switchSessionUser(user);
      navigate(landingFor(user.role), { replace: true });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto mt-16 max-w-sm px-4">
      <ConnectedNetworkBanner />
      <form onSubmit={submit} className="card flex flex-col gap-4" noValidate>
        <h1>Sign in</h1>
        <label className="flex flex-col gap-1">
          Email
          <input data-testid="sign-in-email-input" name="email" type="email" autoComplete="username" className="field" />
        </label>
        <label className="flex flex-col gap-1">
          Password
          <input data-testid="sign-in-password-input" name="password" type="password" autoComplete="current-password" className="field" />
        </label>
        {error && <p data-testid="sign-in-error" role="alert" className="field-error">{error}</p>}
        <button type="submit" data-testid="sign-in-sign-in-btn" className="btn-primary" disabled={busy}>
          {busy ? "Signing in…" : "Sign in"}
        </button>
      </form>
    </div>
  );
}
