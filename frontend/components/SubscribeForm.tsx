"use client";

import { useEffect, useRef, useState } from "react";

import { RESPONSABLE } from "@/lib/site";

type Status =
  | { kind: "idle"; editing?: boolean }
  | { kind: "loading" }
  | { kind: "sent" }
  | { kind: "error"; message: string };

export function SubscribeForm() {
  const [email, setEmail] = useState("");
  const [website, setWebsite] = useState(""); // honeypot
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const field = useRef<HTMLInputElement>(null);

  /** Devuelve qué ha fallado, o null si ha ido bien. */
  async function send(): Promise<string | null> {
    try {
      const r = await fetch("/api/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, website }),
      });
      if (r.ok) return null;
      const { error } = await r.json();
      return error ?? "Algo ha fallado. Prueba otra vez en un momento.";
    } catch {
      return "No hay conexión. Compruébala y prueba otra vez.";
    }
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (status.kind === "loading") return;
    setStatus({ kind: "loading" });
    const error = await send();
    setStatus(error ? { kind: "error", message: error } : { kind: "sent" });
    if (error) field.current?.focus();
  }

  if (status.kind === "sent") {
    return (
      <Sent
        email={email}
        onResend={send}
        onEdit={() => setStatus({ kind: "idle", editing: true })}
      />
    );
  }

  const error = status.kind === "error" ? status.message : null;

  return (
    <>
      <form onSubmit={handleSubmit}>
        <label
          htmlFor="correo"
          className="mb-1.5 block text-sm font-medium text-fg-strong"
        >
          Tu correo
        </label>
        <div className="flex flex-col gap-2 sm:flex-row">
          {/* Honeypot — los humanos no lo ven, los bots lo rellenan. */}
          <input
            type="text"
            name="website"
            tabIndex={-1}
            autoComplete="off"
            value={website}
            onChange={(e) => setWebsite(e.target.value)}
            aria-hidden="true"
            style={{
              position: "absolute",
              left: "-9999px",
              width: 1,
              height: 1,
              opacity: 0,
            }}
          />
          <input
            ref={field}
            id="correo"
            type="email"
            name="email"
            autoComplete="email"
            required
            // Solo al volver para corregirla.
            autoFocus={status.kind === "idle" && status.editing}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="nombre@ejemplo.com"
            aria-invalid={!!error}
            aria-describedby={error ? "correo-error" : undefined}
            className="h-11 min-w-0 rounded-lg border border-field bg-bg px-4 text-base text-fg-strong placeholder:text-muted-fg sm:flex-1 sm:text-sm"
          />
          <button type="submit" className="btn btn-primary min-w-[8rem]">
            {status.kind === "loading" ? "Enviando…" : "Suscribirse"}
          </button>
        </div>
        {error && (
          <p
            id="correo-error"
            role="alert"
            className="mt-2 text-sm text-red-700 dark:text-red-400"
          >
            {error}
          </p>
        )}
      </form>

      <p className="mt-4 text-pretty text-sm text-muted-fg">
        Responsable: {RESPONSABLE.nombre}. Usamos tu correo solo para enviarte
        la newsletter, y puedes darte de baja cuando quieras. Más información
        en{" "}
        <a href="/privacidad" className="link text-fg-soft">
          Privacidad
        </a>
        .
      </p>
    </>
  );
}

/** Tras apuntarse: a qué dirección se ha escrito, por si tiene una errata. */
function Sent({
  email,
  onResend,
  onEdit,
}: {
  email: string;
  onResend: () => Promise<string | null>;
  onEdit: () => void;
}) {
  const [resend, setResend] = useState<"no" | "loading" | "done">("no");
  const [error, setError] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);

  // El formulario ha desaparecido: el foco pasa a lo que lo sustituye.
  useEffect(() => box.current?.focus(), []);

  async function handleResend() {
    if (resend !== "no") return;
    setResend("loading");
    const message = await onResend();
    setError(message);
    setResend(message ? "no" : "done");
  }

  return (
    <div
      ref={box}
      role="status"
      tabIndex={-1}
      className="border-y border-border py-5 focus:outline-none"
    >
      <h2 className="text-lg font-bold tracking-tight text-fg-strong">
        Falta confirmar tu correo
      </h2>
      <p className="mt-2 text-pretty text-fg-soft [overflow-wrap:anywhere]">
        Te hemos escrito a <b className="text-fg-strong">{email.trim()}</b>. Abre
        ese correo y pulsa el enlace para activar la suscripción. Si no lo ves,
        mira en la carpeta de spam.
      </p>
      <p className="mt-2 text-pretty text-sm text-muted-fg">
        Si ya tenías la suscripción activa, no hace falta nada más y no te
        llegará otro correo.
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-x-6 text-sm">
        <button
          onClick={handleResend}
          aria-disabled={resend !== "no"}
          className={`inline-flex min-h-11 items-center text-fg-soft ${
            resend === "no" ? "link" : ""
          }`}
        >
          {resend === "no"
            ? "Enviar otra vez"
            : resend === "loading"
              ? "Enviando…"
              : "Enviado otra vez"}
        </button>
        <button
          onClick={onEdit}
          className="link inline-flex min-h-11 items-center text-fg-soft"
        >
          Corregir la dirección
        </button>
      </div>
      {error && <p className="text-sm text-red-700 dark:text-red-400">{error}</p>}
    </div>
  );
}
