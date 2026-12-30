import type { Metadata } from "next";
import Link from "next/link";
import { LegalShell } from "@/components/legal/legal-shell";
import { getSupportWaMeUrl } from "@/lib/support";

export const metadata: Metadata = {
  title: "Términos de uso — Salda",
  description: "Condiciones de uso de Salda para comercios que cobran a sus clientes.",
};

export default function TerminosPage() {
  const contact = getSupportWaMeUrl("Hola Salda, tengo una consulta sobre los términos de uso.");

  return (
    <LegalShell title="Términos de uso" updated="29 de diciembre de 2026">
      <section className="space-y-2">
        <h2>1. Qué es Salda</h2>
        <p>
          Salda es una herramienta para que un comercio organice a sus clientes, vea quién
          debe y envíe avisos por WhatsApp. No es un banco, no cobra por ti y no es parte
          de Netflix, Spotify ni de ninguna otra plataforma.
        </p>
      </section>

      <section className="space-y-2">
        <h2>2. Tu cuenta</h2>
        <p>
          Para usar Salda creas una cuenta con el nombre del negocio, un correo y una
          contraseña. Eres responsable de cuidar esa contraseña y de lo que se haga desde
          tu cuenta. Si la olvidas, puedes recuperarla con el enlace que enviamos a tu
          correo.
        </p>
      </section>

      <section className="space-y-2">
        <h2>3. Mes gratis, planes y pago</h2>
        <p>
          El registro incluye 30 días de prueba, sin tarjeta. Al terminar, el acceso se
          pausa hasta que actives un plan. Los precios vigentes están en la página de
          inicio. La activación y la renovación se coordinan por WhatsApp con el equipo
          de Salda; no hay cobro automático dentro de la app.
        </p>
        <p>
          Cada plan incluye un cupo mensual de avisos por WhatsApp. Al llegar al tope, el
          envío se detiene hasta el mes siguiente o hasta que cambies de plan.
        </p>
      </section>

      <section className="space-y-2">
        <h2>4. Uso de la herramienta</h2>
        <p>Puedes usar Salda para administrar los cobros de tu propio negocio. No puedes:</p>
        <ul>
          <li>Usarla para estafar, acosar o enviar mensajes a quien no es tu cliente.</li>
          <li>Intentar entrar a cuentas ajenas o alterar el servicio.</li>
          <li>Revender el acceso a Salda como si fuera tuyo.</li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2>5. Datos de tus clientes</h2>
        <p>
          Tú cargas nombres, teléfonos, montos y fechas de tus clientes. Eres responsable
          de tener derecho a usar esos datos y de usarlos solo para cobrar lo que te
          corresponde. Salda los guarda para mostrártelos y para armar los avisos.
        </p>
      </section>

      <section className="space-y-2">
        <h2>6. Cuentas de streaming y otros servicios</h2>
        <p>
          Si usas el plan de servicios compartidos, puedes guardar el correo y la clave de
          una cuenta para verlos tú y enviárselos a las personas que siguen al día. Esas
          cuentas siguen siendo tuyas: Salda no inicia sesión en Netflix, Spotify ni en
          ninguna otra. El correo y la clave se usan solo para mostrártelos en tu panel y
          para mandarlos a tus clientes vigentes cuando tú lo pides. Si alguien se va,
          cambias la clave y avisas a quienes quedan.
        </p>
        <p>
          En la base de datos esas claves se guardan cifradas, no como texto suelto. Para
          mostrártelas y para enviarlas por WhatsApp, el sistema las descifra: tú tienes
          que poder leerlas. El panel de administración no las muestra.
        </p>
        <p>
          <strong>
            Compartir o revender el acceso de Netflix, Spotify u otras plataformas puede
            ir contra los términos de esas empresas.
          </strong>{" "}
          Salda no autoriza ese uso ni responde por bloqueos, reclamos o pérdidas que
          resulten de cómo manejes esas cuentas. Esa decisión es tuya.
        </p>
      </section>

      <section className="space-y-2">
        <h2>7. WhatsApp</h2>
        <p>
          Los avisos salen por WhatsApp, a veces de forma automática y a veces abriendo el
          chat con el mensaje ya escrito. WhatsApp es un servicio de otra empresa. Un
          mensaje puede no llegar por el número, el teléfono del cliente o las reglas de
          WhatsApp. Salda no garantiza la entrega de cada aviso.
        </p>
      </section>

      <section className="space-y-2">
        <h2>8. Disponibilidad</h2>
        <p>
          Trabajamos para que Salda esté disponible, pero puede haber pausas por
          mantenimiento, fallas de internet o de los proveedores. La información que
          cargas es tuya: revísala antes de cobrar o de enviar un aviso.
        </p>
      </section>

      <section className="space-y-2">
        <h2>9. Suspensión</h2>
        <p>
          Podemos pausar o cerrar una cuenta si se usa para hacer daño, si hay abuso del
          envío de mensajes o si el plan venció y no se renovó. Tú puedes dejar de usar
          Salda cuando quieras y pedirnos que borremos tu cuenta.
        </p>
      </section>

      <section className="space-y-2">
        <h2>10. Cambios</h2>
        <p>
          Si cambiamos estos términos, actualizaremos la fecha de esta página. Seguir
          usando Salda después de un cambio importante significa que aceptas la versión
          nueva.
        </p>
      </section>

      <section className="space-y-2">
        <h2>11. Contacto</h2>
        <p>
          Para dudas sobre estos términos, escríbenos por{" "}
          <a href={contact} target="_blank" rel="noreferrer">
            WhatsApp
          </a>
          . El tratamiento de datos está en la{" "}
          <Link href="/privacidad">política de privacidad</Link>.
        </p>
      </section>
    </LegalShell>
  );
}
