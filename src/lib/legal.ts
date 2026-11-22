/**
 * Who runs this copy of Merismos, for the privacy, terms and data-deletion
 * pages. Set COMPANY_LEGAL_NAME and CONTACT_EMAIL; until then the pages show
 * a clear placeholder rather than a made-up company.
 */
export function legalDetails() {
  const company = process.env.COMPANY_LEGAL_NAME?.trim();
  const email = process.env.CONTACT_EMAIL?.trim();
  return {
    company: company || "[Your company's legal name]",
    email: email || "[contact email]",
    complete: Boolean(company && email),
    updated: "22 November 2026",
  };
}
