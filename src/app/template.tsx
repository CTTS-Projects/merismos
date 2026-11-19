// Route entrance is CSS-driven so content stays visible even before (or without) hydration.
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="route-frame">{children}</div>;
}
