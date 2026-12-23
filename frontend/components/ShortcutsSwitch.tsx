"use client";

import { useEffect, useState } from "react";

import { setShortcutsOn, shortcutsOn } from "@/lib/shortcuts";

export function ShortcutsSwitch() {
  const [on, setOn] = useState(true);

  useEffect(() => setOn(shortcutsOn()), []);

  return (
    <label className="inline-flex min-h-11 cursor-pointer items-center gap-2.5">
      <input
        type="checkbox"
        checked={on}
        onChange={(e) => {
          setOn(e.target.checked);
          setShortcutsOn(e.target.checked);
        }}
        className="h-5 w-5 accent-fg-strong"
      />
      Usar los atajos en este navegador
    </label>
  );
}
