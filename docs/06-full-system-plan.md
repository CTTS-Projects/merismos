# Full system plan: the 11 workflows + the Explee loop

This plan sets Merismos's scope. It takes everything that can be done from Dmitry Korzhov's 11-step "marketing engineering" thread (7 Nov 2026), merges it with the Explee-style loop (paste a website → segments → prospects → email → replies → meetings), and orders the work.

It replaces the channel order in [the blueprint](02-product-blueprint.md) §3.4 and §10, and the connector order in [the technical plan](03-technical-delivery-plan.md) §7.2. The principles in those documents still apply: one shared brain, approvals before risky actions, an audit trail, and honest measurement.

## 1. The shape of the system

Every workflow plugs into one loop. Nothing runs as a separate tool.

**Understand → Choose → Create → Launch → Measure → Learn**

- **Understand.** One shared brain that every agent reads from:
  - the Business Twin and approved claims
  - customers' own words
  - what competitors run
  - conversion data you can trust
  - true cost per customer
- **Choose.** Segments with fit scores, and experiments with the sample size worked out before they start.
- **Create.** Ad copy, images, video, landing pages and search pages. All of it is written only from approved claims, and quotes are checked the same way the Business Twin's are.
- **Launch.** Cold email, Google, Meta and LinkedIn ads, and lifecycle email. Every channel runs under the same approval rules, budget caps and stop button.
- **Measure.** Delivery, then pipeline, then the real added effect (incrementality). Each figure is labelled *observed*, *attributed* or *causal*.
- **Learn.** A weekly report explains what changed and proposes the next test, and the results feed back into the brain.

The thread's central point is the reason for this shape. Two agents with the same model and the same ad platform end up tied. The one with **better inputs** wins.

## 2. Every workflow, mapped

Verdicts:

- **Built**: already in the product.
- **Now**: needs only an AI key (xAI or Anthropic).
- **With access**: needs an account or an API approval.
- **Adapted**: doable, but changed for legal, platform or B2B reasons.

### Understand

| Source | Workflow | What Merismos does | Verdict |
|---|---|---|---|
| Explee 1–2 | Business Twin from a URL | Reads the site, drafts facts, claims, segments and the never-claim list, and checks every quote. | **Built** (Phase 1) |
| Thread 6 | Customer research from reviews | Takes your G2, Capterra and Trustpilot exports, sales-call transcripts, support tickets, win/loss notes and public App Store reviews. Claude groups them into the top 10 complaints and top 10 reasons to buy, with checked verbatim quotes. It then writes 50 hooks in customers' own words, which go to a customer-language library every agent uses. | **Now**, Adapted |
| Explee 2 + Thread 4 | Competitor research | Reads competitors' sites. Pulls competitors' ads from Meta's Ad Library API and keeps the ones that have run for 60+ days. Extracts their patterns: hook, offer, format and type of proof. Writes *new* ads from your own claims using those patterns, and uploads them paused. | Sites: **Now**. Ads: **With access**, Adapted |
| Thread 8 | Conversion tracking check | Scans your site for the Google tag, GA4, Meta pixel, LinkedIn Insight Tag and consent banner. Flags missing tags and likely double-counting. | **Now** |
| Thread 8 | Server-side conversions | Sends each conversion from the browser and from the server with the same event ID, so every event is counted once. Destinations: Meta Conversions API, Google (Data Manager API) and LinkedIn Conversions API. CRM stages (qualified, opportunity, won) go back too, so platforms optimise for pipeline instead of form fills. | **With access** |
| Thread 1 (inputs) | True cost per customer | Joins ad and email spend with HubSpot deals, across every channel. | **With access** (HubSpot) |

### Choose

| Source | Workflow | What Merismos does | Verdict |
|---|---|---|---|
| Explee 3 | Segments with fit scores | Three segments per twin, each with fit, risks and an angle. | **Built** |
| Thread 7, 10 | Experiment planner | Calculates the sample size before every test and says plainly when the budget is too small to detect anything. | **Now** |

### Create

| Source | Workflow | What Merismos does | Verdict |
|---|---|---|---|
| Thread 1, 6 | Ad copy and static ads | Writes three new versions of your best ad, plus hooks from customer language. Every claim is checked against the approved claims. Images come from an image-generation API, which is optional. | **Now** (copy) |
| Thread 3 | Video ads | Product demos, screen recordings with an AI voiceover, and motion-text ads, in 9:16 and 4:5, made in batches under a spending cap. Uses Veo, Kling or Seedance for video and ElevenLabs for voice. Merismos suggests how many variants your budget can actually test; B2B accounts rarely have the volume for 100. | **With access**, Adapted |
| Thread 7 | Landing pages that match the ad | Merismos hosts the pages on its own Vercel deployment under your subdomain (e.g. `go.yourcompany.com`). The headline and first section match the ad that was clicked. A/B tests start with a sample size set in advance. | **With access** (your DNS) |
| Thread 2 | Programmatic SEO | One page per spreadsheet row, built with real data and checked copy. A quality gate blocks any row without its own unique data. Pages publish to the same subdomain or your CMS. Search Console is watched for 60 days, and pages Google drops are flagged. | **With access** (Search Console) |
| Thread 5 | Visibility in AI answers | Every week, asks Claude and Grok (xAI) your real buyer questions through their APIs, with web search turned on. Logs which brands and links are cited and finds the gaps. Suggests rewrites for your 10 most important pages: a direct answer first, original numbers, a named author. Also generates `llms.txt` and schema markup. | **Now**: asks whichever assistants have a key. ChatGPT and Perplexity were swapped for Grok on 19 Nov 2026. Since 20 Nov 2026, Grok can also run every other AI step when there is no Claude key |

### Launch

| Source | Workflow | What Merismos does | Verdict |
|---|---|---|---|
| Explee 4–7 | Cold email | Prospects from a licensed data partner (Apollo) are verified and suppressed where needed, then written to and sent through Instantly. Replies are sorted by type. Meetings book through Cal.com, and everything syncs to HubSpot. | **Built 24 Nov 2026**: each business connects its own Instantly (sending) and Apollo (finding people); replies are sorted with suggested answers; meetings book through the owner's own link. **14 Dec 2026**: version B tests, HubSpot check before sending (customers, deals, unsubscribed), Cal.com meeting counts, and the agent reads and answers replies on its own by the owner's rules. Writing interested people into HubSpot is still to do |
| Thread 1 + Explee 8 | Ads agent | Google and Meta first, then LinkedIn, TikTok and X, then Microsoft. The thread's rules become settings you control; examples are listed below this table. Every action, with its reason, goes to Slack and the audit log. Each rule starts as a proposal you approve, and can run on its own once you trust it, always inside a daily cap and with a stop button. | **Built 14 Dec 2026** for Meta, Google, TikTok and X (the Agent page): pause, 20% raises, turn back on and new wording, each Off / Ask me / On its own, with daily caps, a 3-day wait between raises and a stop button. Reported by email and the audit log, not Slack |
| Thread 9 | Lifecycle email | The B2B version: onboarding for signups and trials, prompts to start using the product, "gone quiet" emails, and follow-up after demos. Runs through Klaviyo, Customer.io or HubSpot. A 10% holdout group never receives the flows, so their added revenue can be measured. | **With access**, Adapted |

The ads agent's rules, as examples you can change:

- Pause an ad when cost per customer is over 3× target after enough conversions.
- Raise a budget by up to 20% after 3 winning days.
- Write 3 new versions of the best ad.

### Measure and learn

| Source | Workflow | What Merismos does | Verdict |
|---|---|---|---|
| Thread 10 | Incrementality | A planner for regional holdout tests: it picks matched regions and checks whether the test could detect anything at all. Also runs Meta conversion-lift studies where the account qualifies. Compares the result with what each platform's own reporting claims. | **Now** (planner); **With access** (lift studies), Adapted |
| Thread 10 | Marketing mix modelling | Meridian or Robyn, run in a separate Python worker. | Later. Needs about two years of weekly spend and outcome data |
| Thread 11 | Weekly report | Every Monday: last week against the week before, what changed and why, and the next test to run, posted to Slack and email before anyone logs in. Every figure is labelled observed, attributed or causal. | **Now** (Slack webhook) |

## 3. What Merismos won't do as written in the thread

| Thread idea | Why not | What it does instead |
|---|---|---|
| "UGC-style" video ads with AI people presenting as customers | The FTC's rule on fake reviews and testimonials (in force since Oct 2024) covers AI-generated ones, and the FTC is enforcing it. | Product demos, screen recordings, motion text and voiceovers. Real customer quotes only with permission. |
| Scraping Amazon, G2, Trustpilot or the Meta Ad Library website | Breaks those sites' terms. Reddit's API needs a separate commercial agreement. | Official APIs, your own exports, licensed data. |
| Rebuilding each competitor ad for your product | Copies protected expression and risks repeating their claims. | Learns the patterns, then writes from your own approved claims. |
| An agent raising budgets every hour with nobody watching | One bad data day can burn the budget. | Rules start as proposals. Each can run on its own once trusted, under caps, with a stop button. |
| Judging ads after 50 conversions each | Most B2B accounts never reach 50 per ad. | Rules work at campaign level on qualified leads, and Merismos says when there's too little data to judge. |
| Hundreds of pages from a thin spreadsheet | Google indexes thin pages slowly and later removes them. | A quality gate: every page needs its own real data. |
| Tracking AI Overviews in Google | Google offers no API for it. | Claude and Grok through their APIs. Note that answers through an API can differ from what people see in the apps. |

## 4. Build order

The order follows two rules. Build what needs no new accounts while the platform approvals are pending. And make the inputs good before agents act on them.

| Phase | What you get | What you need to get |
|---|---|---|
| **1 — Twin** (done) | Sign-in; website → Business Twin with checked quotes; approvals; audit log | Claude key, Supabase |
| **2 — Better inputs** (built 19 Nov 2026) | Customer research, AI-answer visibility, competitor research (sites), tracking check, test planner, weekly report, and an Ads screen showing all six platforms | Nothing new. A Slack webhook and an xAI key are optional. |
| **3 — Ads, read-only** (Meta, HubSpot, ad drafts, Monday report and legal pages built 20 Nov 2026; Meta pause and budget changes with approval pulled forward from Phase 4; Google and Ad Library still to do) | Google and Meta connected; one view across platforms; a daily audit; ad drafts from claims and patterns; HubSpot for true cost per customer; competitor ads from Meta's Ad Library | Google Cloud project (Explorer, then Basic access), Meta developer app, HubSpot service key |
| **4 — Act with approval** | The ads agent applies approved changes and runs its rules; LinkedIn, TikTok and X connected; landing pages; server-side conversions; cold email with replies and booking | A subdomain, Apollo, Instantly and Cal.com keys, Meta business verification, LinkedIn, TikTok and X API approvals |
| **5 — Scale** | Programmatic SEO with Search Console; video ads; lifecycle email; Microsoft Ads; incrementality tests; marketing mix modelling once there's enough data | Search Console, a video API and ElevenLabs keys, Klaviyo or Customer.io, a Microsoft Ads developer token |

**Start the slow approvals during Phase 2.** Meta business verification, Google brand verification and the LinkedIn, TikTok and X API approvals all take days to weeks, and none of them needs code from us. Step-by-step instructions and what to send back: [the ads access checklist](07-ads-access-checklist.md).

## 5. Where it lives in the app

The navigation now has five groups. Screens that exist are in *italics*.

- **Operate:** *Home*, *New workspace*
- **Understand:** *Knowledge* (twin and claims), *Customers* (research), *Competitors*, *AI visibility*
- **Grow:** *Markets*, *Outreach*, *Ads* (Google, Meta, LinkedIn, TikTok, X, Microsoft), Creative, Pages (landing and SEO), Lifecycle
- **Learn:** *Experiments*, *Test planner*, *Tracking*, *Measurement*, *Reports*
- **Control:** *Governance*, *Guide*

## 6. Access facts this plan relies on (checked 19 Nov 2026)

- **Google Ads:**
  - Developer tokens were retired on 9 Sept 2026. Access now follows your Google Cloud project.
  - Explorer is usually approved automatically, with 2,880 production operations a day.
  - Basic follows minutes after brand verification, with 15,000 a day.
  - Standard requires a manual review of about 10 business days and the Required Minimum Functionality rules.
- **Google conversions:** since 15 June 2026, new integrations must upload offline conversions through the Data Manager API, not the Ads API.
- **Meta:**
  - Since 4 May 2026 the access tiers are called *Limited* and *Full* (previously Standard and Advanced).
  - Full Access needs 500+ Marketing API calls in 15 days and an error rate under 15%.
  - Managing other businesses' ad accounts needs app review and business verification.
  - Meta's official ads connector for AI tools (MCP) can read and change campaigns, and has been open to all developers since 16 July 2026.
- **Meta Ad Library API:** returns ads that reached people in the EU or UK, and political ads. It has no spend data for commercial ads, and ads shown only outside the EU and UK aren't available through it.
- **LinkedIn:** the Development tier reads unlimited ad accounts and edits up to 5. The Standard tier needs an application, and requests for reporting only are refused.
- **TikTok:** the Marketing API needs a developer account and an app review (a few days, sometimes weeks). A sandbox ad account is available while you wait.
- **X:** the Ads API is approved separately for each app through X's access form, case by case, and can take weeks. It uses OAuth 1.0a. The general X API moved to pay-per-use in February 2026.
- **Reddit:** commercial use of its API needs a separate agreement.

Sources:

- [The thread (mirror)](https://teapaw.org/korzhov_dm/status/2118984135846883733)
- [Google Ads API onboarding, Sept 2026](https://developers.google.com/ads/blog/posts/2026/09/new-onboarding-experience-for-google-ads-api)
- [Google Ads API access levels](https://developers.google.com/google-ads/api/docs/access-levels?hl=en)
- [Google: offline conversion changes](https://developers.google.com/ads/blog/posts/2026/05/changes-to-offline-click-conversion)
- [Meta access-tier update](https://developers.meta.com/blog/updates-to-ads-management-standard-access-feature/)
- [Meta ads MCP opened to all apps](https://ppc.land/meta-opens-ads-mcp-to-any-app-cutting-integration-code-to-zero/)
- [What the EU ad repositories return](https://adlibrary.com/posts/eu-dsa-ad-repositories-developers)
- [LinkedIn Marketing API tiers](https://learn.microsoft.com/en-us/linkedin/marketing/integrations/marketing-tiers)
- [FTC fake-review enforcement](https://searchengineland.com/ftc-fake-reviews-testimonials-445209)
- [Reddit commercial API terms explained](https://www.redditapis.com/blogs/reddit-api-commercial-use-licensing-explained-2026)
- [X Ads API getting started](https://docs.x.com/x-ads-api/getting-started)
- [TikTok API approval guide (third-party)](https://bundle.social/blog/tiktok-api-approval)
