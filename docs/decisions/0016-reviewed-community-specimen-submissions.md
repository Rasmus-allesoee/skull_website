# ADR 0016: Reviewed community specimen submissions

- **Status:** Accepted — approved by the owner on 2026-12-01 together with [the specimen submission plan](../plans/specimen-submission-system.md).
- **Date:** 2026-11-30.
- **Owners:** Project maintainer.
- **Plan:** [Specimen submission system](../plans/specimen-submission-system.md).

## Context

The owner wants one submission system that both they and external contributors use to add specimens, replacing hand-edited CSV files. Submissions must be checked live, reviewed, and then published with as little manual work as possible.

The current architecture has no backend, uploads, accounts or runtime writes. [ADR 0001](0001-static-first-nextjs.md) names direct contributions as a review trigger, and the implementation plan's deferred backlog lists their prerequisites. The site runs on Vercel Hobby. The owner's standing constraint for the 3D work was zero paid infrastructure. Free tiers relevant here block rather than bill when exhausted (Vercel Blob and functions, GitHub Actions on private repositories without a payment method).

On 2026-11-30 the owner decided that every submission needs their one-click approval before publication, that photo quality rules warn while technical rules block, which fields are required (with family as the minimum identification), and that any mammal or bird may be submitted.

## Decision

1. Add a narrow hosted intake to the existing Next.js application: Node route handlers under `/api/submissions/*` and a client-island form at `/contribute/submit`. Public pages stay statically generated, and normal builds still make no network calls.
2. Photos upload directly from the browser to a dedicated **private Vercel Blob store**, using short-lived tokens scoped to one submission path, content type and size. The store is transient: originals are deleted once processed, and candidates at publication.
3. Run checks, background removal and preview generation in GitHub Actions in a **private review repository**. Each submission becomes one pull request there. Merging it is the owner's approval. The review repository never holds personal data.
4. On approval, a serialized workflow allocates `TAX-`/`SPEC-` IDs, writes canonical files and media through the same pure ingest code used by the local package mode, and opens a pull request in the public repository. That pull request merges automatically when the required checks pass, and Vercel deploys `main` as today.
5. Contributors have no accounts. An email confirmed by link and an HMAC-signed status link identify a submission. *Amended 2026-12-06 (plan section 16, Q7): the email is confirmed by a six-digit code typed into the form before Submit, so no submission waits on a link.* Turnstile, rate limits, quotas, a circuit breaker below free-tier limits and a manual kill switch protect the intake.
6. Personal data (email, private notes, rate-limit keys) lives only in the private Blob store under a retention schedule. It never enters any Git repository, review report or public workflow log.
7. One shared, versioned rule registry validates submissions in the browser, on the server and in processing. The server never trusts client results.
8. Community specimens carry an explicit record source and are labelled publicly.

## Consequences

### Positive

- The site gains contributions without a database, a custom login system or a second source of truth: Git and the existing validators remain authoritative.
- The owner reviews with GitHub's authentication, two-factor protection, notifications, mobile app and audit history.
- Everything runs inside free tiers that pause instead of billing.
- The same ingest code serves local package mode and hosted mode, so the owner's workflow improves before any backend is deployed.

### Costs and constraints

- The site now operates a runtime write path, secrets, a private repository, a GitHub App and scheduled retention. These need runbooks and rotation.
- Free-tier limits cap throughput (roughly 130–200 submissions a month before measurement). Exceeding them pauses intake for up to 30 days unless the owner later chooses to pay.
- Route-specific CSP for the form adds third-party origins (GBIF, iNaturalist, Turnstile, the upload endpoint, map tiles) to two routes only.
- Contributor terms, a privacy-notice update and GDPR-conscious retention become ongoing obligations.

## Alternatives considered

- **Automatic publication:** rejected by the owner (OD1); unreviewed content would be public.
- **Custom admin page with its own authentication:** deferred; more security surface than GitHub review for one curator.
- **Review in the public repository:** rejected; it would expose unreviewed content permanently through pull-request references.
- **Database or backend-as-a-service:** rejected for now; a second source of truth and new operations. Revisit under ADR 0002's triggers.
- **Cloudflare Worker with R2:** not the baseline; R2 is usage-billed beyond its allowance and Workers Free has little CPU per request for image work.
- **Email or GitHub issue forms only:** no live validation, manual transcription, and GitHub accounts exclude most contributors. Email remains the fallback.

## Follow-up and review triggers

- Accepted with the plan at Gate 0. Gate 5 records measured capacity and the security review in the plan and project status; a measurement that contradicts this decision needs a new ADR.
- Separate ADRs are expected for per-record canonical files (superseding ADR 0002's source format), off-Git specimen media (superseding ADR 0003 for photographs) and specimen-level redirects (amending ADR 0005).
- Revisit if volume exceeds the free tiers, more than one curator reviews, the free-tier terms change, or contributors need accounts.
