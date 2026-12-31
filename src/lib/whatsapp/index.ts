import { buildWaMeUrl } from "@/lib/whatsapp/message";
import { GreenApiProvider, isGreenApiConfigured } from "@/lib/whatsapp/green-api";
import { MetaCloudProvider } from "@/lib/whatsapp/meta";
import { readWaSendMode, type WaSendMode } from "@/lib/whatsapp/send-mode";
import type {
  SendWhatsAppInput,
  SendWhatsAppResult,
  WhatsAppProvider,
  WhatsAppProviderName,
} from "@/lib/whatsapp/types";

function resolveProviderName(): WhatsAppProviderName {
  const raw = (process.env.WHATSAPP_PROVIDER || "green-api").toLowerCase();
  if (raw === "meta" || raw === "wa-me" || raw === "green-api" || raw === "mock") {
    return raw;
  }
  return "green-api";
}

/** Simula un envío por API (éxito) hasta conectar WhatsApp de verdad. */
async function sendMock(input: SendWhatsAppInput): Promise<SendWhatsAppResult> {
  // Pequeña pausa para que la UI se sienta como un envío real.
  await new Promise((r) => setTimeout(r, 350));
  return {
    ok: true,
    provider: "mock",
    mode: "automatic",
    mocked: true,
    messageId: `mock-${normalizeForId(input.phone)}-${Date.now()}`,
  };
}

function normalizeForId(phone: string) {
  return phone.replace(/\D/g, "").slice(-8) || "x";
}

export function getWhatsAppProvider(): WhatsAppProvider {
  const name = resolveProviderName();
  if (name === "meta") return new MetaCloudProvider();
  if (name === "mock") {
    return { name: "mock", sendMessage: sendMock };
  }
  if (name === "wa-me") {
    return {
      name: "wa-me",
      async sendMessage(input: SendWhatsAppInput): Promise<SendWhatsAppResult> {
        return {
          ok: true,
          provider: "wa-me",
          mode: "manual",
          waMeUrl: buildWaMeUrl(input.phone, input.message),
        };
      },
    };
  }
  return new GreenApiProvider();
}

export async function sendWhatsAppMessage(
  input: SendWhatsAppInput,
): Promise<SendWhatsAppResult> {
  const providerName = resolveProviderName();

  // Sin credenciales de Green API: mock automático (ya no caemos a WhatsApp Web).
  if (providerName === "green-api" && !isGreenApiConfigured()) {
    return sendMock(input);
  }

  return getWhatsAppProvider().sendMessage(input);
}

/**
 * Envía según la forma que eligió el comercio en Cuenta.
 * Manual: devuelve el enlace para abrir su propio WhatsApp.
 * Automático: usa el proveedor configurado (hoy simulado).
 */
export async function sendForBusiness(
  mode: WaSendMode,
  input: SendWhatsAppInput,
): Promise<SendWhatsAppResult> {
  if (mode === "manual") {
    return {
      ok: true,
      provider: "wa-me",
      mode: "manual",
      waMeUrl: buildWaMeUrl(input.phone, input.message),
    };
  }
  if (resolveProviderName() === "wa-me") return sendMock(input);
  return sendWhatsAppMessage(input);
}

/** Forma de envío del comercio, o null si la pantalla quedó con otra distinta. */
export function resolveSendMode(saved: unknown, expected: unknown): WaSendMode | null {
  const mode = readWaSendMode(saved);
  return expected !== undefined && expected !== mode ? null : mode;
}

export function getActiveWhatsAppProviderLabel() {
  const name = resolveProviderName();
  // Etiqueta orientada a producto (demo/cliente), sin mencionar mock/API pendiente.
  if (name === "mock" || (name === "green-api" && !isGreenApiConfigured())) {
    return "WhatsApp";
  }
  if (name === "wa-me") return "WhatsApp";
  if (name === "meta") return "WhatsApp";
  if (name === "green-api") return "WhatsApp";
  return "WhatsApp";
}
