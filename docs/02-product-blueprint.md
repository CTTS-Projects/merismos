# Merismos product blueprint

## 1. Product decision

### Vision

Merismos becomes the system where a company encodes how growth should work, grants bounded access to its commercial systems, and supervises agents that continuously research, launch, measure, and improve marketing experiments.

### Launch promise

> Paste your website. Merismos will map your market, draft a focused outbound experiment, and—after your approval—operate it within your budget while showing the qualified pipeline and revenue it creates.

### Initial ideal customer profile

Start with founder-led or lean B2B companies that have:

- roughly $100k–$10m ARR or an equivalent services business;
- a credible website and clear offer;
- contract values high enough that one qualified meeting matters;
- no mature SDR/RevOps engineering team;
- a CRM or at least a disciplined sales process;
- authority to run lawful B2B outreach in selected markets.

Good early verticals are B2B SaaS, agencies, professional services, recruiting, logistics, and specialized technology vendors. Avoid healthcare, consumer credit, political persuasion, gambling, age-restricted products, and other regulated/high-risk verticals in the first release.

### Why this wedge

- It has an observable unit of value within days rather than months.
- A website supplies enough information to produce an immediate preview.
- The channel can be metered and capped.
- Explee validates user appetite for removing sending-infrastructure complexity.
- The work establishes reusable primitives: evidence, segments, contacts, experiments, budgets, conversations, outcomes, and agent controls.

### Explicit non-goals for v1

- A general-purpose CRM.
- A full replacement for Google Ads, Meta Ads, Klaviyo, HubSpot, or a CMS.
- Self-hosted mailbox infrastructure from day one.
- Autonomous multi-channel outreach without jurisdiction-specific permission.
- A claim that an LLM alone can determine incrementality.
- Generating hundreds of low-quality SEO pages or creative variants merely to demonstrate volume.

## 2. Core jobs to be done

### Founder / growth lead

“Given what we sell and a safe budget, find a promising customer segment, run a high-quality test, tell me what happened, and surface only decisions that need me.”

### Marketing engineer / operator

“Give me composable workflows, reliable connectors, transparent state, evaluations, and controls so I can build better growth systems without stitching together ten brittle tools.”

### RevOps / sales lead

“Keep account ownership and suppression correct, send qualified conversations to the right person, and tie every experiment to pipeline stages and revenue.”

### Compliance / administrator

“Show who authorized each action, what evidence and legal basis were used, what was sent, and how to stop or delete it.”

## 3. The product model

Merismos should feel like one operator but be implemented as shared platform primitives plus specialized skills.

### 3.1 The Business Twin

The Business Twin is the approved, versioned representation of the customer's commercial reality. It contains:

- company identity, domains, products, offers, pricing, and regions;
- target customers and disqualifiers;
- customer problems, outcomes, objections, and buying triggers;
- proof: case studies, metrics, testimonials, certifications, and source dates;
- prohibited or unverified claims;
- brand voice and examples;
- funnel stages, conversion definitions, sales capacity, CAC/payback constraints;
- competitors and differentiators;
- connected data sources and their freshness.

Every field stores provenance and status: `inferred`, `user_approved`, `source_verified`, `disputed`, or `expired`. Agents may use inferred information to suggest strategy, but customer-facing claims require an approved evidence state.

### 3.2 The Market Graph

The Market Graph connects segments, companies, people, roles, signals, and evidence.

Key behaviors:

- semantic segment discovery plus structured filters;
- TAM estimates with confidence and data-source coverage;
- positive/negative fit criteria with per-criterion reasoning;
- account and person deduplication;
- time-stamped signals such as hiring, funding, technology, site engagement, or a role change;
- existing-customer, open-opportunity, partner, competitor, and suppression exclusion;
- contact provenance, verification, permitted-use policy, and correction status.

Fit should never be a naked score. Show evidence, missing information, and which criterion moved the result.

### 3.3 The Experiment Registry

Every action belongs to an experiment, even when an agent creates it. An experiment records:

- hypothesis and expected mechanism;
- target segment and exclusions;
- channel, treatment, and control/holdout policy;
- primary metric, guardrails, minimum sample, and decision date;
- assets, prompts/skill versions, and approvals;
- spend and operational cost;
- result, uncertainty, decision, and next hypothesis.

This registry is how the product avoids becoming a collection of disconnected automations.

### 3.4 Activation surfaces

> **Superseded (19 Nov 2026):** the channel order is now set by [the full system plan](06-full-system-plan.md), which adds every feasible workflow from the thread.

The order matters.

1. **Outbound email:** first-party/imported or licensed prospect data, generated copy, sequences, replies, booking.
2. **Landing experiments:** message-match variants tied to campaigns.
3. **Lifecycle email:** behavior-triggered journeys with consent and persistent holdouts.
4. **SEO/GEO:** evidence-backed briefs, entity/programmatic pages, citation monitoring, Search Console feedback.
5. **Creative intelligence:** customer-language mining, competitor pattern analysis, static/video variant pipelines.
6. **Paid-media operations:** read-only audits first; guarded budget and status changes only after measurement quality is proven.

### 3.5 Measurement and learning

Merismos needs three distinct truth layers:

- **Delivery truth:** sent, delivered, bounced, replied, unsubscribed.
- **Funnel truth:** qualified, meeting booked/held, opportunity created, won/lost, revenue and margin.
- **Causal truth:** the estimated incremental effect from randomized or quasi-experimental designs.

Do not collapse these into one “AI ROI” number. The UI should label results as observed, attributed, or incrementally estimated.

## 4. First-run user journey

### Stage A — Instant preview, no account required

1. User enters a URL.
2. Merismos crawls a bounded set of public pages.
3. Within roughly 90 seconds, it shows:
   - what the company appears to sell;
   - three possible ICP segments;
   - sample matching companies;
   - one sample email per segment;
   - inferred claims highlighted for confirmation.
4. The user corrects the result rather than completing a blank setup form.

No outreach occurs. Preview contacts should be masked unless licensing permits display.

### Stage B — Create the Business Twin

1. Verify work email and domain authority.
2. Approve or edit company, offer, customer problem, proof, and exclusions.
3. Connect CRM or upload customer/open-opportunity/suppression files.
4. Select target geographies; Merismos computes applicable policy requirements.
5. Choose calendar and human owner for qualified replies.

Progress is displayed as “readiness,” not a generic onboarding checklist:

- market readiness;
- evidence readiness;
- compliance readiness;
- sending readiness;
- measurement readiness.

### Stage C — Approve the first experiment

The user sees a review packet:

- hypothesis and segment;
- why each sample company fits;
- source and freshness of contacts;
- messages rendered for at least five varied recipients;
- claims and their evidence;
- sender identity/domain;
- schedule, follow-ups, daily budget, monthly cap;
- expected range, stated as a scenario rather than a guarantee;
- jurisdiction policy and suppression summary.

Launching this packet is a deliberate approval event.

### Stage D — Operate by exception

The home screen becomes an operator console:

- work in progress and current spend;
- experiments awaiting approval;
- conversations needing a person;
- policy or data-quality blockers;
- performance against sample/decision thresholds;
- actions taken with reason and rollback/stop controls.

### Stage E — Close the loop

The system syncs meeting, opportunity, won/lost, revenue, and loss-reason events from CRM. A weekly review says:

- what measurably changed;
- which facts support that statement;
- what is still uncertain;
- which experiment should stop, continue, or scale;
- the next proposed experiment and why.

## 5. Core product areas

### 5.1 Home / Operator

- Ask or instruct the operator in natural language.
- Show plans before execution when an action crosses a policy boundary.
- Present the action queue, blockers, spend, and result deltas.
- Link every narrative statement to underlying data.

### 5.2 Knowledge

- Business Twin editor with provenance and approval status.
- Customer-language library from calls, reviews, CRM notes, and surveys.
- Competitor and proof library.
- Claim registry with allowed channels/regions and expiry.
- Conflict detection when sources disagree.

### 5.3 Markets

- Segment explorer and TAM scenarios.
- Company/person results with criterion evidence.
- saved audiences and dynamic enrollment rules;
- import, enrichment, verification, and suppression;
- signal monitoring and account timelines.

### 5.4 Experiments

- hypothesis backlog prioritized by impact, confidence, effort, and risk;
- treatment/control design;
- asset and message review;
- status and decision thresholds;
- result notebook including null/negative results.

### 5.5 Campaigns / Outreach

- project and campaign budgets;
- sequences, localization, schedules, and sender pools;
- preview across multiple recipient archetypes;
- sending health and deliverability;
- unified inbox, classification, suggested reply, auto-reply delay;
- booking and routing;
- universal stop, archive, and emergency organization kill switch.

### 5.6 Measurement

- event-quality monitor and deduplication diagnostics;
- campaign → contact → meeting → opportunity → revenue lineage;
- cohort and segment performance;
- holdout and lift analysis;
- cost ledger including data, generation, sending, and media;
- fact/correlation/hypothesis labels on generated explanations.

### 5.7 Settings / Governance

- users, roles, service accounts, and API keys;
- connector permissions and data residency;
- autonomy levels by action type;
- budget and frequency policy;
- approved geographies/verticals;
- consent, lawful-basis, suppression, retention, DSAR, and export controls;
- complete audit log.

## 6. Agent system and autonomy

### 6.1 Specialist roles

The UI can present one operator while the runtime uses specialists:

- Business Analyst — builds and updates the Business Twin.
- Market Researcher — discovers segments and market evidence.
- Qualification Agent — scores company/person fit.
- Message Strategist — develops angles and sequences from evidence.
- Compliance Gate — applies deterministic jurisdiction and content policy.
- Campaign Operator — schedules and operates outreach within limits.
- Conversation Agent — classifies and drafts or sends replies.
- Measurement Agent — validates events and computes results.
- Experiment Scientist — checks power, analyzes tests, and proposes next tests.
- Reporter — summarizes facts and hypotheses with citations.

No specialist receives broad credentials by default. Tools are task-scoped and the orchestrator passes only the minimum data needed.

### 6.2 Autonomy ladder

| Level | Behavior | Example |
|---|---|---|
| 0 — Observe | Read and explain only | Audit CRM exclusions or campaign performance |
| 1 — Draft | Produce a proposal | Draft segment, message, landing variant, or reply |
| 2 — Approve to act | User reviews each material action | Launch the first campaign or publish a page |
| 3 — Guarded autopilot | Execute inside explicit policy | Send approved sequence up to $20/day; answer low-risk positive replies after 30 minutes |
| 4 — Bounded optimization | Reallocate within a portfolio cap | Move at most 10%/day between statistically eligible experiments |

Autonomy is granted per capability, not once for the whole product. A company may allow auto-replies but require approval for prospect selection, or allow pausing ads but not raising spend.

### 6.3 Mandatory human gates

- first launch in a channel or geography;
- a new sender identity or domain;
- a public claim without current approved proof;
- material target-definition change;
- budget increase beyond policy;
- sensitive or regulated category;
- negative, legal, security, procurement, pricing-negotiation, or ambiguous reply;
- experiment conclusion when sample/power requirements are unmet.

## 7. Compliance and trust as product features

This is a product specification, not a legal conclusion. Obtain counsel before production rollout.

### 7.1 Policy engine inputs

- sender and recipient jurisdictions;
- recipient/entity type where known;
- channel;
- data source and permitted use;
- consent or lawful-basis record;
- customer relationship and last interaction;
- suppression/objection state;
- content category and claims;
- sender identity and physical/contact details;
- required unsubscribe mechanism.

If required information is unavailable, default to no-send rather than asking an LLM to infer legality.

### 7.2 Non-negotiable controls

- organization-wide and global suppression lists checked immediately before every touch;
- one-click and human-readable unsubscribe where required, processed promptly;
- consent/lawful-basis evidence ledger;
- frequency caps across campaigns and channels;
- no-contact treatment for active customers/opportunities unless explicitly configured;
- data subject access, correction, deletion, and export workflows;
- retention rules by data class;
- sender authentication and domain alignment monitoring;
- spam complaint, bounce, and blocklist circuit breakers;
- clear identity and no deceptive impersonation;
- signed DPA/subprocessor register and documented controller/processor roles.

The UK ICO notes that B2B email rules differ for corporate subscribers versus sole traders and certain partnerships; the system cannot safely derive that distinction from an email string alone. Canada's CASL generally requires consent, identification, and unsubscribe for commercial electronic messages, subject to defined exceptions. These differences justify a real policy service rather than a checkbox in campaign setup.

## 8. Business model

### 8.1 Recommended pricing shape

Use a hybrid model:

- **Free simulation:** URL analysis, three candidate segments, masked prospect samples, and message previews. No sends.
- **Starter:** platform fee plus included execution credits; one workspace, limited active experiments, manual approval.
- **Growth:** larger credit pool, CRM sync, auto-reply, landing tests, advanced measurement, API/webhooks.
- **Agency:** multiple client workspaces, strict isolation, templates, consolidated billing, role controls.
- **Enterprise:** SSO/SCIM, audit export, custom retention/residency, private connectors, SLA, security review.

Credits map to actual costly work—deep research, contact enrichment, generation, rendering, and sends—but the product should always show approximate currency cost before launch.

### 8.2 Why not charge only per email or lead

- Per-email pricing can reward quantity and harm quality/deliverability.
- “Lead” is disputable and invites gaming.
- Meeting/revenue performance pricing creates attribution and refund disputes before measurement is mature.
- Platform value exists in knowledge, governance, measurement, and learning even when a user is not sending.

### 8.3 Unit economics instrumentation

Every run should record cost by provider and customer:

- model input/output/cache;
- browser or data-source call;
- company/contact search and enrichment;
- verification;
- generated image/video/audio;
- email mailbox/domain and send;
- storage and analytics;
- human support/review, where relevant.

Target a contribution margin above 70% at steady state, but optimize only after quality and compliance gates are met.

## 9. Metrics

### North-star metric

**Incremental qualified pipeline created per active customer per month**, with an attributed-pipeline fallback until causal estimates are statistically possible.

### Activation

- time from URL to useful preview;
- percentage that approve the Business Twin;
- time to first compliant experiment launch;
- percentage connecting CRM and suppression data;
- first qualified positive conversation within seven days.

### Customer value

- qualified positive reply rate;
- held meetings per 1,000 eligible contacts;
- meeting-to-opportunity and opportunity-to-won rates;
- qualified pipeline and won gross profit per dollar of all-in experiment cost;
- retained learning: percentage of new experiments that cite prior evidence/results.

### Trust and quality guardrails

- hard/soft bounce, complaint, unsubscribe, and domain-health rates;
- false-positive “hot lead” classification;
- unsupported-claim rate;
- duplicate/contact-policy violation rate;
- auto-reply reversal/escalation rate;
- data freshness and CRM sync lag;
- action rollback and emergency-stop frequency.

### Business

- preview-to-paid conversion;
- day-30/day-90 retained workspaces;
- gross margin and COGS by capability;
- net revenue retention;
- support minutes per active workspace;
- paid usage concentrated in experiments with verified downstream outcomes.

## 10. Phased product roadmap

> **Superseded (19 Nov 2026):** see [the full system plan](06-full-system-plan.md) §4 for the current build order.

### Phase 0 — Truth and safety foundation (weeks 1–3)

Deliver organization/workspace tenancy, Business Twin ingestion, evidence/claim model, audit ledger, policy/suppression service, connector framework, and cost metering.

Exit gate: a user can enter a URL, inspect sourced facts, correct them, and export a full versioned record. No system can send.

### Phase 1 — URL to approved outbound experiment (weeks 4–10)

Deliver segment discovery, fit evidence, CSV/partner data sourcing, enrichment/verification, message generation, review packet, sending-partner integration, budgets, basic dashboard, and manual inbox.

Exit gate: ten design partners can launch safely; no suppression or budget test fails; at least 80% of sample messages pass human quality review without material rewrite.

### Phase 2 — Revenue loop and guarded replies (weeks 11–16)

Deliver HubSpot first, calendar sync, reply classification/drafts, delayed auto-reply for narrow classes, pipeline/revenue events, weekly fact-grounded review, and quality evaluation harness.

Exit gate: more than 90% of experiment contacts and outcomes reconcile to CRM; reply classification meets class-specific precision thresholds; emergency stop completes within one minute.

### Phase 3 — Learning autopilot (weeks 17–24)

Deliver experiment backlog, segment/copy comparisons, minimum-sample rules, bounded portfolio allocation, dynamic audiences/signals, API/webhooks, and a read-heavy MCP surface.

Exit gate: automatic decisions reproduce approved offline policy, include evidence, respect caps, and can be replayed from the ledger.

### Phase 4 — Website and demand capture (months 7–9)

Deliver message-matched landing variants, first-party event SDK/server API, A/B assignment, Search Console/GA4 ingestion, programmatic SEO/GEO briefs and monitoring.

Exit gate: experiment results are reproducible, deduplicated, and explicitly labeled observed/attributed/causal.

### Phase 5 — Creative and paid-media operator (months 10–12+)

Deliver customer-language mining, competitor pattern library, creative batch pipeline, read-only ad audits, then restricted pause/budget operations.

Exit gate: conversion tracking meets quality requirements, account changes are dry-run tested, and the policy engine can stop action on anomalous spend or data.

## 11. Decisions to make before implementation expands

1. Which first geography is legally and commercially supported?
2. Which prospect-data and sending partners explicitly permit the intended use?
3. Is the first CRM HubSpot (recommended) or Salesforce?
4. Will early users bring domains/mailboxes, use a sending partner's managed accounts, or both?
5. Which verticals are prohibited or require review?
6. What precision threshold is required before any reply class can auto-send?
7. What is the product's definitive qualified-pipeline event and who controls it in CRM?
