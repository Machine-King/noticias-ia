"use client";

import { useEffect, useState } from "react";

import { markRead, markUnread } from "@/lib/readState";

/** Marca la noticia como leída al abrirla y permite deshacerlo. */
export function MarkAsRead({ id }: { id: number }) {
  const [unread, setUnread] = useState(false);

  useEffect(() => markRead(id), [id]);

  function toggle() {
    if (unread) markRead(id);
    else markUnread(id);
    setUnread(!unread);
  }

  return (
    <button
      onClick={toggle}
      className="link inline-flex min-h-11 items-center sm:min-h-8"
    >
      {unread ? "Marcar como leída" : "Marcar como no leída"}
    </button>
  );
}
