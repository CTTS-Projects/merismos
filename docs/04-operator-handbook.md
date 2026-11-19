# Merismos operator handbook

This handbook explains the current product in everyday language. You do not need to understand AI models, email infrastructure, analytics, or software development.

## 1. What Merismos does

Merismos helps a business answer four questions:

1. Who is most likely to need what we sell?
2. What should we say to them, based on real evidence?
3. Can the system carry out that work safely within our limits?
4. Did the work create useful conversations, sales opportunities, or revenue?

It does this by keeping one approved description of the business, proposing focused experiments, operating approved work, and recording what happened.

The current repository is a polished, functional product foundation. Sign-in, live website analysis and the Knowledge screen run on real data once their keys are added (see [Phase 1 setup](05-phase-1-setup.md)); every other screen shows sample data and says so. CRM, prospect-data, sending and calendar providers still need credentials and production adapters before real outreach should be enabled.

## 2. Start the product

You need Node.js 22 or newer.

From the Merismos folder, run:

```bash
npm install
npm run dev
```

Then open [http://localhost:3000](http://localhost:3000) in a browser.

Useful commands:

```bash
# Check TypeScript without creating a build
npm run typecheck

# Run policy tests
npm test

# Create the production build
npm run build

# Run that production build
npm start
```

## 3. Your first complete journey

### Step 1 — Create a workspace

Open **New workspace** in the left navigation.

Enter the company's website, such as `yourcompany.com`, and choose **Build the preview**.

What happens:

- Merismos builds a draft description of the business.
- It separates facts from assumptions.
- It proposes three markets that might fit.
- It drafts one example message.
- It does not contact anyone.

With a Claude API key, the analysis is live. Merismos reads up to seven pages of the site (with Firecrawl if configured, otherwise a built-in reader that respects robots.txt). Claude drafts the twin, and every quoted claim is checked against the page text before it's shown. Without a key, the screen shows clearly labelled sample output.

### Step 2 — Inspect the preview

Check three things:

1. **What we understood:** Is the offer and sales motion broadly right?
2. **Adjacent markets:** Does the selected group genuinely share the problem you solve?
3. **First-touch preview:** Does every claim sound like something you could prove?

Select each market to compare it. Choose **Use this as the starting point** when the direction is sound. This does not authorize sending; it only accepts the draft Business Twin.

### Step 3 — Correct the Business Twin

Open **Knowledge**.

The Business Twin is the approved operating brief shared by every agent. It contains:

- what the company sells;
- the primary buyer;
- the problem and promised outcome;
- customer proof;
- positioning and brand boundaries;
- claims the system must never make.

Review the claim and evidence registry below it.

- **Approved:** safe to use within its recorded limits.
- **Inferred:** useful as a hypothesis, but not safe as a public claim.
- **Disputed:** sources disagree or the claim lacks independent support.
- **Expired:** previously approved evidence is no longer current.

Your job is to approve truth, not polished wording. An agent can rewrite wording later, but it cannot responsibly invent proof.

### Step 4 — Choose a focused market

Open **Markets**.

Each square represents a group of similar companies, connected to your approved offer in the centre. Node size follows fit score, but a bigger square is not automatically the better first test. Select a square and inspect:

- the fit score;
- the estimated number of companies and contacts;
- the evidence supporting the fit;
- the risks that could weaken the result;
- the proposed message angle.

A fit score is not a guarantee. It summarizes how well the market matches the approved criteria. Start with one narrow market whose reason to buy is easy to explain.

Choose **See companies** when you want to inspect who belongs in the audience. Choose **Design experiment** when the market is clear enough to test.

### Step 5 — Understand an experiment

Open **Experiments**.

An experiment is a disciplined attempt to answer one question. It should always have:

- a hypothesis: what you expect and why;
- a target market;
- a treatment: the thing being changed;
- a primary metric;
- a minimum amount of evidence;
- a decision date or rule;
- a control or comparison where practical.

Select any experiment row to open its detail panel.

Do not call a treatment a winner merely because its number is currently higher. The detail panel shows when enough evidence has been collected. Merismos keeps incomplete results labeled as incomplete.

The filters mean:

- **Needs review:** waiting for a person before external work changes.
- **Running:** actively collecting data.
- **Complete:** a decision has been recorded, including stopped and unsuccessful tests.

Negative results remain useful because they prevent future agents from repeating the same weak idea.

### Step 6 — Operate outreach

Open **Outreach**.

The top control shows:

- whether sending is active;
- when the next sending window begins;
- today's spend and daily limit;
- the monthly cap;
- whether budget autopilot is allowed;
- the button that pauses every campaign send.

**Budget autopilot** may distribute approved spend only between campaigns that are already eligible. It cannot exceed the daily or monthly project cap.

**Pause all sends** stops new outbound messages. It does not delete history, prevent incoming replies, or stop suppression updates.

The Signal inbox ranks conversations by likely commercial value. Select a reply to see:

- the prospect and company;
- the reply classification;
- the model confidence;
- whether a human is required;
- the original conversation;
- the proposed response;
- which approved facts support the response.

Read every draft that is marked **Human required**. Legal, security, pricing negotiation, complaints, ambiguous intent, and other high-risk conversations should never depend on an automatic response.

### Step 7 — Read results honestly

Open **Measurement**.

Merismos deliberately separates three types of truth.

#### Delivery truth

What the sending provider directly observed: queued, sent, delivered, bounced, replied, or unsubscribed.

#### Funnel truth

What the CRM says happened later: meeting held, qualified opportunity created, deal won or lost, and revenue recorded.

#### Causal truth

The estimated outcome that would not have happened without the experiment. This normally needs a persistent control or holdout and enough time/data.

“Attributed pipeline” means an opportunity is connected to a Merismos touch. It does not prove Merismos caused the entire opportunity. The interface will say **Pending** when incremental effect cannot yet be estimated.

Check **Measurement quality** before trusting recommendations. Missing CRM outcomes, duplicate events, stale sources, or unresolved refunds can change the conclusion.

### Step 8 — Set the boundaries

Open **Governance**.

Autonomy is assigned separately for each capability:

- **Observe:** read and explain only.
- **Draft:** prepare work but never perform the external action.
- **Approve to act:** wait for a person before each material action.
- **Guarded autopilot:** act only inside an approved scope, budget, and policy.

There is intentionally no single “make everything autonomous” switch.

Hard controls are checked immediately before an external action. They include:

- suppression lists;
- jurisdiction and recipient eligibility;
- daily/monthly budget limits;
- sender identity approval;
- claim evidence and expiry;
- sender-domain health.

### Emergency stop

Use **Emergency stop** when all external work must halt immediately.

It blocks:

- outbound sends;
- automatic replies;
- publishing;
- budget changes;
- other external writes.

It does not block inbound webhooks, audit records, or the ability to inspect the product. That makes it possible to understand the incident while keeping external activity stopped.

## 4. The Operator screen

The **Operator** screen is the place to begin each working day.

The four metrics at the top summarize qualified pipeline, useful replies, held meetings, and total experiment cost.

The large panel below the metrics is the **Decision Spine**. It makes the reasoning chain visible:

1. **Evidence:** what was measured.
2. **Agent decision:** what Merismos proposes.
3. **Your approval:** the exact external change requiring permission.
4. **Expected outcome:** what the change should help the experiment learn.

Choose **Approve** only if the evidence, scope, budget, and maximum exposure make sense. Choose **Hold** to keep collecting evidence without the proposed change. **Undo** returns the decision to the pending state in this foundation build.

Below the spine:

- **Experiments in motion** shows the active learning portfolio.
- **Conversations with signal** shows the replies most likely to deserve attention.

## 5. A simple operating rhythm

### Every morning — 5 to 15 minutes

1. Open Operator.
2. Read the evidence behind the proposed decision.
3. Approve, hold, or inspect it.
4. Open replies marked **Needs you**.
5. Confirm no sender-health or measurement warning is active.

### During the day

Keep meeting and opportunity stages accurate in the CRM. Downstream business outcomes are more useful learning signals than opens and clicks.

### Every week

1. Read the measurement review.
2. Stop weak experiments that have reached their decision rule.
3. Scale only treatments eligible under the declared rule.
4. Review inferred or expiring Business Twin evidence.
5. Approve one next experiment rather than launching many unrelated changes.

### Every month

1. Review all-in cost, pipeline, and won revenue.
2. Inspect compliance, suppression, and sender-health trends.
3. Export or review the audit log.
4. Revisit the ICP and claims if the business, pricing, or product changed.

## 6. What the important metrics mean

| Metric | Plain-language meaning |
|---|---|
| Eligible contact | A person who passed fit, exclusion, suppression, jurisdiction, and data-use checks |
| Delivered | The receiving provider accepted the message; it does not prove the person read it |
| Qualified reply | A relevant reply that advances or usefully redirects the conversation |
| Held meeting | A scheduled meeting that actually occurred |
| Opportunity | A CRM record that meets the company's qualification definition |
| Qualified pipeline | Total value of qualified opportunities connected to the experiment |
| All-in cost | Data, research, generation, sending, media, and other tracked provider costs |
| Cost per qualified reply | All-in cost divided by qualified replies, not all replies |
| Attributed result | A result connected to an experiment touch |
| Incremental result | The estimated result caused by the experiment compared with what otherwise would have happened |

## 7. Common mistakes to avoid

- Do not approve inferred statements as facts merely because they sound plausible.
- Do not target the largest possible audience first.
- Do not change the audience, message, landing page, and budget simultaneously if you want to learn which change mattered.
- Do not optimize for open rate; privacy protections make it unreliable and it is not a business outcome.
- Do not send to existing customers or active opportunities unless a deliberate customer workflow allows it.
- Do not treat a vendor's attribution number as proof of incremental revenue.
- Do not turn on automatic replies for ambiguous or high-stakes conversations.
- Do not ignore unsubscribe, complaint, bounce, or sender-health warnings.
- Do not expand to a new country until the policy for that recipient type and channel has been reviewed.

## 8. What is live in this build

Implemented:

- Next.js 16 App Router product shell;
- responsive desktop/mobile navigation;
- restrained page and state animations with reduced-motion support;
- interactive Operator approvals;
- functional URL-analysis API contract and onboarding flow;
- Business Twin and evidence registry;
- interactive market map;
- filterable experiment registry;
- outreach send controls, inbox, and reply drafts;
- animated measurement surfaces;
- autonomy controls and emergency stop;
- in-product plain-language guide;
- deterministic send-policy module and tests;
- strict TypeScript and production build.

Provider integration work remaining before production outreach:

- team invitations and roles beyond a single owner;
- licensed company/contact data;
- HubSpot and calendar OAuth;
- approved sending infrastructure;
- webhook ingestion and reconciliation;
- full suppression, consent/lawful-basis, and jurisdiction policy store;
- billing and usage metering;
- production monitoring and security review.

## 9. Troubleshooting

### The website preview says “Sample output”

No Claude API key is configured, so the result is generated locally. Add `ANTHROPIC_API_KEY` to `.env.local` (or Vercel) and restart.

### A claim says “Not found”

Claude quoted text that isn't on the page it cited. The claim stays *Inferred* and can't be approved automatically. Approve it yourself only if you know it's true.

### A campaign is paused

Check, in this order:

1. Is Emergency stop active?
2. Is the project daily budget zero or exhausted?
3. Has the monthly cap been reached?
4. Is the sender/domain healthy?
5. Does the audience need review after a targeting change?
6. Is billing or a connector unavailable?

### Merismos will not auto-reply

This is normally correct when confidence is low, the class requires a human, the response contains an unsupported claim, automatic replies are disabled, or the review delay has not passed.

### A metric differs from the CRM

Check data freshness, cohort dates, currency, opportunity definition, deleted/merged CRM records, refunds, and whether the metric is attributed or incremental. Do not manually “correct” an event without preserving the original and the correction.

### Animations are reduced or absent

Merismos respects the operating system's **Reduce motion** accessibility preference. Turn that setting off only if motion is comfortable for you.

## 10. Glossary

- **Agent:** a bounded software worker that performs a specific marketing task.
- **Business Twin:** the approved, sourced description of the business and its boundaries.
- **Claim registry:** the list of statements the product may or may not use publicly.
- **Connector:** a controlled link to another system such as a CRM or calendar.
- **Control/holdout:** an eligible group that does not receive the treatment, used for comparison.
- **Experiment:** a declared hypothesis, treatment, metric, and decision rule.
- **Fit score:** a summary of how well a company or market matches approved criteria.
- **Guardrail:** a safety/quality metric that can stop an otherwise promising experiment.
- **Guarded autopilot:** permission to act within exact limits without repeated approval.
- **Idempotency:** protection that prevents a retry from performing the same external action twice.
- **Incrementality:** the additional result caused by the work.
- **Policy:** deterministic rules controlling what may happen.
- **Provenance:** where a fact or contact came from and how it may be used.
- **Suppression:** a permanent do-not-contact instruction.

## 11. Recommended next implementation sequence

1. ~~Add PostgreSQL persistence, authentication, and workspace tenancy.~~ Done in Phase 1.
2. ~~Replace the development analyzer with a crawler plus evidence snapshots.~~ Done in Phase 1.
3. Integrate HubSpot read-only for customers, opportunities, and suppressions.
4. Add a licensed data partner behind the company/contact abstraction.
5. Integrate a contractually suitable sending provider in shadow/draft mode.
6. Run design-partner evaluation before enabling real sends.
7. Add webhook reconciliation, calendar booking, and CRM write-back.
8. Enable limited external action only after compliance, security, and deliverability review.

That order preserves the product's central promise: evidence and governance exist before autonomy.
