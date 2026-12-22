"use client";

import { useEffect } from "react";

import { markRead } from "@/lib/readState";

/** Cliente component que marca un item como leído al montarse. */
export function MarkAsRead({ id }: { id: number }) {
  useEffect(() => {
    markRead(id);
  }, [id]);
  return null;
}
