import type { Metadata, Viewport } from "next";
import { Outfit, Source_Sans_3 } from "next/font/google";
import { PwaSetup } from "@/components/pwa";
import { ThemeProvider } from "@/components/theme-provider";
import "./globals.css";

const display = Outfit({
  variable: "--font-display",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
});

const body = Source_Sans_3({
  variable: "--font-body",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  title: "Salda — Cobra por WhatsApp, sin olvidos",
  description:
    "Organiza a tus clientes, ve quién debe y avisa por WhatsApp. Primer mes gratis, luego desde $3/mes.",
  applicationName: "Salda",
  appleWebApp: { capable: true, title: "Salda", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: "#111113",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" data-scroll-behavior="smooth" suppressHydrationWarning className={`${display.variable} ${body.variable} h-full`}>
      <body className="min-h-full font-sans antialiased">
        <ThemeProvider>
          <PwaSetup />
          {children}
        </ThemeProvider>
      </body>
    </html>
  );
}
