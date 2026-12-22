"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getViewer } from "@/lib/data/viewer";
import { NO_BUSINESS, SETUP_LATER_COOKIE, withLater } from "@/lib/setup";

/** "Finish later": show the full menu for this business from now on. The steps stay on Home. */
export async function finishSetupLater() {
  const viewer = await getViewer();
  const id = viewer.mode === "live" ? viewer.workspace?.id ?? NO_BUSINESS : NO_BUSINESS;
  const store = await cookies();
  store.set(SETUP_LATER_COOKIE, withLater(store.get(SETUP_LATER_COOKIE)?.value, id), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 365,
    path: "/",
  });
  redirect("/");
}
