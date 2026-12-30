function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export function passwordResetEmail(input: { name: string; url: string }) {
  const name = escapeHtml(input.name);
  const url = escapeHtml(input.url);

  const text = [
    `Hola ${input.name},`,
    "",
    "Pediste recuperar la contraseña de Salda.",
    "Abre este enlace para elegir una nueva. Vence en 1 hora y solo se puede usar una vez:",
    input.url,
    "",
    "Si no fuiste tú, ignora este correo. Tu contraseña no cambia.",
  ].join("\n");

  const html = `
    <div style="font-family:Arial,sans-serif;background:#f4f4f5;padding:24px;color:#18181b">
      <div style="max-width:480px;margin:0 auto;background:#ffffff;border-radius:16px;padding:28px">
        <p style="font-size:20px;font-weight:700;margin:0 0 16px">Salda<span style="color:#e11d48">.</span></p>
        <p style="margin:0 0 12px">Hola ${name},</p>
        <p style="margin:0 0 20px;line-height:1.5">Pediste recuperar la contraseña de tu cuenta. El enlace vence en 1 hora y solo se puede usar una vez.</p>
        <p style="margin:0 0 20px">
          <a href="${url}" style="display:inline-block;background:#18181b;color:#ffffff;text-decoration:none;padding:12px 18px;border-radius:999px;font-weight:600">Elegir nueva contraseña</a>
        </p>
        <p style="margin:0;font-size:13px;color:#71717a;line-height:1.5">Si el botón no abre, copia este enlace:<br>${url}</p>
        <p style="margin:16px 0 0;font-size:13px;color:#71717a">Si no fuiste tú, ignora este correo. Tu contraseña no cambia.</p>
      </div>
    </div>
  `;

  return { subject: "Recupera tu contraseña de Salda", text, html };
}
