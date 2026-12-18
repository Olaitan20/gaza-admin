"use client";
import { visitor } from "@/lib/site";
import { useEffect, useState, type FormEvent } from "react";
import {
  ArrowUpRight,
  ArrowRight,
  CalendarCheck2,
  Eye,
  EyeOff,
  Images,
  LockKeyhole,
  LogOut,
} from "lucide-react";
import { api, ErrorText, issue } from "./common";
import Reservations from "./Reservations";
import Content from "./Content";

const logo = <img className="d-logo" src="/brand/logo2.png" alt="Gaza Lagos" />;

export default function Admin({
  authenticated,
  configured,
}: {
  authenticated: boolean;
  configured: boolean;
}) {
  const [active, setActive] = useState<"desk" | "content">("desk");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    function onPage(e: PageTransitionEvent) {
      if (e.persisted) window.location.reload();
    }
    window.addEventListener("pageshow", onPage);
    return () => window.removeEventListener("pageshow", onPage);
  }, []);
  async function session(e?: FormEvent<HTMLFormElement>) {
    e?.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await api(
        "session",
        e ? "POST" : "DELETE",
        e ? Object.fromEntries(new FormData(e.currentTarget)) : undefined,
      );
      window.location.replace(e ? "/" : "/login");
    } catch (err) {
      setError(issue(err));
      setBusy(false);
    }
  }
  if (!authenticated)
    return (
      <main className="desk d-login">
        <div className="d-sign">
          {logo}
          <h1>Staff sign in</h1>
          {configured ? (
            <form onSubmit={session} className="d-form">
              <label>
                Staff email
                <input
                  type="email"
                  name="email"
                  required
                  autoComplete="username"
                  placeholder="Enter email address"
                />
              </label>
              <label>
                Password
                <span className="d-password">
                  <LockKeyhole size={18} />
                  <input
                    required
                    type={visible ? "text" : "password"}
                    name="password"
                    placeholder="Enter password"
                    autoComplete="current-password"
                  />
                  <button
                    type="button"
                    aria-label={visible ? "Hide password" : "Show password"}
                    className="d-icon"
                    onClick={() => setVisible(!visible)}
                  >
                    {visible ? <EyeOff /> : <Eye />}
                  </button>
                </span>
              </label>
              <ErrorText message={error} />
              <button className="d-button primary" disabled={busy}>
                {busy ? "Signing in…" : "Sign in"} <ArrowRight size={18} />
              </button>
            </form>
          ) : (
            <p>
              Add the Supabase URL and publishable key to <code>.env.local</code>, then restart the
              admin app.
            </p>
          )}
        </div>
      </main>
    );
  return (
    <div className="desk">
      <header className="d-top">
        <div className="d-width d-top-inner">
          {logo}
          <nav aria-label="Administration">
            <button aria-pressed={active === "desk"} onClick={() => setActive("desk")}>
              <CalendarCheck2 />
              Reservations
            </button>
            <button aria-pressed={active === "content"} onClick={() => setActive("content")}>
              <Images />
              Site content
            </button>
          </nav>
          <div className="d-links">
            <a href={visitor("/")} target="_blank" rel="noopener">
              View site <ArrowUpRight size={16} />
            </a>
            <button
              aria-label="Sign out"
              title="Sign out"
              onClick={() => session()}
              disabled={busy}
            >
              <LogOut size={17} />
              <span>Sign out</span>
            </button>
          </div>
        </div>
      </header>
      <main className="d-width d-page">
        <ErrorText message={error} />
        {active === "desk" ? <Reservations /> : <Content />}
      </main>
    </div>
  );
}
