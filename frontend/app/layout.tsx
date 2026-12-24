import type { Metadata } from "next";
import { Schibsted_Grotesk } from "next/font/google";

import { Logo } from "@/components/icons";
import { MainNav } from "@/components/MainNav";
import { VisitCounter } from "@/components/VisitCounter";
import { RESPONSABLE } from "@/lib/site";
import "./globals.css";

const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL ?? "https://noticias-ia.example.com";

// Una tipografía dibujada para periódicos.
const schibsted = Schibsted_Grotesk({
  subsets: ["latin"],
  variable: "--font-sans",
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Noticias IA · La actualidad de la IA generativa, resumida",
    template: "%s · Noticias IA",
  },
  description:
    "Noticias y videos sobre IA generativa, resumidos por una IA y agrupados por historia, con enlace al original.",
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
    <html lang="es" className={schibsted.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: noFlashScript }} />
        {/* Aquí y no en metadata: las páginas con canonical lo perderían. */}
        <link
          rel="alternate"
          type="application/rss+xml"
          title="Noticias IA"
          href="/feed.xml"
        />
      </head>
      <body className="flex min-h-screen flex-col bg-bg font-sans text-fg">
        <a href="#contenido" className="skip-link">
          Saltar al contenido
        </a>

        <header className="sticky top-0 z-30 border-b border-border bg-bg">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-4 py-2 sm:gap-3 sm:py-3">
            <a href="/" className="flex min-h-11 items-center gap-2 sm:min-h-0 sm:gap-2.5">
              <Logo className="h-8 w-8 shrink-0" />
              <span className="leading-tight">
                {/* En las pantallas más estrechas se queda solo el logotipo. */}
                <span className="block font-bold tracking-tight text-fg-strong max-[359px]:sr-only">
                  Noticias IA
                </span>
                <span className="hidden text-xs text-muted-fg sm:block">
                  La actualidad de la IA generativa, resumida
                </span>
              </span>
            </a>
            <MainNav />
          </div>
        </header>

        <main
          id="contenido"
          tabIndex={-1}
          className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 focus:outline-none sm:py-8"
        >
          {children}
        </main>

        <footer className="mt-16 border-t border-border bg-surface">
          <div className="mx-auto flex max-w-6xl flex-col justify-between gap-x-8 gap-y-2 px-4 py-6 text-sm text-muted-fg sm:flex-row sm:items-center">
            <p>
              Un proyecto de {RESPONSABLE.nombre}. Resúmenes hechos con IA:
              comprueba los datos en la fuente original.
            </p>
            <nav aria-label="Pie" className="-mx-2 flex shrink-0 flex-wrap">
              {[
                ["/como-funciona", "Cómo funciona"],
                ["/suscribirse", "Newsletter"],
                ["/feed.xml", "RSS"],
                ["/privacidad", "Privacidad"],
              ].map(([href, label]) => (
                <a
                  key={href}
                  href={href}
                  className="flex min-h-11 items-center px-2 underline-offset-2 hover:text-fg-strong hover:underline sm:min-h-8"
                >
                  {label}
                </a>
              ))}
            </nav>
          </div>
        </footer>

        <VisitCounter />
      </body>
    </html>
  );
}
