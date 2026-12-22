"use client";

import { useState } from "react";

import { RESPONSABLE } from "@/lib/site";

type Status =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "ok"; emailSent: boolean }
  | { kind: "already"; confirmed: boolean }
  | { kind: "error"; message: string };

export function SubscribeForm() {
  const [email, setEmail] = useState("");
  const [website, setWebsite] = useState(""); // honeypot
  const [status, setStatus] = useState<Status>({ kind: "idle" });

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setStatus({ kind: "loading" });
    try {
      const r = await fetch("/api/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, website }),
      });
      const data = await r.json();
      if (!r.ok) {
        setStatus({ kind: "error", message: data.error ?? "Error desconocido" });
        return;
      }
      if (data.already) {
        setStatus({ kind: "already", confirmed: !!data.confirmed });
      } else {
        setStatus({ kind: "ok", emailSent: !!data.emailSent });
      }
      setEmail("");
      setWebsite("");
    } catch {
      setStatus({ kind: "error", message: "Error de red" });
    }
  }

  if (status.kind === "ok") {
    return (
      <div className="rounded-xl border border-emerald-200 bg-emerald-50 dark:border-emerald-500/30 dark:bg-emerald-500/10 p-6 text-center text-emerald-800 dark:text-emerald-300">
        Te hemos enviado un correo con un link de confirmación.
        <br />
        Revísalo (también la carpeta de spam) y haz click para activar la
        suscripción.
      </div>
    );
  }

  if (status.kind === "already") {
    return (
      <div className="rounded-xl border border-blue-200 bg-blue-50 dark:border-blue-500/30 dark:bg-blue-500/10 p-6 text-center text-blue-800 dark:text-blue-300">
        {status.confirmed
          ? "Ya estabas suscrito y confirmado con ese email."
          : "Ya solicitaste la suscripción con ese email. Confirma desde el correo que te enviamos."}
      </div>
    );
  }

  return (
    <>
      <form onSubmit={handleSubmit} className="flex flex-col gap-3 sm:flex-row">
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
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="tu@email.com"
          className="flex-1 rounded-lg border border-border bg-bg px-4 py-3 text-sm text-fg-strong placeholder:text-muted-fg focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
        />
        <button
          type="submit"
          disabled={status.kind === "loading"}
          className="rounded-lg bg-primary-soft px-6 py-3 text-sm font-medium text-primary-fg transition hover:bg-primary disabled:opacity-60"
        >
          {status.kind === "loading" ? "Enviando..." : "Suscribirse"}
        </button>
      </form>

      {status.kind === "error" && (
        <p role="alert" className="mt-3 text-sm text-red-600 dark:text-red-400">
          {status.message}
        </p>
      )}

      <p className="mt-4 text-pretty text-sm text-muted-fg">
        Responsable: {RESPONSABLE.nombre}. Usamos tu correo solo para enviarte
        la newsletter, y puedes darte de baja cuando quieras. Más información
        en{" "}
        <a
          href="/privacidad"
          className="text-fg-soft underline underline-offset-2 hover:text-fg-strong"
        >
          Privacidad
        </a>
        .
      </p>
    </>
  );
}
