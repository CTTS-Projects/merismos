import type { Metadata } from "next";
import { hanken } from "@/lib/fonts";
import { siteUrl } from "@/lib/site";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: {
    default: "Merismos: grow on evidence, not guesswork",
    template: "%s · Merismos",
  },
  description:
    "Merismos reads your website, listens to your customers and checks your ads every day, then tells you in plain words the one thing to do next.",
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
