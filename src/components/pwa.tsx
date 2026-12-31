"use client";

import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { ArrowLeft, Download, EllipsisVertical, Share, Smartphone, SquarePlus, WifiOff, X } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { cn } from "@/lib/utils";
import { isTouchScreen, isTypingField, revealInModal } from "@/lib/viewport";

type InstallEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

type Platform = "ios" | "android" | "desktop";
type InstallState = {
  ready: boolean;
  installed: boolean;
  platform: Platform;
  inApp: boolean;
  prompt: InstallEvent | null;
  dismissed: boolean;
};

const DISMISS_KEY = "salda-install-dismissed";
const SERVER: InstallState = {
  ready: false,
  installed: false,
  platform: "desktop",
  inApp: false,
  prompt: null,
  dismissed: false,
};

let state = SERVER;
const listeners = new Set<() => void>();

function update(patch: Partial<InstallState>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const useInstall = () => useSyncExternalStore(subscribe, () => state, () => SERVER);

function subscribeOnline(listener: () => void) {
  window.addEventListener("online", listener);
  window.addEventListener("offline", listener);
  return () => {
    window.removeEventListener("online", listener);
    window.removeEventListener("offline", listener);
  };
}

function detect(): Partial<InstallState> {
  const ua = navigator.userAgent;
  const ios = /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  let dismissed = false;
  try {
    dismissed = localStorage.getItem(DISMISS_KEY) === "1";
  } catch {}
  return {
    ready: true,
    dismissed,
    platform: ios ? "ios" : /Android/.test(ua) ? "android" : "desktop",
    // Navegadores internos de Instagram, Facebook, TikTok y similares.
    inApp: /FBAN|FBAV|Instagram|TikTok|musical_ly|; wv\)/.test(ua),
    installed:
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true,
  };
}

/** Se monta una vez en la raíz: registra el service worker y escucha la instalación. */
export function PwaSetup() {
  const { resolvedTheme } = useTheme();
  const online = useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true);

  useEffect(() => {
    const vv = window.visualViewport;
    const root = document.documentElement;
    let tallest = window.innerHeight;
    let width = window.innerWidth;
    let timer = 0;

    const reveal = () => {
      const field = document.activeElement;
      if (!isTypingField(field) || !isTouchScreen()) return;
      if (revealInModal(field)) return;
      // Fuera de un modal solo se mueve la página si el campo quedó tapado.
      const height = vv?.height ?? window.innerHeight;
      const offset = vv?.offsetTop ?? 0;
      const rect = field.getBoundingClientRect();
      const top = offset + 72;
      const bottom = offset + height - 24;
      if (rect.top >= top && rect.bottom <= bottom) return;
      const delta = rect.top + Math.min(rect.height, bottom - top) / 2 - (top + bottom) / 2;
      window.scrollBy({ top: delta, behavior: "smooth" });
    };
    const revealSoon = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(reveal, 320);
    };
    const syncKeyboard = () => {
      if (!vv) return;
      if (window.innerWidth !== width) {
        width = window.innerWidth;
        tallest = window.innerHeight;
      }
      tallest = Math.max(tallest, window.innerHeight);
      // Con zoom de dos dedos no se reacomoda nada.
      const zoomed = vv.scale > 1.05;
      const shifted = !zoomed && (vv.offsetTop > 0 || window.innerHeight - vv.height > 1);
      if (shifted) {
        root.style.setProperty("--vvh", `${Math.round(vv.height)}px`);
        root.style.setProperty("--vvtop", `${Math.round(vv.offsetTop)}px`);
      } else {
        root.style.removeProperty("--vvh");
        root.style.removeProperty("--vvtop");
      }
      const keyboard = !zoomed && tallest - vv.height > 150 && isTypingField(document.activeElement);
      if (keyboard) root.style.setProperty("--modal-pb", "0.75rem");
      else root.style.removeProperty("--modal-pb");
    };
    const onResize = () => {
      syncKeyboard();
      revealSoon();
    };
    const onFocus = (event: FocusEvent) => {
      if (!isTypingField(event.target)) return;
      syncKeyboard();
      revealSoon();
    };
    const onBlur = () => window.setTimeout(syncKeyboard, 50);
    vv?.addEventListener("resize", onResize);
    vv?.addEventListener("scroll", syncKeyboard);
    document.addEventListener("focusin", onFocus);
    document.addEventListener("focusout", onBlur);
    syncKeyboard();

    update(detect());
    const onPrompt = (e: Event) => {
      e.preventDefault();
      update({ prompt: e as InstallEvent });
    };
    const onInstalled = () => update({ installed: true, prompt: null });
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("/sw.js", { scope: "/", updateViaCache: "none" })
        .catch(() => undefined);
    }
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
      window.clearTimeout(timer);
      vv?.removeEventListener("resize", onResize);
      vv?.removeEventListener("scroll", syncKeyboard);
      document.removeEventListener("focusin", onFocus);
      document.removeEventListener("focusout", onBlur);
    };
  }, []);

  useEffect(() => {
    if (!resolvedTheme) return;
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", resolvedTheme === "dark" ? "#111113" : "#f6f6f5");
  }, [resolvedTheme]);

  if (online) return null;
  return (
    <div
      role="status"
      className="fixed inset-x-0 top-[max(0.75rem,env(safe-area-inset-top))] z-[90] mx-auto flex w-fit max-w-[calc(100%-2rem)] items-center gap-2 rounded-full bg-accent px-4 py-2 text-sm font-medium text-accent-fg shadow-lg"
    >
      <WifiOff className="h-4 w-4 shrink-0" />
      Sin conexión. Revisa tus datos o tu wifi.
    </div>
  );
}

function Step({ n, children }: { n: number; children: ReactNode }) {
  return (
    <li className="flex items-start gap-3 text-sm leading-relaxed">
      <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-accent-soft text-xs font-semibold">
        {n}
      </span>
      <span>{children}</span>
    </li>
  );
}

const icon = "mx-0.5 inline h-4 w-4 align-text-bottom";

function InstallHelp({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { platform, inApp } = useInstall();
  const ios = platform === "ios";
  const steps: ReactNode[] = [];
  if (inApp) {
    steps.push(
      <>
        Abre el menú de esta pantalla y elige <b>Abrir en {ios ? "Safari" : "Chrome"}</b> o{" "}
        <b>Abrir en el navegador</b>.
      </>,
    );
  }
  if (ios) {
    steps.push(
      <>
        Toca <b>Compartir</b> <Share aria-hidden className={icon} />. Si no lo ves, abre primero el
        menú <b>···</b> del navegador.
      </>,
      <>
        Elige <b>Agregar a inicio</b> <SquarePlus aria-hidden className={icon} />. Puede que tengas
        que bajar en la lista.
      </>,
      <>
        Toca <b>Agregar</b> y entra con tu cuenta desde el ícono de Salda.
      </>,
    );
  } else {
    steps.push(
      <>
        Abre el menú del navegador <EllipsisVertical aria-hidden className={icon} />.
      </>,
      <>
        Elige <b>Instalar app</b> o <b>Agregar a la pantalla principal</b>.
      </>,
      <>
        Confirma con <b>Instalar</b>.
      </>,
    );
  }

  return (
    <Modal open={open} onClose={onClose} title="Instalar Salda" description="Sigue estos pasos en tu teléfono.">
      <ol className="space-y-3">
        {steps.map((s, i) => (
          <Step key={i} n={i + 1}>
            {s}
          </Step>
        ))}
      </ol>
      <button
        type="button"
        onClick={onClose}
        className="mt-6 w-full rounded-full bg-accent px-4 py-2.5 text-sm font-semibold text-accent-fg"
      >
        Entendido
      </button>
    </Modal>
  );
}

function InstallButton({ label, className }: { label: string; className?: string }) {
  const { prompt } = useInstall();
  const [help, setHelp] = useState(false);

  async function install() {
    if (!prompt) {
      setHelp(true);
      return;
    }
    // Cada aviso del navegador solo se puede usar una vez.
    update({ prompt: null });
    try {
      await prompt.prompt();
      const { outcome } = await prompt.userChoice;
      if (outcome === "accepted") update({ installed: true });
    } catch {
      setHelp(true);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => void install()}
        className={cn(
          "inline-flex shrink-0 items-center gap-1.5 rounded-full bg-accent px-3.5 py-1.5 text-xs font-semibold text-accent-fg transition hover:opacity-90",
          className,
        )}
      >
        <Download className="h-3.5 w-3.5" />
        {label}
      </button>
      <InstallHelp open={help} onClose={() => setHelp(false)} />
    </>
  );
}

/** Invitación a instalar, solo en teléfonos y tabletas. Se puede descartar. */
export function InstallBanner() {
  const s = useInstall();
  if (!s.ready || s.installed || s.dismissed || s.platform === "desktop") return null;

  return (
    <div className="mb-5 flex items-center gap-3 rounded-2xl border border-card-border bg-card py-2.5 pl-4 pr-2 text-sm">
      <p className="min-w-0 flex-1">
        <span className="font-semibold">Ten Salda en tu teléfono.</span>{" "}
        <span className="text-muted">Ábrela desde un ícono.</span>
      </p>
      <InstallButton label="Instalar" />
      <button
        type="button"
        aria-label="Ocultar aviso de instalación"
        onClick={() => {
          try {
            localStorage.setItem(DISMISS_KEY, "1");
          } catch {}
          update({ dismissed: true });
        }}
        className="-ml-1 grid h-8 w-8 shrink-0 place-items-center rounded-full text-muted hover:text-foreground"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}

/** Acceso permanente en Cuenta, aunque se haya descartado el aviso. */
export function InstallSection() {
  const s = useInstall();
  if (!s.ready || s.installed || (s.platform === "desktop" && !s.prompt)) return null;

  return (
    <section className="rounded-2xl border border-card-border bg-card p-5">
      <div className="flex items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft">
          <Smartphone className="size-[18px]" />
        </span>
        <div>
          <p className="font-display text-lg font-semibold">App de Salda</p>
          <p className="mt-0.5 text-sm text-muted">
            Instálala en este dispositivo para abrirla desde su propio ícono.
          </p>
          <InstallButton label="Instalar app" className="mt-3 px-4 py-2 text-sm" />
        </div>
      </div>
    </section>
  );
}

/** En la app instalada de iPhone no hay botón de retroceso del navegador. */
export function StandaloneBack() {
  const { installed } = useInstall();
  const router = useRouter();
  if (!installed) return null;
  return (
    <button
      type="button"
      onClick={() => (window.history.length > 1 ? router.back() : router.push("/app"))}
      className="mb-5 flex items-center gap-1.5 text-sm font-medium text-muted hover:text-foreground"
    >
      <ArrowLeft className="h-4 w-4" />
      Volver
    </button>
  );
}
