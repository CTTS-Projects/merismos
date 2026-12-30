import { escapeHtml } from "./format.ts";
import { siteUrl } from "../site.ts";

export type EmailFooter = {
  company: string;
  postalAddress?: string;
  contactEmail?: string;
  note?: string;
  preference?: { label: string; url: string };
  privacyUrl?: string;
  website?: string;
};

export function merismosFooter(): EmailFooter {
  const website = siteUrl();
  return {
    company: process.env.COMPANY_LEGAL_NAME?.trim() || "Merismos",
    postalAddress: process.env.COMPANY_POSTAL_ADDRESS?.trim() || "Bishop Aboyade, Victoria Island",
    contactEmail: process.env.CONTACT_EMAIL?.trim(),
    privacyUrl: `${website}/privacy`,
    website,
  };
}

export function addEmailFooter(message: { html: string; text: string }, footer: EmailFooter) {
  const link = (label: string, address: string) => `<a href="${escapeHtml(address)}" style="color:#47413e;text-decoration:underline">${escapeHtml(label)}</a>`;
  const contact = footer.contactEmail ? link(footer.contactEmail, `mailto:${footer.contactEmail}`) : "";
  const links = [
    footer.website ? link("Website", footer.website) : "",
    footer.privacyUrl ? link("Privacy policy", footer.privacyUrl) : "",
    footer.preference ? link(footer.preference.label, footer.preference.url) : "",
  ].filter(Boolean);
  const html = `<div style="max-width:600px;margin:24px auto 12px;padding:16px;border-top:1px solid #e3dfd9;font-family:Helvetica,Arial,sans-serif;font-size:13px;line-height:1.6;color:#47413e">
<strong>${escapeHtml(footer.company)}</strong>${footer.postalAddress ? `<br>${escapeHtml(footer.postalAddress).replace(/\r?\n/g, "<br>")}` : ""}${contact ? `<br>${contact}` : ""}
${footer.note ? `<p style="margin:8px 0 0">${escapeHtml(footer.note)}</p>` : ""}
${links.length ? `<p style="margin:8px 0 0">${links.join(" &middot; ")}</p>` : ""}
</div>`;
  const text = [
    footer.company,
    footer.postalAddress,
    footer.contactEmail,
    footer.note,
    footer.website && `Website: ${footer.website}`,
    footer.privacyUrl && `Privacy policy: ${footer.privacyUrl}`,
    footer.preference && `${footer.preference.label}: ${footer.preference.url}`,
  ].filter(Boolean).join("\n");
  return {
    html: /<\/body\s*>/i.test(message.html) ? message.html.replace(/<\/body\s*>/i, (end) => html + end) : message.html + html,
    text: `${message.text.trimEnd()}\n\n--\n${text}`,
  };
}
