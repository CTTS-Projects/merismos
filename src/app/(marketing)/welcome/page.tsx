import type { Metadata } from "next";
import { Landing } from "@/components/landing/landing";
import { allowedEmails } from "@/lib/env";
import { legalDetails } from "@/lib/legal";

// Signed-out visitors see this page at "/" (src/proxy.ts rewrites to it).
export const metadata: Metadata = {
  title: { absolute: "Merismos: know your next marketing move" },
  description:
    "Merismos reads your website, customers and ads, then tells you the one thing to do next. Nothing changes until you say yes.",
  alternates: { canonical: "/" },
};

export default function WelcomePage() {
  const { company, email, complete } = legalDetails();
  return (
    <Landing
      signupOpen={allowedEmails() === null}
      company={complete ? company : null}
      contactEmail={complete ? email : null}
    />
  );
}
