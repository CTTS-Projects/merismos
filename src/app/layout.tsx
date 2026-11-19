import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell";
import { hanken } from "@/lib/fonts";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Merismos — Growth Control System",
    template: "%s · Merismos",
  },
  description:
    "A governed marketing operating system that turns evidence into measurable growth experiments.",
  applicationName: "Merismos",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={hanken.variable}>
      <body>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
