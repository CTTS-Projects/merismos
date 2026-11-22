/**
 * Colour options, each named after a historically rare pigment. Temporary:
 * once one is picked it becomes the default in globals.css and this file,
 * the /palettes page and the switcher go.
 */
export type PaletteKey = "cobalt" | "tyrian" | "cinnabar" | "malachite" | "ultramarine";

export const PALETTES: { key: PaletteKey; name: string; accent: string; ink: string; canvas: string; story: string; feel: string }[] = [
  {
    key: "tyrian",
    name: "Tyrian purple",
    accent: "#862461",
    ink: "#1d1419",
    canvas: "#f6f2ee",
    story: "The most precious dye of the ancient Mediterranean: about 10,000 sea snails for one gram. Rome kept it for emperors.",
    feel: "Rich and serious. It matches the Greek name, and no marketing tool uses it.",
  },
  {
    key: "cinnabar",
    name: "Cinnabar",
    accent: "#b5321e",
    ink: "#1b1512",
    canvas: "#f6f2ec",
    story: "Red ground from a mercury ore, used on imperial Chinese lacquer and the walls of Pompeii's finest villas.",
    feel: "Bold and confident. It gets noticed.",
  },
  {
    key: "malachite",
    name: "Malachite",
    accent: "#0b6b4e",
    ink: "#0f1a16",
    canvas: "#f1f4f0",
    story: "Green ground from a copper stone, prized since ancient Egypt.",
    feel: "Calm. It reads as growth and money.",
  },
  {
    key: "ultramarine",
    name: "Ultramarine",
    accent: "#2b31b0",
    ink: "#10131d",
    canvas: "#f3f3f0",
    story: "Ground from lapis lazuli. In the Renaissance it cost more than gold.",
    feel: "Deep and trustworthy. The closest to what you have now.",
  },
  {
    key: "cobalt",
    name: "Cobalt (current)",
    accent: "#2f55d4",
    ink: "#121314",
    canvas: "#f5f5f3",
    story: "What Merismos uses today.",
    feel: "Clean and familiar, but many software brands use a blue like it.",
  },
];

export const PALETTE_STORAGE_KEY = "merismos-palette";

export function applyPalette(key: PaletteKey) {
  if (key === "cobalt") delete document.documentElement.dataset.palette;
  else document.documentElement.dataset.palette = key;
  try {
    localStorage.setItem(PALETTE_STORAGE_KEY, key);
  } catch {
    // Private windows can refuse storage; the choice still applies to this page.
  }
  window.dispatchEvent(new CustomEvent("merismos-palette", { detail: key }));
}
