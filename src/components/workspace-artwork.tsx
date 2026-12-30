import Image from "next/image";

const NOTES = { src: "/workspace/customer-notes.webp", width: 500, height: 269 };
const COMPARISON = { src: "/workspace/comparison-sheets.webp", width: 500, height: 294 };
const PROOFS = { src: "/workspace/ad-proofs.webp", width: 500, height: 337 };
const SUMMARY = { src: "/workspace/weekly-proof.webp", width: 500, height: 360 };

const ARTWORK = {
  "/": SUMMARY,
  "/ads": PROOFS,
  "/agent": NOTES,
  "/brand": PROOFS,
  "/business": NOTES,
  "/competitors": COMPARISON,
  "/content": PROOFS,
  "/customers": NOTES,
  "/guide": NOTES,
  "/knowledge": NOTES,
  "/onboarding": NOTES,
  "/outreach": NOTES,
  "/pages": PROOFS,
  "/planner": COMPARISON,
  "/publicity": PROOFS,
  "/reports": SUMMARY,
  "/tracking": SUMMARY,
  "/visibility": COMPARISON,
  "/your-business": NOTES,
};

export function WorkspaceArtwork({ pathname }: { pathname: string }) {
  const section = `/${pathname.split("/")[1] ?? ""}`;
  const artwork = ARTWORK[section as keyof typeof ARTWORK] ?? NOTES;

  return (
    <div className="workspace-artwork" aria-hidden="true">
      <Image {...artwork} alt="" unoptimized loading="eager" />
    </div>
  );
}
