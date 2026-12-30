import { BrandMark } from "@/components/logo";

export function LoadingMark() {
  return <BrandMark className="brand-mark loading-mark" />;
}

export function WorkspaceLoader({ business, initial = false }: { business?: string; initial?: boolean }) {
  const className = business ? "workspace-loader is-switching" : initial ? "workspace-loader is-initial" : "workspace-loader";

  return (
    <div className={className} role="status">
      <div className="workspace-loader-content">
        <LoadingMark />
        <span>{business ? `Opening ${business}…` : "Loading workspace…"}</span>
      </div>
    </div>
  );
}
