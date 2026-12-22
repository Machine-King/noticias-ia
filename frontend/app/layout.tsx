import { Analytics } from "@vercel/analytics/next";
import type { Metadata } from "next";

import { ThemeToggle } from "@/components/ThemeToggle";
import "./globals.css";

const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL ?? "https://noticias-ia.example.com";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Noticias IA · Resumen diario de IA generativa",
    template: "%s · Noticias IA",
  },
  description:
    "Noticias y videos sobre IA generativa, scrapeados, resumidos y categorizados automáticamente.",
  // Sin canonical ni og:url: los heredarían todas las páginas y pasarían por
  // copias de la portada. Cada página declara su canonical.
  openGraph: {
    siteName: "Noticias IA",
    type: "website",
    locale: "es_ES",
  },
  twitter: { card: "summary_large_image" },
};

// Aplica la clase `dark` antes del primer render para evitar flash blanco
// en usuarios con preferencia oscura. Lee localStorage primero, cae a la
// preferencia del sistema.
const noFlashScript = `
  try {
    var t = localStorage.getItem('theme');
    if (!t) t = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    if (t === 'dark') document.documentElement.classList.add('dark');
  } catch (e) {}
`;

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="es" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: noFlashScript }} />
      </head>
      <body className="min-h-screen bg-bg text-fg">
        <header className="sticky top-0 z-30 border-b border-border bg-bg">
          <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5">
            <a href="/" className="flex items-center gap-2.5">
              <span
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary-soft font-bold text-black"
                aria-hidden
              >
                AI
              </span>
              <div className="leading-tight">
                <div className="font-semibold tracking-tight text-fg-strong">
                  Noticias IA
                </div>
                <div className="hidden text-xs text-muted-fg sm:block">
                  Resumen diario de IA generativa
                </div>
              </div>
            </a>
            <nav className="flex items-center gap-1.5 text-sm">
              <a
                href="/"
                className="rounded-md px-3 py-1.5 text-fg-soft hover:bg-muted hover:text-fg"
              >
                Inicio
              </a>
              <a
                href="/suscribirse"
                className="rounded-md bg-primary-soft px-3 py-1.5 font-medium text-black hover:bg-primary"
              >
                Suscribirse
              </a>
              <ThemeToggle />
            </nav>
          </div>
        </header>

        <main className="mx-auto max-w-6xl px-4 py-6 sm:py-8">{children}</main>

        <footer className="mt-20 border-t border-border bg-surface">
          <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-3 px-4 py-8 text-xs text-muted-fg sm:flex-row sm:items-center">
            <span>
              Construido con Next.js, Supabase y modelos open-source. Datos
              actualizados automáticamente.
            </span>
            <nav className="flex gap-5">
              <a href="/privacidad" className="hover:text-fg">
                Privacidad
              </a>
              <a href="/suscribirse" className="hover:text-fg">
                Newsletter semanal →
              </a>
            </nav>
          </div>
        </footer>

        <Analytics />
      </body>
    </html>
  );
}
