"use client";

import React, { useEffect, useRef } from "react";
import Link from "next/link";
import {
  ArrowDownRight,
  ArrowLeft,
  ArrowUpRight,
  Lock,
  ShieldAlert,
  X,
} from "lucide-react";
import { ALL_PERMISSIONS } from "@/lib/rbac";
import { cn } from "@/lib/utils";
import { useNexus } from "@/components/providers/NexusProvider";
import type { Permission, RoleId } from "@/types/nexus";

export function Card({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "rounded-sm border border-line bg-surface",
        className
      )}
    >
      {children}
    </div>
  );
}

export function Button({
  variant = "primary",
  size = "md",
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md" | "lg";
}) {
  const variants = {
    primary:
      "bg-brand text-white hover:bg-brand-hover border border-transparent",
    secondary:
      "bg-surface text-ink hover:bg-elevated border border-line-strong",
    ghost:
      "bg-transparent text-ink-secondary hover:text-ink hover:bg-elevated border border-transparent",
    danger:
      "bg-danger-bg text-danger hover:opacity-90 border border-danger-line",
  };
  const sizes = {
    sm: "min-h-9 px-3 text-xs gap-1.5 rounded-sm",
    md: "min-h-9 px-3.5 text-sm gap-2 rounded-sm",
    lg: "min-h-10 px-4 text-sm gap-2 rounded-sm",
  };

  return (
    <button
      {...props}
      className={cn(
        "inline-flex items-center justify-center font-medium transition-colors duration-150 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed",
        variants[variant],
        sizes[size],
        className
      )}
    />
  );
}

export function SegmentedControl<T extends string>({
  value,
  options,
  onChange,
  ariaLabel,
  className,
}: {
  value: T;
  options: { id: T; label: string }[];
  onChange: (next: T) => void;
  ariaLabel: string;
  className?: string;
}) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={cn(
        "inline-flex items-center rounded-sm border border-line-strong bg-elevated/75 p-0.5 text-xs",
        className
      )}
    >
      {options.map((opt) => {
        const active = value === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(opt.id)}
            className={cn(
              "min-h-8 rounded-xs px-2.5 py-1 font-medium whitespace-nowrap transition-colors duration-150 cursor-pointer",
              active
                ? "bg-brand text-white"
                : "text-ink-secondary hover:text-ink"
            )}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

export function RoleBadge({
  role,
  size = "sm",
  onDark = false,
}: {
  role: RoleId;
  size?: "xs" | "sm";
  onDark?: boolean;
}) {
  const styles: Record<RoleId, { label: string; cls: string; darkCls: string }> = {
    super_admin: {
      label: "Super Admin",
      cls: "bg-info-bg text-info border-info-line",
      darkCls: "bg-[#25364d] text-[#c7d7e8] border-[#4f6885]",
    },
    admin: {
      label: "Org Admin",
      cls: "bg-pos-bg text-pos border-pos-line",
      darkCls: "bg-[#203833] text-[#b4d4ca] border-[#466e64]",
    },
    analyst: {
      label: "Growth Analyst",
      cls: "bg-warn-bg text-warn border-warn-line",
      darkCls: "bg-[#382d1f] text-[#e0c8a4] border-[#786142]",
    },
    viewer: {
      label: "Executive Viewer",
      cls: "bg-neutral-bg text-neutral border-neutral-line",
      darkCls: "bg-[#29313d] text-[#cfd6df] border-[#525d6d]",
    },
  };

  const config = styles[role];
  return (
    <span
      className={cn(
        "inline-flex items-center rounded border font-medium whitespace-nowrap",
        size === "xs" ? "px-2 py-0.5 text-xs" : "px-2.5 py-0.5 text-xs",
        onDark ? config.darkCls : config.cls
      )}
    >
      {config.label}
    </span>
  );
}

export function StatusPill({
  status,
}: {
  status:
    | "active"
    | "invited"
    | "suspended"
    | "paid"
    | "open"
    | "void"
    | "revoked"
    | "expanding"
    | "stable"
    | "at_risk";
}) {
  const map: Record<string, { label: string; dot: string; cls: string }> = {
    active: { label: "Active", dot: "bg-pos", cls: "bg-pos-bg text-pos border-pos-line" },
    paid: { label: "Paid", dot: "bg-pos", cls: "bg-pos-bg text-pos border-pos-line" },
    expanding: { label: "Expanding", dot: "bg-pos", cls: "bg-pos-bg text-pos border-pos-line" },
    invited: { label: "Invited", dot: "bg-warn", cls: "bg-warn-bg text-warn border-warn-line" },
    open: { label: "Open", dot: "bg-warn", cls: "bg-warn-bg text-warn border-warn-line" },
    stable: { label: "Stable", dot: "bg-info", cls: "bg-info-bg text-info border-info-line" },
    suspended: { label: "Suspended", dot: "bg-danger", cls: "bg-danger-bg text-danger border-danger-line" },
    revoked: { label: "Revoked", dot: "bg-danger", cls: "bg-danger-bg text-danger border-danger-line" },
    void: { label: "Void", dot: "bg-neutral", cls: "bg-neutral-bg text-neutral border-neutral-line" },
    at_risk: { label: "At Risk", dot: "bg-danger", cls: "bg-danger-bg text-danger border-danger-line" },
  };
  const cfg = map[status] ?? map.stable;

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded border px-2 py-0.5 text-xs font-medium whitespace-nowrap",
        cfg.cls
      )}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", cfg.dot)} aria-hidden="true" />
      {cfg.label}
    </span>
  );
}

export function StatDelta({
  value,
  suffix = "%",
  invert = false,
}: {
  value: number;
  suffix?: string;
  invert?: boolean;
}) {
  const isPositive = invert ? value <= 0 : value >= 0;
  const Icon = value >= 0 ? ArrowUpRight : ArrowDownRight;

  return (
    <span
      className={cn(
        "inline-flex items-center gap-0.5 rounded border px-1.5 py-0.5 font-mono text-xs font-medium tabular-nums whitespace-nowrap",
        isPositive
          ? "bg-pos-bg text-pos border-pos-line"
          : "bg-danger-bg text-danger border-danger-line"
      )}
    >
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      {value > 0 ? "+" : ""}
      {value}
      {suffix}
    </span>
  );
}

export function AccessDeniedCard({
  permission,
  title = "Access Restricted by Workspace Policy",
  description,
}: {
  permission: Permission;
  title?: string;
  description?: string;
}) {
  const { user, roles, canImpersonate } = useNexus();
  const permMeta = ALL_PERMISSIONS.find((p) => p.id === permission);
  const roleLabel = user ? roles?.[user.role]?.name ?? user.role : "Guest";

  return (
    <Card className="mx-auto my-8 max-w-xl p-8">
      <div className="flex items-start gap-4">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md border border-danger-line bg-danger-bg text-danger">
          <ShieldAlert className="h-5 w-5" aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-semibold text-ink">{title}</h2>
          <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
            {description ||
              (canImpersonate
                ? `The viewed role (${roleLabel}) does not include the "${permMeta?.label ?? permission}" entitlement. Exit View As mode in the top banner to restore your Super Admin permissions.`
                : `Your active role (${roleLabel}) does not include the "${permMeta?.label ?? permission}" entitlement. Contact a Super Admin to request elevated workspace access.`)}
          </p>

          <div className="mt-4 flex flex-wrap items-center gap-2 rounded-md border border-line bg-elevated/60 px-3 py-2 text-xs text-ink-secondary">
            <Lock className="h-3.5 w-3.5 text-danger" aria-hidden="true" />
            <span>Required entitlement:</span>
            <span className="font-semibold text-ink">
              {permMeta?.label ?? permission}
            </span>
            <code className="rounded bg-surface px-1.5 py-0.5 font-mono text-xs text-ink-muted">
              {permission}
            </code>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-2.5">
            <Link
              href="/"
              className="inline-flex min-h-9 items-center gap-1.5 rounded-md border border-line-strong bg-surface px-3.5 text-xs font-medium text-ink transition-colors hover:bg-elevated"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Overview
            </Link>
            <Link
              href="/analytics"
              className="inline-flex min-h-9 items-center rounded-md px-3 text-xs font-medium text-brand-ink hover:bg-elevated"
            >
              View Revenue &amp; Cohorts
            </Link>
          </div>
        </div>
      </div>
    </Card>
  );
}

export function SlideOver({
  open,
  onClose,
  title,
  subtitle,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, open]);

  if (!open) return null;

  return (
    <div
      className="nexus-backdrop-enter fixed inset-0 z-50 flex justify-end bg-black/45"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div
        className="nexus-drawer-enter flex h-full w-full max-w-md flex-col border-l border-line-strong bg-surface shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
          <div className="min-w-0">
            <h2 className="truncate text-base font-semibold text-ink text-balance">{title}</h2>
            {subtitle && (
              <p className="mt-0.5 text-xs text-ink-secondary text-pretty">{subtitle}</p>
            )}
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close detail panel"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-sm text-ink-secondary hover:bg-elevated hover:text-ink cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-5">{children}</div>
      </div>
    </div>
  );
}

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight text-ink text-balance">{title}</h1>
        <p className="mt-1 text-sm text-ink-secondary text-pretty">{subtitle}</p>
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-2">{actions}</div>
      )}
    </div>
  );
}

export function SkeletonCard({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "animate-pulse rounded-lg border border-line bg-surface/80",
        className
      )}
    />
  );
}

export function SkeletonBlock({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn("animate-pulse rounded-md bg-elevated", className)}
    />
  );
}
