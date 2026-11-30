# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Internal teams at a B2B SaaS company operating the business day to day across four permissioned roles:

- **Super Admin (VP / Platform & Security Lead)**: Owns full platform governance, live RBAC entitlement policies, subscription plans, security posture, and compliance audit exports.
- **Org Admin (RevOps / Operations / Engineering Lead)**: Provisions and manages team members (within non-Super Admin boundaries), operates feature rollouts and API credentials, and reviews billing and audit trails.
- **Growth Analyst (Data / FP&A / Product Analytics)**: Analyzes MRR movements, retention cohorts, channel unit economics, runs 12-month ARR scenario forecasts, and exports CSV snapshots.
- **Executive Viewer (Leadership / Board Advisory)**: Monitors executive SaaS KPIs, revenue trajectory, and account health read-only without exposure to administrative controls.

## Product Purpose

NexusAdmin serves as an internal SaaS control plane where leadership, RevOps, analysts, and administrators track recurring revenue health and govern organizational access from one place. Success means operators can diagnose revenue movement, retention shifts, and at-risk accounts quickly while guaranteeing that every role sees and mutates only what its live permissions allow — with an unbroken audit trail of every action.

## Positioning

Unlike standalone BI dashboards (which lack native access governance) or generic CRUD admin templates (which separate analytics from security), NexusAdmin unifies **SaaS Revenue Intelligence** (MRR/ARR velocity, movement decomposition, retention cohorts, channel ROI, and interactive ARR forecasting) with **Zero-Trust RBAC & Immutable Audit Logging** inside one enforcement layer. Permission edits take effect immediately across both server API routes and interface controls, and every mutation, report export, and blocked `403` access attempt is automatically recorded in the same audit stream.

## Operating Context

- Internal web dashboard used in recurring executive check-ins, RevOps pipeline/renewal reviews, quarterly entitlement audits, seat provisioning, quota checks, and feature flag rollouts.
- Includes live cross-role persona simulation (top-bar RBAC switcher and command palette) so operators and reviewers can verify permission boundaries without leaving the session.
- Currently runs as a Next.js App Router application (`npm run dev` on port `3000`) backed by **PostgreSQL + Drizzle ORM** (15 relational tables, SQL migrations in `drizzle/`, ACID transactions via `node-postgres` when `DATABASE_URL` is configured, with automatic embedded local PostgreSQL via PGlite in `.data/pgdata` when running without Docker) and signed HTTP-only session cookies.

## Capabilities and Constraints

- **Confirmed existing capabilities**:
  - Executive Overview (`/`): MRR, ARR, NRR, active orgs, logo churn, tier/range filtering, MRR movement decomposition, regional velocity, enterprise account watchlist, and RBAC-gated CSV export.
  - Revenue Intelligence & Cohorts (`/analytics`): 6-month retention cohort matrix, acquisition channel attribution, and permission-gated 12-month ARR scenario forecaster.
  - Team Directory (`/users`): Search/filter directory, member invitations, inline role updates with privilege-escalation prevention, MFA status toggles, suspension/reinstatement, and member removal.
  - Live RBAC Policy Matrix (`/roles`): 4 roles × 16 granular permissions editable live by Super Admin with Super Admin lockout protection.
  - Billing & Quotas (`/billing`): Metered API event, seat, and storage usage tracking, plan tier and billing cycle management, and exportable invoice ledger.
  - Security & RBAC Audit Trail (`/audit`): Searchable, filterable compliance stream with severity tiers and RBAC-gated export.
  - Settings, Feature Flags & API Keys (`/settings`): Progressive rollout controls, scoped API key issuance/revocation, and SSO/MFA/IP allowlist/session TTL policies.
  - Workspace Authentication (`/login`, `/api/auth/*`): HMAC-SHA256 signed cookies, credential sign-in, persona switching, and explicit sign-out.
- **Open / undecided product decisions**:
  - External SSO/IdP integration (Okta, Entra ID) and real billing processor (e.g., Stripe) — not yet connected.
  - Production deployment target and domain — not yet specified.
  - Formal accessibility compliance target (e.g., WCAG AA audit commitment) — not yet formally mandated.

## Brand Commitments

- **Product name**: `NexusAdmin` (confirmed).
- **Color restraint (binding)**: Do not use neon, electric, or overly saturated colors anywhere across Light Mode, Dark Mode, charts, badges, or avatars; keep the entire interface in calm, matte mineral/architectural tones meeting WCAG AA contrast.

## Evidence on Hand

- **Structured demo dataset**: Seeded, internally consistent SaaS telemetry in `src/lib/seed.ts` (12 monthly revenue snapshots, 6 monthly cohorts, 5 acquisition channels, 4 regions, 7 sample accounts, 12 team members, 5 invoices, 4 feature flags, 3 API keys, and initial audit entries).
- **Automated verification**: Unit and API RBAC integration tests in `tests/rbac.test.ts` and `tests/api-rbac.test.ts`.
- **Absences (do not fabricate)**: There are no real customer metrics, live tenant records, customer logos, testimonials, case studies, press mentions, or certified compliance badges on hand. Future work must preserve the clear distinction that seeded metrics are structured demo data and must never invent real customer endorsements or claims.

## Product Principles

1. **Revenue visibility and access governance belong together**: Every operational workflow—whether exporting revenue cohorts or updating billing—is governed by the same live RBAC model and logged to the same audit trail.
2. **Server-verified least privilege over UI hiding**: Permissions are enforced at the API boundary first (`403` + audit entry); the interface communicates boundaries clearly rather than failing silently.
3. **Operational clarity over decorative noise**: Internal teams open NexusAdmin to make decisions quickly—numbers, statuses, deltas, and permission states must remain scannable and unambiguous.
4. **Honest data boundaries**: Demo seed data stays realistic and internally consistent for evaluation, without inventing fake customer testimonials, logos, or external certification claims.

