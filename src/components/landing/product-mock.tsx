import { AlertTriangle, KeyRound, LayoutDashboard, MessageCircle, Settings } from "lucide-react";

const urgent = [
  { name: "María Rivas", service: "Netflix", late: "Hace 6 días", amount: "$5" },
  { name: "Carlos Díaz", service: "Spotify", late: "Hace 2 días", amount: "$3" },
  { name: "Ana Pérez", service: "Disney+", late: "Vence hoy", amount: "$4" },
];

const nav = [
  { icon: LayoutDashboard, label: "Dashboard", active: true },
  { icon: KeyRound, label: "Servicios", count: 7 },
  { icon: MessageCircle, label: "Avisos" },
  { icon: Settings, label: "Cuenta" },
];

/** Vista previa del panel real: dashboard con alerta de dinero en riesgo. */
export function ProductMock() {
  return (
    <div className="animate-float relative mx-auto w-full max-w-lg">
      <div className="relative overflow-hidden rounded-[1.4rem] border border-card-border bg-background shadow-[0_30px_80px_-40px_rgba(0,0,0,0.45)]">
        <div className="flex items-center gap-1.5 border-b border-card-border bg-card px-4 py-2.5">
          <span className="h-2.5 w-2.5 rounded-full bg-card-border" />
          <span className="h-2.5 w-2.5 rounded-full bg-card-border" />
          <span className="h-2.5 w-2.5 rounded-full bg-card-border" />
          <span className="ml-3 truncate text-[11px] text-muted">salda.app/app</span>
        </div>

        <div className="flex">
          <aside className="hidden w-36 shrink-0 border-r border-card-border p-3 sm:block">
            <p className="px-2 font-display text-base font-semibold">
              Salda<span className="text-danger">.</span>
            </p>
            <ul className="mt-4 space-y-0.5">
              {nav.map((item) => (
                <li
                  key={item.label}
                  className={`flex items-center gap-2 rounded-lg px-2 py-1.5 text-[11px] ${
                    item.active ? "bg-accent-soft font-semibold text-foreground" : "text-muted"
                  }`}
                >
                  <item.icon className="h-3.5 w-3.5" />
                  {item.label}
                  {item.count ? (
                    <span className="ml-auto rounded-full bg-danger px-1.5 text-[9px] font-bold text-white">
                      {item.count}
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
          </aside>

          <div className="min-w-0 flex-1 space-y-3 p-4">
            <p className="font-display text-lg font-semibold">Dashboard</p>

            <div className="flex items-center gap-2.5 rounded-xl border border-danger/30 bg-danger/10 px-3 py-2.5">
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-danger text-white">
                <AlertTriangle className="h-3.5 w-3.5" />
              </span>
              <p className="min-w-0 text-[11px] leading-snug">
                <span className="font-semibold text-danger">7 vencidos · $35 en riesgo</span>
                <span className="block text-muted">Avísales hoy para no perder ese cobro.</span>
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {[
                { label: "Vencido", value: "7", tone: "text-danger", box: "border-danger/30 bg-danger/5" },
                { label: "Por vencer", value: "4", tone: "text-warning", box: "border-card-border bg-card" },
                { label: "Al día", value: "31", tone: "text-foreground", box: "border-card-border bg-card" },
              ].map((item) => (
                <div key={item.label} className={`rounded-xl border px-2.5 py-2 ${item.box}`}>
                  <p className="text-[9px] font-semibold uppercase tracking-wider text-muted">
                    {item.label}
                  </p>
                  <p className={`font-display text-xl font-semibold ${item.tone}`}>{item.value}</p>
                </div>
              ))}
            </div>

            <div className="overflow-hidden rounded-xl border border-card-border bg-card">
              <p className="border-b border-card-border px-3 py-2 text-[11px] font-semibold">Urgentes</p>
              <ul className="divide-y divide-card-border">
                {urgent.map((row) => (
                  <li key={row.name} className="flex items-center gap-2 px-3 py-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[11px] font-medium">{row.name}</p>
                      <p className="truncate text-[10px] text-muted">
                        {row.service} · <span className="font-semibold text-danger">{row.late}</span>
                      </p>
                    </div>
                    <span className="text-[11px] font-semibold text-danger">{row.amount}</span>
                    <span className="rounded-full bg-accent px-2.5 py-1 text-[10px] font-semibold text-accent-fg">
                      Avisar
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
