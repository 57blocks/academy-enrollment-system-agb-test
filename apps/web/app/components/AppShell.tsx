import { useState } from "react";
import { Link, NavLink, useNavigate } from "react-router";
import { api, type User } from "../api/services";
import { switchSessionUser } from "../api/query-client";
import { landingFor } from "../auth/use-session";
import { ConnectedNetworkBanner } from "./Feedback";

const NAV: Record<User["role"], { to: string; label: string }[]> = {
  student: [
    { to: "/student/offerings", label: "Available Offerings" },
    { to: "/student/applications", label: "My Applications & Results" },
    { to: "/student/academic-data", label: "My Academic Data" },
  ],
  secretary: [
    { to: "/secretary/cycles", label: "Cycle Management Dashboard" },
    { to: "/secretary/disciplines", label: "Disciplines" },
    { to: "/secretary/offerings", label: "Offerings" },
    { to: "/secretary/students", label: "Student Academic Data" },
    { to: "/secretary/results", label: "Results" },
    { to: "/secretary/audit-log", label: "Audit Log" },
  ],
};

export function AppShell({ user, children }: { user: User; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const signOut = async () => {
    await api.auth.logout().catch(() => undefined);
    await switchSessionUser(null);
    navigate("/sign-in", { replace: true });
  };
  return (
    <div className="min-h-screen">
      <header data-testid="app-header" className="border-b border-border bg-surface">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-4 px-4 py-3">
          <Link to={landingFor(user.role)} className="text-lg font-semibold">Course Enrollment</Link>
          <button type="button" data-testid="app-mobile-menu-btn" className="btn-secondary md:hidden" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
            Menu
          </button>
          <nav data-testid="app-nav" aria-label="Main" className={`${open ? "flex" : "hidden"} w-full flex-col gap-2 md:flex md:w-auto md:flex-row md:gap-4`}>
            {NAV[user.role].map((item) => (
              <NavLink key={item.to} to={item.to} onClick={() => setOpen(false)} className={({ isActive }) => (isActive ? "font-semibold text-primary" : "text-text hover:text-primary")}>
                {item.label}
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-3">
            <span data-testid="app-user-name">{user.name}</span>
            <button type="button" data-testid="app-sign-out-btn" className="btn-secondary" onClick={signOut}>Sign out</button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6">
        <ConnectedNetworkBanner />
        {children}
      </main>
    </div>
  );
}
