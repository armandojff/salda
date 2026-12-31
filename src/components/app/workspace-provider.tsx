"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import type { PlanId } from "@/lib/plans";
import { readWaSendMode, type WaSendMode } from "@/lib/whatsapp/send-mode";

/** Tasa USD→Bs que eligió el comercio en Cuenta (se usa en toda la app). */
export type WorkspaceRate = {
  type: "usd_bcv" | "eur_bcv" | "binance" | "custom";
  label: string;
  value: number | null;
  updatedAt: string | null;
};

type WorkspaceState = {
  rate: WorkspaceRate;
  authenticated: boolean;
  planId: PlanId;
  planName: string;
  price: number;
  waLimit: number;
  waUsed: number;
  waRemaining: number;
  /** Forma de enviar WhatsApp elegida en Cuenta. */
  waSendMode: WaSendMode;
  businessName: string;
  businessEmail: string;
  /** En el mes gratis (aún sin días pagados). */
  onTrial: boolean;
  /** Días de acceso que quedan (prueba o membresía). */
  daysLeft: number;
  /** WhatsApp de soporte con el mensaje para activar el plan. */
  activateUrl: string;
  loading: boolean;
  refresh: () => Promise<void>;
  setPlan: (planId: PlanId) => Promise<{ ok: boolean; error?: string }>;
};

const WorkspaceContext = createContext<WorkspaceState | null>(null);

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [state, setState] = useState({
    rate: { type: "usd_bcv", label: "Dólar BCV", value: null, updatedAt: null } as WorkspaceRate,
    authenticated: false,
    planId: "simple" as PlanId,
    planName: "Simple",
    price: 3,
    waLimit: 100,
    waUsed: 0,
    waRemaining: 100,
    waSendMode: "automatic" as WaSendMode,
    businessName: "",
    businessEmail: "",
    onTrial: false,
    daysLeft: 0,
    activateUrl: "",
    loading: true,
  });

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/workspace");
      if (res.status === 401) {
        setState((prev) => ({ ...prev, authenticated: false, loading: false }));
        router.replace("/login");
        return;
      }
      if (res.status === 403) {
        setState((prev) => ({ ...prev, authenticated: false, loading: false }));
        await fetch("/api/auth/logout", { method: "POST" }).catch(() => undefined);
        router.replace("/login");
        return;
      }
      const data = (await res.json()) as {
        planId: PlanId;
        planName: string;
        price: number;
        waLimit: number;
        waUsed: number;
        waRemaining: number;
        waSendMode?: WaSendMode;
        businessName?: string;
        businessEmail?: string;
        rate?: WorkspaceRate;
        onTrial?: boolean;
        daysLeft?: number;
        activateUrl?: string;
      };
      setState((prev) => ({
        rate: data.rate ?? prev.rate,
        authenticated: true,
        planId: data.planId,
        planName: data.planName,
        price: data.price,
        waLimit: data.waLimit,
        waUsed: data.waUsed,
        waRemaining: data.waRemaining,
        waSendMode: readWaSendMode(data.waSendMode),
        businessName: data.businessName || "",
        businessEmail: data.businessEmail || "",
        onTrial: Boolean(data.onTrial),
        daysLeft: data.daysLeft ?? 0,
        activateUrl: data.activateUrl || "",
        loading: false,
      }));
    } catch {
      setState((prev) => ({ ...prev, loading: false }));
    }
  }, [router]);

  const setPlan = useCallback(async (planId: PlanId) => {
    const res = await fetch("/api/workspace", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ planId }),
    });
    const data = (await res.json()) as { ok: boolean; error?: string };
    return { ok: data.ok, error: data.error };
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const value = useMemo(
    () => ({ ...state, refresh, setPlan }),
    [state, refresh, setPlan],
  );

  return (
    <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error("useWorkspace debe usarse dentro de WorkspaceProvider");
  }
  return ctx;
}
