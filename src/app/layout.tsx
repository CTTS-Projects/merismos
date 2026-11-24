import type { Metadata } from "next";
import { hanken } from "@/lib/fonts";
import { siteUrl } from "@/lib/site";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: {
    default: "Merismos: know your next marketing move",
    template: "%s · Merismos",
  },
  description:
    "Merismos reads your website, customers and ads, then tells you the one thing to do next. Nothing changes until you say yes.",
  applicationName: "Merismos",
  openGraph: { siteName: "Merismos", type: "website", url: "/" },
  twitter: { card: "summary_large_image" },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={hanken.variable}>
      <body>{children}</body>
    </html>
  );
}
