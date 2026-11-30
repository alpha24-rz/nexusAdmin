"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useRouter } from "next/navigation";
import { hasPermission } from "@/lib/rbac";
import type {
  Permission,
  RoleDefinition,
  RoleId,
  SessionActor,
  SessionUser,
} from "@/types/nexus";

export interface DemoPersona {
  id: string;
  name: string;
  email: string;
  role: RoleId;
  roleName: string;
  title: string;
  avatarInitials: string;
  avatarColor: string;
  permissionCount: number;
}

export interface LiveAlert {
  id: string;
  title: string;
  detail: string;
  severity: "danger" | "warning" | "info";
  href: string;
  accountId?: string;
  meta: string;
}

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  variant: "success" | "error" | "info" | "warning";
}

interface NexusContextValue {
  user: SessionUser | null;
  personas: DemoPersona[];
  demoPersonas: DemoPersona[];
  demoLoginEnabled: boolean;
  roles: Record<RoleId, RoleDefinition> | null;
  alerts: LiveAlert[];
  loading: boolean;
  switchingRole: boolean;
  canImpersonate: boolean;
  isSimulating: boolean;
  simulatedFrom: SessionActor | null;
  theme: "dark" | "light";
  toggleTheme: () => void;
  can: (permission: Permission) => boolean;
  refreshSession: () => Promise<void>;
  switchRole: (roleOrUserId: { role?: RoleId; userId?: string }) => Promise<void>;
  revertSimulation: () => Promise<void>;
  signIn: (payload: {
    email?: string;
    userId?: string;
    password?: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  signOut: () => Promise<void>;
  toast: (item: Omit<ToastItem, "id">) => void;
  toasts: ToastItem[];
  dismissToast: (id: string) => void;
  pauseToast: (id: string) => void;
  resumeToast: (id: string) => void;
  commandOpen: boolean;
  setCommandOpen: React.Dispatch<React.SetStateAction<boolean>>;
}

const NexusContext = createContext<NexusContextValue | null>(null);
const THEME_EVENT = "nexus-theme-change";

function subscribeTheme(onStoreChange: () => void) {
  window.addEventListener(THEME_EVENT, onStoreChange);
  window.addEventListener("storage", onStoreChange);
  return () => {
    window.removeEventListener(THEME_EVENT, onStoreChange);
    window.removeEventListener("storage", onStoreChange);
  };
}

function getClientTheme(): "dark" | "light" {
  try {
    return localStorage.getItem("nexus_theme") === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

function getServerTheme(): "dark" | "light" {
  return "light";
}

export function NexusProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [user, setUser] = useState<SessionUser | null>(null);
  const [personas, setPersonas] = useState<DemoPersona[]>([]);
  const [demoPersonas, setDemoPersonas] = useState<DemoPersona[]>([]);
  const [demoLoginEnabled, setDemoLoginEnabled] = useState(false);
  const [roles, setRoles] = useState<Record<RoleId, RoleDefinition> | null>(null);
  const [alerts, setAlerts] = useState<LiveAlert[]>([]);
  const [loading, setLoading] = useState(true);
  const [switchingRole, setSwitchingRole] = useState(false);
  const theme = useSyncExternalStore(subscribeTheme, getClientTheme, getServerTheme);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [commandOpen, setCommandOpen] = useState(false);
  const toastTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  const dismissToast = useCallback((id: string) => {
    const existing = toastTimersRef.current.get(id);
    if (existing) {
      clearTimeout(existing);
      toastTimersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const scheduleToastDismiss = useCallback(
    (id: string, ms = 5000) => {
      const existing = toastTimersRef.current.get(id);
      if (existing) clearTimeout(existing);
      const timer = setTimeout(() => {
        toastTimersRef.current.delete(id);
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, ms);
      toastTimersRef.current.set(id, timer);
    },
    []
  );

  const pauseToast = useCallback((id: string) => {
    const existing = toastTimersRef.current.get(id);
    if (existing) {
      clearTimeout(existing);
      toastTimersRef.current.delete(id);
    }
  }, []);

  const resumeToast = useCallback(
    (id: string) => {
      scheduleToastDismiss(id, 3000);
    },
    [scheduleToastDismiss]
  );

  const toast = useCallback(
    (item: Omit<ToastItem, "id">) => {
      const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { ...item, id }]);
      scheduleToastDismiss(
        id,
        item.variant === "error" || item.variant === "warning" ? 6500 : 4500
      );
    },
    [scheduleToastDismiss]
  );

  const refreshSession = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/session", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setUser(data.user ?? null);
      setPersonas(data.personas ?? []);
      setDemoPersonas(data.demoPersonas ?? []);
      setDemoLoginEnabled(Boolean(data.demoLoginEnabled));
      setRoles(data.roles ?? null);
      setAlerts(data.alerts ?? []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshSession();
  }, [refreshSession]);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);

  const toggleTheme = useCallback(() => {
    const next = getClientTheme() === "dark" ? "light" : "dark";
    try {
      localStorage.setItem("nexus_theme", next);
    } catch {
      // Ignore storage quota / private-browsing errors
    }
    document.documentElement.setAttribute("data-theme", next);
    window.dispatchEvent(new Event(THEME_EVENT));
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandOpen((open) => !open);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const switchRole = useCallback(
    async (payload: { role?: RoleId; userId?: string }) => {
      setSwitchingRole(true);
      try {
        const res = await fetch("/api/auth/switch", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok) {
          toast({
            title: "View As blocked",
            description: data.error || "Only a Super Admin can impersonate roles.",
            variant: "error",
          });
          return;
        }

        await refreshSession();
        const roleLabel = data.roles?.[data.user.role]?.name ?? data.user.role;
        toast({
          title: data.user.impersonatedBy
            ? `Viewing as ${roleLabel}`
            : `Returned to ${roleLabel}`,
          description: `${data.user.name} (${data.user.permissions.length}/16 entitlements active).`,
          variant: data.user.impersonatedBy ? "info" : "success",
        });
        router.refresh();
      } finally {
        setSwitchingRole(false);
      }
    },
    [refreshSession, router, toast]
  );

  const revertSimulation = useCallback(async () => {
    setSwitchingRole(true);
    try {
      const res = await fetch("/api/auth/switch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ revert: true }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast({
          title: "Unable to exit View As",
          description: data.error || "Failed to restore your Super Admin session.",
          variant: "error",
        });
        return;
      }
      await refreshSession();
      toast({
        title: "Exited View As mode",
        description: `Returned to ${data.user?.name ?? "Super Admin"} (${data.roles?.[data.user?.role]?.name ?? "Super Admin"}).`,
        variant: "success",
      });
      router.refresh();
    } finally {
      setSwitchingRole(false);
    }
  }, [refreshSession, router, toast]);

  const signIn = useCallback(
    async (payload: { email?: string; userId?: string; password?: string }) => {
      const res = await fetch("/api/auth/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        return { ok: false, error: data.error || "Sign in failed" };
      }
      setUser(data.user);
      setPersonas(data.personas ?? []);
      setDemoPersonas(data.demoPersonas ?? []);
      setDemoLoginEnabled(Boolean(data.demoLoginEnabled));
      setRoles(data.roles ?? null);
      setAlerts(data.alerts ?? []);
      toast({
        title: `Signed in as ${data.user.name}`,
        description: `${data.roles?.[data.user.role]?.name ?? data.user.role} workspace active.`,
        variant: "success",
      });
      router.push("/");
      router.refresh();
      return { ok: true };
    },
    [router, toast]
  );

  const signOut = useCallback(async () => {
    await fetch("/api/auth/session", { method: "DELETE" });
    setUser(null);
    setPersonas([]);
    setAlerts([]);
    toast({
      title: "Signed out",
      description: "Your signed NexusAdmin session cookie was cleared.",
      variant: "info",
    });
    router.push("/login");
  }, [router, toast]);

  const can = useCallback(
    (permission: Permission) => {
      if (!user) return false;
      return hasPermission(user.permissions, permission);
    },
    [user]
  );

  const simulatedFrom = user?.impersonatedBy ?? null;
  const isSimulating = Boolean(simulatedFrom);
  const canImpersonate = Boolean(user?.canImpersonate);

  const value = useMemo(
    () => ({
      user,
      personas,
      demoPersonas,
      demoLoginEnabled,
      roles,
      alerts,
      loading,
      switchingRole,
      canImpersonate,
      isSimulating,
      simulatedFrom,
      theme,
      toggleTheme,
      can,
      refreshSession,
      switchRole,
      revertSimulation,
      signIn,
      signOut,
      toast,
      toasts,
      dismissToast,
      pauseToast,
      resumeToast,
      commandOpen,
      setCommandOpen,
    }),
    [
      user,
      personas,
      demoPersonas,
      demoLoginEnabled,
      roles,
      alerts,
      loading,
      switchingRole,
      canImpersonate,
      isSimulating,
      simulatedFrom,
      theme,
      toggleTheme,
      can,
      refreshSession,
      switchRole,
      revertSimulation,
      signIn,
      signOut,
      toast,
      toasts,
      dismissToast,
      pauseToast,
      resumeToast,
      commandOpen,
    ]
  );

  return <NexusContext.Provider value={value}>{children}</NexusContext.Provider>;
}

export function useNexus() {
  const ctx = useContext(NexusContext);
  if (!ctx) {
    throw new Error("useNexus must be used inside NexusProvider");
  }
  return ctx;
}
