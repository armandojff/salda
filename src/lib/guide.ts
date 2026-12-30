import { prisma } from "@/lib/db";

export type GuideStep = {
  id: string;
  label: string;
  href: string;
  done: boolean;
};

export async function loadGuide(businessId: string, streaming: boolean, dismissedAt: Date | null) {
  if (dismissedAt) return null;

  const sent = await prisma.waUsage.aggregate({
    where: { businessId },
    _sum: { used: true },
  });
  const notified = (sent._sum.used ?? 0) > 0;

  const steps: GuideStep[] = streaming
    ? [
        {
          id: "service",
          label: "Crea tu servicio",
          href: "/app/servicios",
          done: (await prisma.serviceCatalog.count({ where: { businessId } })) > 0,
        },
        {
          id: "account",
          label: "Agrega una cuenta",
          href: "/app/servicios",
          done: (await prisma.sharedAccount.count({ where: { businessId } })) > 0,
        },
        {
          id: "people",
          label: "Agrega a las personas",
          href: "/app/servicios",
          done: (await prisma.member.count({ where: { account: { businessId } } })) > 0,
        },
        { id: "notice", label: "Envía tu primer aviso", href: "/app/avisos", done: notified },
      ]
    : [
        {
          id: "client",
          label: "Agrega un cliente",
          href: "/app/deudores",
          done: (await prisma.debtor.count({ where: { businessId } })) > 0,
        },
        { id: "notice", label: "Envía tu primer aviso", href: "/app/avisos", done: notified },
      ];

  if (steps.every((step) => step.done)) return null;
  return { steps };
}
