export type WhatsAppProviderName = "green-api" | "meta" | "wa-me" | "mock";

export type SendWhatsAppInput = {
  phone: string;
  message: string;
};

export type SendWhatsAppResult =
  | {
      ok: true;
      provider: WhatsAppProviderName;
      mode: "automatic";
      messageId?: string;
      /** true cuando aún no hay API real: simula envío exitoso para demos. */
      mocked?: boolean;
    }
  | {
      ok: true;
      provider: "wa-me";
      mode: "manual";
      waMeUrl: string;
    }
  | {
      ok: false;
      provider: WhatsAppProviderName;
      error: string;
    };

export interface WhatsAppProvider {
  name: WhatsAppProviderName;
  sendMessage(input: SendWhatsAppInput): Promise<SendWhatsAppResult>;
}
