# Merismos

Merismos is planned as an agentic marketing operating system: a governed set of AI agents that turns a company's website, customer evidence, market data, and revenue signals into measurable growth experiments.

The recommended entry point is intentionally narrower than the final vision:

> Paste a website, approve a market and message, and launch a compliant outbound experiment whose results are tied back to pipeline and revenue.

That wedge borrows Explee's excellent one-input onboarding and autonomous outbound loop, then extends it with the deeper thesis from Dmitry Korzhov's marketing-engineering thread: proprietary inputs, reliable conversion data, experiments, causal measurement, and an auditable learning system are the durable advantage—not generic AI-generated copy.

## Planning package

- [Research synthesis](docs/01-research-synthesis.md) — analysis of the tweet thread, Explee teardown, competitive context, and the conclusions Merismos should carry forward.
- [Product blueprint](docs/02-product-blueprint.md) — positioning, users, product surfaces, autonomy model, business model, metrics, compliance, and phased roadmap.
- [Technical delivery plan](docs/03-technical-delivery-plan.md) — system architecture, domain model, agent runtime, build-versus-buy choices, testing, operations, and delivery milestones.
- [Plain-language operator handbook](docs/04-operator-handbook.md) — installation, first-run journey, every product area, metrics, routines, safety controls, troubleshooting, and glossary.
- [Phase 1 setup](docs/05-phase-1-setup.md) — keys, Supabase (via Vercel or directly), database migration, and how the live website analysis works.
- [Full system plan](docs/06-full-system-plan.md) — every feasible workflow from the thread merged with the Explee loop, what Merismos won't do as written, and the build order.
- [Ads access checklist](docs/07-ads-access-checklist.md) — step-by-step setup for Google, Meta, LinkedIn, TikTok, X and Microsoft Ads, and exactly what to send back from each.

## Executive recommendation

Do not build all eleven marketing workflows at once. Build the shared intelligence and control plane once, prove it through a B2B outbound wedge, and then add landing-page, SEO/GEO, creative, lifecycle, and paid-media agents as additional execution channels.

The first commercially useful release should do seven things well:

1. Build a versioned “Business Twin” from a URL and approved source material.
2. Discover and score ICP segments with visible evidence.
3. Source or import prospects and enforce suppression/compliance policy before enrichment.
4. Generate evidence-grounded messages with claim and brand-safety checks.
5. Launch through a sending-infrastructure partner with budgets, reviews, and a universal stop control.
6. Classify replies, route uncertainty to a person, and book meetings.
7. sync outcomes to CRM and measure qualified pipeline and revenue, not merely sends or replies.

Research current as of **17 November 2026**. Vendor performance figures in these documents are identified as vendor claims and should not be treated as independently verified benchmarks.
