"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { FormEvent, ReactNode, useEffect, useMemo, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { createBrowserSupabaseClient } from "@/lib/supabase";

const NAV = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/menu", label: "Menu" },
  { href: "/admin/tables", label: "Tables" },
  { href: "/admin/orders", label: "Orders" },
];

export function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const supabase = useMemo(() => createBrowserSupabaseClient(), []);
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  useEffect(() => {
    let cancelled = false;

    void supabase.auth.getSession().then(({ data }) => {
      if (!cancelled) {
        setSession(data.session);
        setAuthReady(true);
      }
    });

    const { data } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
    });

    return () => {
      cancelled = true;
      data.subscription.unsubscribe();
    };
  }, [supabase]);

  async function handleSignIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSigningIn(true);
    setAuthError(null);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setSigningIn(false);
    if (error) {
      setAuthError(error.message);
    }
  }

  if (!authReady) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-background text-olive">
        Checking staff session…
      </main>
    );
  }

  if (!session) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-background px-6">
        <form
          onSubmit={(event) => void handleSignIn(event)}
          className="w-full max-w-md rounded-3xl border border-line bg-card p-6"
        >
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-accent">
            DineScan Admin
          </p>
          <h1 className="mt-3 text-3xl font-semibold text-olive">Staff sign-in</h1>
          <p className="mt-2 text-muted">
            Sign in with the same staff account used by the kitchen.
          </p>
          <label className="mt-6 block text-sm text-muted">
            Email
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="mt-1 w-full rounded-xl border border-line bg-background px-3 py-3 text-foreground"
              required
            />
          </label>
          <label className="mt-4 block text-sm text-muted">
            Password
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="mt-1 w-full rounded-xl border border-line bg-background px-3 py-3 text-foreground"
              required
            />
          </label>
          {authError ? (
            <p className="mt-4 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">
              {authError}
            </p>
          ) : null}
          <button
            type="submit"
            disabled={signingIn}
            className="mt-6 w-full rounded-2xl bg-olive px-4 py-3 font-semibold text-white disabled:opacity-60"
          >
            {signingIn ? "Signing in…" : "Sign in"}
          </button>
        </form>
      </main>
    );
  }

  return (
    <div className="min-h-screen bg-background md:grid md:grid-cols-[240px_1fr]">
      <aside className="border-b border-line bg-olive px-4 py-5 text-white md:border-b-0 md:border-r">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-amber-200">
          DineScan
        </p>
        <h1 className="mt-2 text-2xl font-semibold">Admin</h1>
        <nav className="mt-6 flex gap-2 overflow-x-auto md:flex-col">
          {NAV.map((item) => {
            const active =
              item.href === "/admin"
                ? pathname === "/admin"
                : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`rounded-xl px-3 py-2 text-sm font-medium ${
                  active ? "bg-white text-olive" : "text-white/85 hover:bg-white/10"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
        <button
          type="button"
          onClick={() => void supabase.auth.signOut()}
          className="mt-6 rounded-xl border border-white/30 px-3 py-2 text-sm"
        >
          Sign out
        </button>
      </aside>
      <div className="px-4 py-6 md:px-8">{children}</div>
    </div>
  );
}
