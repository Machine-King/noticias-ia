import type { ReactNode } from "react";

// Iconos dibujados, todos con el mismo trazo. Siempre acompañan a un texto o a
// un aria-label, así que un lector de pantalla se los salta.

type Props = { className?: string };

function Trazo({ className, children }: Props & { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
    >
      {children}
    </svg>
  );
}

export function PlayIcon({ className }: Props) {
  return (
    <Trazo className={className}>
      <path d="M7 4.5v15l12-7.5z" fill="currentColor" />
    </Trazo>
  );
}

export function AlertIcon({ className }: Props) {
  return (
    <Trazo className={className}>
      <path d="m21.7 18-8-14a2 2 0 0 0-3.4 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.7-3Z" />
      <path d="M12 9v4" />
      <path d="M12 17h.01" />
    </Trazo>
  );
}

export function SearchIcon({ className }: Props) {
  return (
    <Trazo className={className}>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-4-4" />
    </Trazo>
  );
}

export function CloseIcon({ className }: Props) {
  return (
    <Trazo className={className}>
      <path d="M6 6l12 12" />
      <path d="M18 6 6 18" />
    </Trazo>
  );
}

export function ChevronDownIcon({ className }: Props) {
  return (
    <Trazo className={className}>
      <path d="m6 9 6 6 6-6" />
    </Trazo>
  );
}

export function ArrowLeftIcon({ className }: Props) {
  return (
    <Trazo className={className}>
      <path d="M19 12H5" />
      <path d="m11 6-6 6 6 6" />
    </Trazo>
  );
}

export function ArrowRightIcon({ className }: Props) {
  return (
    <Trazo className={className}>
      <path d="M5 12h14" />
      <path d="m13 6 6 6-6 6" />
    </Trazo>
  );
}

/** Abre otra web. */
export function ExternalIcon({ className }: Props) {
  return (
    <Trazo className={className}>
      <path d="M7 17 17 7" />
      <path d="M8 7h9v9" />
    </Trazo>
  );
}

export function SunIcon({ className }: Props) {
  return (
    <Trazo className={className}>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M6.3 17.7l-1.4 1.4M19.1 4.9l-1.4 1.4" />
    </Trazo>
  );
}

export function MoonIcon({ className }: Props) {
  return (
    <Trazo className={className}>
      <path d="M21 12.8A9 9 0 1 1 11.2 3 7 7 0 0 0 21 12.8z" />
    </Trazo>
  );
}

/** El logotipo. El mismo dibujo está en app/icon.svg. */
export function Logo({ className }: Props) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <rect width="32" height="32" rx="7" fill="#ffd21e" />
      <path d="M7 8.5h4.4v15H7zM13 23.5l4.4-15h4.7l4.4 15h-4.4l-.8-3h-3.2l-.8 3zm5.9-6.3h1.7l-.85-3.7z" />
    </svg>
  );
}
