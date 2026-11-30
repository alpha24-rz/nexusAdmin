"use client";

import React, { useState } from "react";
import { ArrowRight, CheckCircle2, ShieldCheck } from "lucide-react";
import { useNexus } from "@/components/providers/NexusProvider";
import { Button, Card, RoleBadge } from "@/components/ui/Primitives";

export default function LoginPage() {
  const { demoPersonas, demoLoginEnabled, signIn } = useNexus();
  const [email, setEmail] = useState("elena@nexusadmin.io");
  const [password, setPassword] = useState("nexus-demo-2026");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    const res = await signIn({ email, password });
    setSubmitting(false);
    if (!res.ok) {
      setError(res.error || "Sign in failed.");
    }
  };

  const handlePersonaLogin = async (userId: string) => {
    setError(null);
    setSubmitting(true);
    const res = await signIn({ userId });
    setSubmitting(false);
    if (!res.ok) {
      setError(res.error || "Sign in failed.");
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-canvas lg:flex-row">
      {/* Left Charcoal Slate Panel */}
      <div className="flex flex-col justify-between bg-rail p-8 text-rail-ink lg:w-[46%] lg:p-12">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-md bg-brand text-white">
              <svg
                viewBox="0 0 24 24"
                className="h-5 w-5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                aria-hidden="true"
              >
                <path d="M4 17V7l8 10V7" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M16 7l4 5-4 5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>
            <div>
              <div className="text-base font-semibold tracking-tight text-rail-ink">
                NexusAdmin
              </div>
              <div className="text-xs text-rail-muted">SaaS Control Plane</div>
            </div>
          </div>

          <h1 className="mt-10 text-3xl font-semibold tracking-tight text-rail-ink sm:text-4xl">
            Revenue Intelligence &amp; Zero-Trust RBAC in one workspace.
          </h1>
          <p className="mt-4 max-w-md text-sm leading-relaxed text-rail-muted">
            Monitor MRR velocity, triage renewal risks, and enforce live server-verified
            entitlements across every executive, analyst, and operations lead.
          </p>

          <div className="mt-8 space-y-3">
            {[
              "scrypt password hashing + HMAC-SHA256 signed HTTP-only sessions",
              "4 roles × 16 permissions enforced across PostgreSQL API routes and UI",
              "Server-verified Super Admin View As impersonation with full audit attribution",
              "Immutable ACID audit ledger capturing mutations, exports, and 403 denials",
            ].map((item) => (
              <div key={item} className="flex items-center gap-2.5 text-sm text-rail-ink/90">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-rail-pos" aria-hidden="true" />
                <span>{item}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-10 grid grid-cols-3 gap-4 border-t border-rail-line pt-6">
          <div>
            <div className="font-mono text-lg font-semibold text-rail-ink tabular-nums">
              $5.79M
            </div>
            <div className="text-xs text-rail-muted">Demo ARR</div>
          </div>
          <div>
            <div className="font-mono text-lg font-semibold text-rail-pos tabular-nums">
              118.4%
            </div>
            <div className="text-xs text-rail-muted">Net Retention</div>
          </div>
          <div>
            <div className="font-mono text-lg font-semibold text-rail-ink tabular-nums">
              16
            </div>
            <div className="text-xs text-rail-muted">RBAC Policies</div>
          </div>
        </div>
      </div>

      {/* Right Sign-In Surface */}
      <div className="flex flex-1 items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md space-y-6">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight text-ink">
              Sign in to NexusAdmin
            </h2>
            <p className="mt-1 text-sm text-ink-secondary">
              {demoLoginEnabled
                ? "Authenticate with your workspace email and password, or select a local demo account."
                : "Authenticate with your verified workspace email and password."}
            </p>
          </div>

          <Card className="p-5">
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="email" className="block text-xs font-semibold text-ink-secondary">
                  Work Email
                </label>
                <input
                  id="email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1.5 h-10 w-full rounded-md border border-line-strong bg-canvas px-3 text-sm text-ink"
                  placeholder="elena@nexusadmin.io"
                />
              </div>

              <div>
                <label htmlFor="password" className="block text-xs font-semibold text-ink-secondary">
                  Password
                </label>
                <input
                  id="password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1.5 h-10 w-full rounded-md border border-line-strong bg-canvas px-3 text-sm text-ink"
                  placeholder="Enter your password"
                />
              </div>

              {error && (
                <div
                  role="alert"
                  className="rounded-md border border-danger-line bg-danger-bg px-3 py-2 text-xs text-danger"
                >
                  {error}
                </div>
              )}

              <Button type="submit" disabled={submitting} className="w-full" size="lg">
                {submitting ? "Authenticating..." : "Sign In to Workspace"}
                <ArrowRight className="h-4 w-4" />
              </Button>
            </form>
          </Card>

          {demoLoginEnabled && demoPersonas.length > 0 && (
            <div>
              <div className="mb-2.5 flex items-center justify-between text-xs text-ink-secondary">
                <span className="flex items-center gap-1.5 font-semibold text-ink">
                  <ShieldCheck className="h-3.5 w-3.5 text-brand-ink" />
                  Local Demo Accounts
                </span>
                <span className="font-mono text-ink-muted">pw: nexus-demo-2026</span>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {demoPersonas.map((persona) => (
                  <button
                    key={persona.id}
                    type="button"
                    disabled={submitting}
                    onClick={() => handlePersonaLogin(persona.id)}
                    className="flex items-center gap-2.5 rounded-lg border border-line bg-surface p-3 text-left transition-colors hover:border-brand hover:bg-elevated/60 cursor-pointer"
                  >
                    <div
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white"
                      style={{ backgroundColor: persona.avatarColor }}
                    >
                      {persona.avatarInitials}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-semibold text-ink">
                        {persona.name}
                      </div>
                      <div className="mt-1">
                        <RoleBadge role={persona.role} size="xs" />
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
