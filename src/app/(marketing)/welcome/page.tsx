import type { Metadata } from "next";
import { Landing } from "@/components/landing/landing";
import { allowedEmails } from "@/lib/env";
import { legalDetails } from "@/lib/legal";

// Signed-out visitors see this page at "/" (src/proxy.ts rewrites to it).
export const metadata: Metadata = {
  title: { absolute: "Merismos: grow on evidence, not guesswork" },
  description:
    "Merismos reads your website, listens to your customers and checks your ads every day, then tells you in plain words the one thing to do next. Nothing changes until you say yes.",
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
