import type { Metadata } from "next";
import Link from "next/link";
import { LegalShell } from "@/components/legal/legal-shell";
import { getSupportWaMeUrl } from "@/lib/support";

export const metadata: Metadata = {
  title: "Privacidad — Salda",
  description: "Qué datos guarda Salda, para qué los usa y con quién se comparten.",
};

export default function PrivacidadPage() {
  const contact = getSupportWaMeUrl("Hola Salda, tengo una consulta sobre privacidad.");

  return (
    <LegalShell title="Política de privacidad" updated="29 de diciembre de 2026">
      <section className="space-y-2">
        <h2>1. Quién trata los datos</h2>
        <p>
          Salda guarda los datos necesarios para que un comercio administre sus cobros.
          Esta página explica qué se guarda, para qué y con quién se comparte para que el
          servicio funcione.
        </p>
      </section>

      <section className="space-y-2">
        <h2>2. Datos de tu cuenta</h2>
        <ul>
          <li>Nombre del negocio, correo y contraseña. La contraseña se guarda cifrada, no en texto visible.</li>
          <li>Plan, fechas de la prueba y de la membresía, y estado de la cuenta.</li>
          <li>Preferencia de tasa de cambio que eliges en Cuenta.</li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2>3. Datos de tus clientes</h2>
        <p>
          Según el plan, guardamos lo que tú cargas: nombre, teléfono, servicio, monto,
          fecha de vencimiento y si ya pagó. Cada renovación queda en un historial con el
          nombre, el servicio, el monto y la fecha, y se conserva aunque elimines a ese
          cliente, para que tus totales del mes no cambien. En el plan de servicios también guardamos el
          correo y la clave de la cuenta compartida. Esa clave se cifra antes de
          guardarse. El cifrado evita que quede escrita tal cual en la base de datos. No
          es un cifrado en el que solo tú tengas la llave: la aplicación necesita
          descifrarla para mostrártela y para mandarla por WhatsApp.
        </p>
        <p>
          Esos datos son de personas que son clientes tuyos. Tú decides cargarlos. Salda
          los usa solo para mostrarte tu cobranza y para enviar los avisos que pides.
          Las cuentas de streaming siguen siendo tuyas: Salda no inicia sesión en ellas.
          El correo y la clave se usan para mostrártelos a ti y para enviarlos a tus
          clientes vigentes cuando lo pides.
        </p>
      </section>

      <section className="space-y-2">
        <h2>4. Para qué se usan</h2>
        <ul>
          <li>Entrar a tu panel y mantener la sesión.</li>
          <li>Mostrar quién debe, quién está al día y cuánto falta por cobrar.</li>
          <li>Enviar avisos de cobro y, si lo pides, las claves a quienes siguen vigentes.</li>
          <li>Enviar el correo para recuperar la contraseña.</li>
          <li>Contar el cupo mensual de avisos y evitar intentos abusivos de inicio de sesión.</li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2>5. Con quién se comparte</h2>
        <p>No vendemos tus datos. Para operar Salda usamos proveedores que procesan información por nosotros:</p>
        <ul>
          <li>Vercel, donde corre la aplicación.</li>
          <li>Neon, donde está la base de datos.</li>
          <li>Resend, que envía el correo de recuperación de contraseña.</li>
          <li>WhatsApp, por donde salen los avisos a tus clientes.</li>
        </ul>
        <p>
          El aviso llega al teléfono del cliente con el texto del cobro o, en el plan de
          servicios, con el correo y la clave de la cuenta. Por eso solo debes enviar
          claves a quien sigue al día.
        </p>
      </section>

      <section className="space-y-2">
        <h2>6. Cookies</h2>
        <p>
          Usamos una cookie de sesión, necesaria para mantenerte dentro de tu cuenta.
          Dura 30 días y se renueva mientras uses Salda. No usamos cookies de publicidad.
        </p>
      </section>

      <section className="space-y-2">
        <h2>7. Cuánto tiempo se guardan</h2>
        <p>
          Conservamos los datos mientras tu cuenta exista. Si pides borrar la cuenta,
          eliminamos el negocio y los clientes asociados. Los registros técnicos de
          intentos de acceso se borran solos al poco tiempo.
        </p>
      </section>

      <section className="space-y-2">
        <h2>8. Seguridad</h2>
        <p>
          La contraseña con la que entras a Salda se guarda con un hash: no se puede leer
          de vuelta, solo comprobar si coincide. Las claves de las cuentas de servicios se
          guardan cifradas y se descifran cuando tu sesión las pide o cuando se envían por
          WhatsApp, porque tú necesitas verlas. Salda no usa esas cuentas. El panel de
          administración no lista esas claves. Aun así, nadie puede garantizar seguridad
          absoluta. No compartas tu contraseña de Salda ni dejes la sesión abierta en un
          equipo ajeno.
        </p>
      </section>

      <section className="space-y-2">
        <h2>9. Tus opciones</h2>
        <p>
          Puedes corregir los datos de tus clientes desde la app, cambiar tu contraseña
          en Cuenta y pedirnos una copia o el borrado de tu cuenta por WhatsApp. Si un
          cliente tuyo te pide que borres sus datos, hazlo desde Salda: tú eres quien
          los cargó.
        </p>
      </section>

      <section className="space-y-2">
        <h2>10. Contacto</h2>
        <p>
          Para una consulta de privacidad, escríbenos por{" "}
          <a href={contact} target="_blank" rel="noreferrer">
            WhatsApp
          </a>
          . Las condiciones de uso están en los{" "}
          <Link href="/terminos">términos</Link>.
        </p>
      </section>
    </LegalShell>
  );
}
