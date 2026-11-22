"use client";

import { useRouter } from "next/navigation";
import { applyPalette, type PaletteKey } from "@/lib/palettes";

export function UsePalette({ palette }: { palette: PaletteKey }) {
  const router = useRouter();
  return (
    <button
      type="button"
      className="pal-try"
      onClick={() => {
        applyPalette(palette);
        router.push("/");
      }}
    >
      Try it everywhere
    </button>
  );
}
