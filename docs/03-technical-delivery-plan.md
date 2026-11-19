# Merismos technical delivery plan

## 1. Architecture objective

Build a multi-tenant, event-driven control plane for marketing work. The system must support long-running jobs, third-party failures, human approval delays, idempotent retries, spend limits, and complete replayable audit history.

The core architectural rule is:

> Models may recommend and generate; deterministic services authorize and mutate external state.

## 2. Proposed system shape

```mermaid
flowchart TB
  UI[Next.js web app] --> API[TypeScript API / BFF]
  EXT[API, webhooks, scoped MCP] --> API
  API --> AUTH[Identity, tenancy, policy]
  API --> PG[(PostgreSQL + pgvector)]
  API --> WF[Temporal workflow service]
  WF --> AG[Agent runtime / skill executor]
  WF --> CON[Connector workers]
  AG --> LLM[Model gateway]
  AG --> PG
  CON --> SAAS[CRM, calendar, analytics, data, sending]
  CON --> OUT[(Object storage)]
  CON --> BUS[Transactional outbox / queue]
  BUS --> EVT[Event normalization]
  EVT --> PG
  EVT --> CH[(ClickHouse when required)]
  OBS[Logs, traces, evals, cost ledger] -. observes .-> API
  OBS -. observes .-> WF
  OBS -. observes .-> AG
  KILL[Budget, suppression, emergency stop] -. gates .-> WF
  KILL -. gates .-> CON
```

### 2.1 Recommended stack

| Layer | Initial choice | Reason |
|---|---|---|
| Repository | pnpm + Turborepo, TypeScript | Shared contracts, fast iteration, independent deployables |
| Web | Next.js App Router + React | Strong full-stack UI ecosystem; server rendering for preview/onboarding |
| API | Fastify with OpenAPI and Zod/TypeBox contracts | Explicit service boundary, high throughput, generated clients |
| Primary data | PostgreSQL 17 with row-level security | Transactions, relational domain integrity, tenant isolation |
| Semantic retrieval | pgvector initially | Avoid premature separate vector infrastructure |
| Durable workflows | Temporal Cloud or self-hosted Temporal | Human waits, retries, signals, timers, idempotency, visible state |
| Queue/outbox | PostgreSQL transactional outbox → managed queue | Prevent dual-write loss; introduce Kafka/Redpanda only when event volume justifies it |
| Analytics | PostgreSQL initially; ClickHouse for high-volume touch/event facts | Keeps MVP simple while preserving a scale path |
| Object storage | S3-compatible encrypted storage | Source snapshots, exports, creative assets, large connector payloads |
| Cache/rate limits | Redis | distributed throttles, short-lived cache, provider quotas |
| Agent runtime | TypeScript workers; isolated Python service only for mature statistical/ML jobs | One language at first, Python where its ecosystem is genuinely needed |
| Models | Provider-neutral gateway | routing, retries, structured output, cache, cost, safety, and eval hooks |
| Observability | OpenTelemetry + managed logs/traces/metrics + Sentry | End-to-end correlation across API, workflows, tools, and providers |
| Infrastructure | Terraform; managed Postgres, Temporal, Redis, object store | Reproducible environments and lower early operational load |

Do not adopt microservices for organizational fashion. Begin with a modular API, separate workflow/connector workers, and hard domain boundaries. Extract services where scale, security, or deployment independence requires it.

## 3. Domain model

### 3.1 Tenancy and identity

- `organization`
- `workspace` (a brand/client boundary)
- `user`, `membership`, `role`, `service_account`
- `api_key` with workspace/action scopes
- `connector_installation` and encrypted `credential_ref`

Agency client workspaces must never share source documents, contact records, embeddings, prompts containing customer facts, or model caches.

### 3.2 Business truth and evidence

- `business_twin` and immutable `business_twin_version`
- `fact` with type, normalized value, status, valid dates, and confidence
- `source` and `source_snapshot`
- `evidence_link` joining facts/claims to exact source spans
- `claim` with approval, channel/region constraints, and expiry
- `brand_rule`, `prohibited_topic`, `proof_asset`
- `customer_theme`, `objection`, `desired_outcome`, `language_snippet`

### 3.3 Market and people

- `segment`, `segment_version`, `fit_criterion`
- `company`, `company_identity`, `company_signal`
- `person`, `employment`, `contact_point`
- `contact_provenance`, `verification_result`, `permitted_use`
- `audience`, `audience_membership`
- `suppression_entry`, `consent_record`, `lawful_basis_record`

Prefer stable internal IDs and keep provider identifiers in identity tables. Never make email address the primary key.

### 3.4 Experiments and activation

- `experiment`, `hypothesis`, `treatment`, `holdout`, `assignment`
- `campaign`, `sequence`, `sequence_step`
- `message`, `message_render`, `asset`, `variant`
- `sender_domain`, `mailbox`, `sender_health_snapshot`
- `touch`, `delivery_event`, `conversation`, `conversation_message`
- `meeting`, `crm_account`, `crm_contact`, `crm_opportunity`
- `conversion_event`, `revenue_event`
- `budget_policy`, `spend_ledger`, `usage_cost`

### 3.5 Agents, approvals, and audit

- `skill_definition`, `skill_version`, `tool_definition`
- `agent_run`, `run_step`, `tool_call`
- `decision` with inputs, policy version, confidence, rationale, and alternatives
- `approval_request`, `approval_decision`
- append-only `action_ledger`
- `eval_case`, `eval_run`, `eval_result`

The action ledger stores intent and result separately. A provider timeout after an attempted send must not be recorded as definitely unsent until reconciled.

## 4. Canonical event model

All external events are ingested in their raw form, stored with a checksum, then normalized.

Minimum envelope:

```json
{
  "event_id": "evt_...",
  "organization_id": "org_...",
  "workspace_id": "ws_...",
  "type": "outreach.reply_received.v1",
  "occurred_at": "2026-11-17T12:00:00Z",
  "received_at": "2026-11-17T12:00:03Z",
  "source": "sending_partner",
  "source_event_id": "provider-id",
  "subject": {"type": "person", "id": "per_..."},
  "experiment_id": "exp_...",
  "campaign_id": "cmp_...",
  "payload": {},
  "schema_version": 1
}
```

Requirements:

- unique `(source, source_event_id)` where available;
- deterministic fallback dedupe key;
- schema registry and backward-compatible evolution;
- original payload retained with retention controls;
- dead-letter handling and replay;
- source clock-skew and late-arrival monitoring;
- no destructive mutation of historical facts; corrections are new events.

The browser and server should share a stable event ID for conversion deduplication. Identity resolution must be explicit and confidence-scored rather than silently merging people.

## 5. Agent runtime design

### 5.1 A skill is a versioned contract

Each skill declares:

- purpose and allowed use cases;
- typed input/output schemas;
- required evidence and freshness;
- tools and minimum permission scopes;
- deterministic preconditions;
- prompt/instruction version;
- evaluation rubric and minimum score;
- policy risk class;
- approval requirements;
- maximum token/tool/spend budget;
- compensation or rollback behavior where possible.

A skill cannot add tools at runtime. Connector credentials are exchanged for task-scoped capability tokens.

### 5.2 Workflow pattern

Use durable workflows such as:

`ResearchBusiness → ExtractFacts → VerifyClaims → HumanApproveTwin`

`DraftSegment → SourceCandidates → ScoreFit → ApplyExclusions → HumanApproveAudience`

`RenderMessages → Moderate → ComplianceCheck → HumanApproveLaunch → ScheduleTouches`

`ReceiveReply → Classify → PolicyRoute → Draft/Delay/Send/Escalate → SyncCRM`

`ClosePeriod → ReconcileCosts → JoinOutcomes → Analyze → DraftReport → VerifyCitations`

Every external write follows:

1. load current state;
2. evaluate deterministic policy;
3. create a decision and planned action;
4. obtain approval when required;
5. reserve budget/usage;
6. write using an idempotency key;
7. reconcile provider result;
8. append action outcome;
9. emit normalized event.

### 5.3 Model gateway

The gateway provides:

- structured outputs validated against schemas;
- model routing by task risk/complexity;
- timeouts, retries, and circuit breakers;
- prompt/tool version tracking;
- stable separation of static/cacheable instructions and dynamic context;
- redaction and data-residency controls;
- token and currency cost;
- provider fallbacks that do not silently lower safety/quality requirements;
- online/offline evaluation hooks.

Retrieval must prefer approved facts and cite source IDs. The model must be able to return “insufficient evidence” without being penalized.

### 5.4 Memory boundaries

- Business memory: approved Business Twin facts.
- Episodic memory: actions and outcomes from prior experiments.
- Working memory: current workflow state.
- Conversation memory: only the relevant prospect thread and approved context.

Do not expose unrelated prospects or other workspaces to a model call. Summaries must preserve IDs, amounts, dates, approvals, and unresolved contradictions.

## 6. Policy and safety architecture

The policy service runs before enrichment, message rendering, scheduling, and send time. Send-time rechecking matters because a recipient may unsubscribe after a message was queued.

Decision shape:

```text
allow | deny | require_approval | require_missing_evidence
```

Inputs include organization policy, user role, autonomy level, action type, channel, region, recipient/entity classification, consent/lawful basis, suppression state, frequency, claim status, sender health, balance, daily/monthly budget, and experiment state.

Hard controls cannot be overridden by prompt instructions. Examples:

- suppression hit;
- prohibited jurisdiction/category combination;
- exhausted budget;
- disabled connector or revoked credential;
- domain-health circuit breaker;
- unapproved sender identity;
- organization emergency stop.

Use Open Policy Agent or a typed in-application policy module initially. Whichever is selected, policy versions and evaluation traces must be stored with each decision.

## 7. Connector architecture

### 7.1 Connector contract

Each connector implements only the relevant capabilities:

- OAuth/install and token refresh;
- permission discovery;
- health/status;
- backfill with cursors;
- webhook verification and ingestion;
- normalized read operations;
- idempotent write operations where provider support allows;
- rate-limit and retry metadata;
- deletion/export hooks;
- provider-specific reconciliation.

### 7.2 Connector order

> **Superseded (19 Nov 2026):** connectors now follow the phases in [the full system plan](06-full-system-plan.md) §4.

1. Website crawler and file import.
2. HubSpot CRM.
3. Google/Microsoft calendar.
4. One licensed company/contact data partner behind an abstraction.
5. One sending-infrastructure partner.
6. Slack notifications.
7. Salesforce after HubSpot semantics are stable.
8. GA4 and Search Console.
9. CMS/landing deployment.
10. Meta Ads and Google Ads, initially read-only.

### 7.3 API and MCP

Expose a public REST API and webhooks after internal domain contracts stabilize. MCP should begin read-heavy:

- read Business Twin and approved claims;
- search segments/companies within purchased/licensed entitlements;
- inspect experiments, results, and blockers;
- draft a proposed experiment;
- read conversations requiring attention.

Writes such as launch, send, publish, or budget change should return an approval request unless policy explicitly permits execution. External agents must never receive raw long-lived provider credentials.

## 8. Email infrastructure: staged build-versus-buy

### Stage 1 — partner-backed sending

Use an approved sending/cold-outreach infrastructure provider that contractually supports the use case. Build Merismos' own campaign, policy, budget, content, experiment, and outcome layers. Integrate provider domains/mailboxes or customer-connected accounts.

Benefits: fastest path to validation; avoids prematurely owning procurement, DNS automation, mailbox reputation, bounce processing, and abuse operations.

### Stage 2 — infrastructure control plane

Add domain procurement, DNS record orchestration, mailbox provisioning, authentication validation, warming status, rotation, reputation telemetry, and provider failover—but continue using underlying mailbox providers.

### Stage 3 — selective vertical integration

Only after sufficient volume and specialist staffing, build deeper deliverability systems: seed testing, blocklist monitoring, complaint loops, automatic quarantine, sender-pool allocation, and dedicated abuse operations.

Do not use a transactional provider whose acceptable-use policy excludes the traffic. Gmail's current bulk-sender requirements include authentication, DNS, TLS, RFC-compliant formatting, DMARC, low spam rates, and one-click unsubscribe for relevant traffic. Those should be minimum engineering controls, not a growth optimization.

## 9. Measurement architecture

### 9.1 Semantics layer

Define canonical metrics as code:

- eligible contact;
- attempted/sent/delivered touch;
- reply and qualified positive reply;
- meeting booked and held;
- qualified opportunity;
- won revenue, gross profit, refund/churn adjustment;
- experiment exposure and holdout;
- all-in cost.

Metric definitions are versioned. Reports state the definition version and data freshness.

### 9.2 Experiment service

Capabilities:

- deterministic/random assignment;
- persistent assignment across devices/contacts where appropriate;
- sample-ratio mismatch detection;
- power and minimum detectable effect calculator;
- sequential-testing policy selected in advance;
- multiple-comparison handling where relevant;
- guardrail monitoring;
- explicit stop reasons;
- geo-test matching and contamination checks later.

An LLM may explain results, but statistical computation is deterministic code with test fixtures.

### 9.3 Optimization

Do not begin with reinforcement learning. Start with conservative rules and offline simulation:

- minimum sample and time window;
- quality and deliverability guardrails;
- Bayesian or frequentist uncertainty intervals;
- maximum daily allocation delta;
- exploration floor;
- human-approved eligible set;
- automatic rollback on guardrail breach.

Only train predictive models when labels reflect downstream outcomes and leakage is controlled.

## 10. Security, privacy, and reliability

### Tenant isolation

- organization/workspace IDs on every tenant row;
- PostgreSQL RLS plus application authorization;
- separate object-store prefixes and KMS context;
- cache keys include tenant boundary;
- embeddings and model caches never cross tenants;
- automated isolation tests in CI.

### Secrets and access

- cloud KMS-backed secrets manager;
- OAuth tokens encrypted and accessible only to connector workers;
- short-lived task capability tokens;
- least-privilege scopes;
- user-visible connector access log and instant revocation;
- API keys hashed, scoped, rotated, and optionally IP-restricted.

### Data lifecycle

- classification for account, contact, communication, analytics, and model data;
- configurable retention and deletion;
- source license/usage restrictions stored with records;
- DSAR search/export/delete pipeline;
- backups with tested restoration and deletion propagation strategy;
- no provider model training on customer data unless explicitly contracted/approved.

### Reliability targets for beta

- 99.9% API/control-plane availability;
- emergency stop acknowledged immediately and propagated to provider queues within 60 seconds;
- no double sends under retry/failover tests;
- RPO ≤ 15 minutes, RTO ≤ 4 hours initially;
- webhook lag and reconciliation alerts;
- degraded read-only mode when a write dependency is unhealthy.

## 11. Evaluation and testing

### 11.1 Layered test strategy

- Unit tests: policies, budgets, state transitions, metric calculations, schemas.
- Property tests: idempotency, deduplication, allocation bounds, suppression invariants.
- Contract tests: connectors against recorded/sandbox provider responses.
- Workflow tests: virtual time, retries, approval delays, cancellation, compensation.
- Security tests: tenant escape, broken object authorization, secret leakage.
- Agent evals: fixed and adversarial cases with human-reviewed rubrics.
- Shadow mode: run decisions without acting and compare with operator choices.
- Canary: tiny eligible traffic with strict caps before broader autonomy.
- Reconciliation tests: ledger versus provider versus CRM counts.

### 11.2 Initial quality gates

- Fact extraction: ≥95% precision for claims labeled source-verified.
- Fit reasoning: evidence attached to 100% of scored criteria; human accept rate tracked by segment.
- Message quality: no unsupported claim, prohibited content, or wrong company/person identity in the launch sample.
- Reply classification: class-specific thresholds; auto-send only where precision is ≥99% on a sufficiently representative validation set.
- Suppression: zero known suppressed sends in tests and production.
- Spend: zero budget-overrun actions; reservations reconciled.
- Reporting: every numerical statement links to a query/result snapshot; hypotheses are labeled.

Never use one aggregate “agent accuracy” score. False positives have different costs by capability.

## 12. Delivery plan and backlog

### Milestone 0 — Repository and platform skeleton (week 1)

- monorepo, lint/type/test/build pipeline;
- local/dev/staging environments;
- identity and organization/workspace model;
- PostgreSQL migrations and RLS baseline;
- OpenTelemetry and error tracking;
- ADR template and threat-model template.

### Milestone 1 — Business Twin preview (weeks 2–3)

- bounded crawler with robots/terms controls;
- source snapshots and evidence spans;
- structured fact extraction;
- approval/versioning UI;
- claim registry;
- model gateway and cost ledger;
- golden eval set covering at least 50 varied B2B sites.

### Milestone 2 — Markets and audience review (weeks 4–6)

- segment/criterion schema and explorer;
- data-provider abstraction and one provider;
- company/person identity and dedupe;
- CSV imports;
- fit scorer with per-criterion evidence;
- suppression and CRM customer/opportunity exclusions;
- jurisdiction/readiness blockers.

### Milestone 3 — Experiment and campaign launch (weeks 7–10)

- experiment registry;
- sequence/message versioning and multi-recipient preview;
- content moderation and evidence validator;
- policy/approval service;
- sending-provider integration;
- daily/monthly budgets and spend reservation;
- campaign state machine, stop/archive/emergency kill;
- delivery/bounce/unsubscribe webhook ingestion.

### Milestone 4 — Conversations and revenue (weeks 11–14)

- unified inbox;
- reply taxonomy and human labels;
- draft replies and escalation;
- delayed auto-reply for one narrow safe class;
- HubSpot bidirectional sync;
- calendar booking and owner routing;
- meeting/opportunity/revenue joins.

### Milestone 5 — Learning and external surface (weeks 15–18)

- campaign/segment cohort analysis;
- weekly grounded report;
- experiment comparison and decision rules;
- webhooks and public read API;
- scoped MCP beta;
- offline decision simulator;
- design-partner onboarding/export tooling.

## 13. Team and operating model

A credible first six-month team is six to eight people:

- product/technical founder;
- two product/full-stack engineers;
- one workflow/integrations engineer;
- one data/ML/evaluation engineer;
- one product designer/researcher;
- one deliverability/abuse specialist, initially fractional but involved before sending;
- privacy/security counsel and security engineering, fractional initially.

Add a data partnerships owner before attempting to build a proprietary contact graph. Deliverability and compliance cannot be deferred to a later “hardening” phase because they shape the data model and launch flow.

Operating cadence:

- weekly design-partner review based on recorded task outcomes;
- weekly agent-eval review, separated from product analytics;
- incident review for any mis-send, unsupported claim, overspend, or tenant-boundary issue;
- monthly cost and provider dependency review;
- feature flags and autonomy cohorting for every external-write capability.

## 14. Principal risks and mitigations

| Risk | Consequence | Mitigation |
|---|---|---|
| Scope expands to all eleven workflows | Slow, incoherent product | Outbound wedge; shared primitives; stage-gated channel expansion |
| Bad/illegally used contact data | Harm, fines, loss of trust | Licensed sources, provenance, permitted-use rules, suppression, counsel-approved geography policy |
| Agent invents facts or sends wrong identity | Brand damage | approved claim registry, evidence validator, multi-recipient preview, precision gates, human escalation |
| Retry causes duplicate external action | Duplicate sends/spend | idempotency keys, reservations, action ledger, provider reconciliation |
| Optimizer learns from noisy attribution | Scales the wrong work | CRM outcomes, event-quality score, holdouts, causal labels, minimum samples |
| Managed domains become blocklisted | Lost delivery | health telemetry, volume caps, quarantine, provider diversification, specialist ownership |
| Provider API or terms change | Outage or product invalidation | connector abstraction, contract monitoring, graceful degradation, exportability |
| Cross-tenant data leak | Existential security incident | RLS, scoped workers, cache isolation, automated security tests, least privilege |
| Unit economics collapse under deep research | Negative gross margin | cost ledger, cached approved research, tiered depth, hard run budgets, model routing |
| Users cannot trust autonomy | Low adoption or over-supervision | visible reasoning/evidence, progressive autonomy, replay, undo/stop, exception-based queue |

## 15. First 30 days: concrete output

1. Recruit five design partners in one geography and two adjacent B2B verticals.
2. Obtain counsel's written decision matrix for that geography/channel and select data/sending partners whose contracts allow the intended workflow.
3. Create 50-site Business Twin and 500-message evaluation sets before optimizing prompts.
4. Implement the repository skeleton, tenancy, source/evidence model, model gateway, cost ledger, and audit ledger.
5. Ship a non-sending URL preview that returns three evidence-backed segments and sample messages.
6. Observe users correcting the preview; turn corrections into structured labels and backlog data.
7. Finalize the qualified-pipeline event contract with the design partners' sales process.
8. Make the Phase 1 launch decision only when evidence precision, message quality, provider permissions, and the suppression path pass their gates.

The first milestone should impress through the quality and transparency of the preview—not through autonomous sending. That establishes the shared intelligence layer on which every later marketing workflow depends.
