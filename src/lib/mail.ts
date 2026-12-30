type SendResult = { ok: true } | { ok: false; error: string };

function mailConfigured() {
  return Boolean(process.env.RESEND_API_KEY?.trim());
}

function fromAddress() {
  return process.env.RESEND_FROM?.trim() || "Salda <beth.t@example.com>";
}

/** Envía un correo con Resend. En desarrollo, sin clave, lo deja en la consola. */
export async function sendMail(input: {
  to: string;
  subject: string;
  text: string;
  html: string;
}): Promise<SendResult> {
  const key = process.env.RESEND_API_KEY?.trim();

  if (!key) {
    if (process.env.NODE_ENV !== "production") {
      console.info(`[salda] correo de prueba para ${input.to}\n${input.text}`);
      return { ok: true };
    }
    return { ok: false, error: "RESEND_API_KEY no está definida." };
  }

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: fromAddress(),
        to: [input.to],
        subject: input.subject,
        text: input.text,
        html: input.html,
      }),
    });

    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      console.error("Resend", res.status, detail.slice(0, 400));
      return { ok: false, error: "No se pudo enviar el correo." };
    }

    return { ok: true };
  } catch (error) {
    console.error(error);
    return { ok: false, error: "No se pudo enviar el correo." };
  }
}

export function isMailReady() {
  return mailConfigured() || process.env.NODE_ENV !== "production";
}
