"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { applyPalette, PALETTE_STORAGE_KEY, PALETTES, type PaletteKey } from "@/lib/palettes";

/** Temporary, development only: try each colour option on any screen. */
export function PaletteSwitcher() {
  const [current, setCurrent] = useState<PaletteKey>("cobalt");

  useEffect(() => {
    let saved: string | null = null;
    try {
      saved = localStorage.getItem(PALETTE_STORAGE_KEY);
    } catch {
      saved = null;
    }
    const match = PALETTES.find((palette) => palette.key === saved);
    if (match) {
      applyPalette(match.key);
      setCurrent(match.key);
    }
    const onChange = (event: Event) => setCurrent((event as CustomEvent<PaletteKey>).detail);
    window.addEventListener("merismos-palette", onChange);
    return () => window.removeEventListener("merismos-palette", onChange);
  }, []);

  return (
    <div className="palette-switcher" role="group" aria-label="Try a colour">
      <Link href="/palettes">Colour</Link>
      {PALETTES.map((palette) => (
        <button
          key={palette.key}
          type="button"
          title={palette.name}
          aria-label={palette.name}
          aria-pressed={current === palette.key}
          style={{ background: palette.accent }}
          onClick={() => applyPalette(palette.key)}
        />
      ))}
    </div>
  );
}
