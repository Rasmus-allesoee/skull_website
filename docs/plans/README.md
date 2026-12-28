# Implementation plans

This directory holds maintained plans for substantial features and migrations. Start with [AGENTS.md](../../AGENTS.md), [project status](../project_status.md), and the relevant section of the [implementation sequence](../implementation_plan.md).

| Plan | Status | Next action |
| --- | --- | --- |
| [Specimen 3D viewer](3d-specimen-viewer.md) | Approved 2026-11-13; released in v1.2.0 with five models on the free Cloudflare host (2026-11-30) | Real-device GPU acceptance; later models follow `pnpm models:publish` |
| [Specimen submission system](specimen-submission-system.md) | Approved 2026-12-01 with every recommendation (P1–P12); [ADR 0016](../decisions/0016-reviewed-community-specimen-submissions.md) Accepted; Gates 1–5 merged into `main` (#53) | Gates 0–8 released. Gate 9 implemented locally. Gate 3: the form in package mode at `/contribute/submit`, accepted 2026-12-04. Gate 4: cut-outs and photo processing, accepted 2026-12-06 ([ADR 0018](../decisions/0018-automatic-cutouts-python-worker.md)); the porpoise is ingested as `SPEC-0019`. Gate 5: hosted intake (email codes, private review repositories, self-merging publication; [setup record](specimen-submission-setup.md)), complete 2026-12-11 when the owner's production submission was published as `SPEC-0020`. Gate 6 merged as #62 and Gate 7 as #63. Use the [Gate 8 runbooks](specimen-submission-operations.md) for intake operations. Review Gate 9 on `codex/gate9-corrections` before rollout. |
| [Skull statistics](skull-statistics.md) | Approved 2026-12-23. Specimen panel with 24 sources ([ADR 0022](../decisions/0022-published-skull-references.md)) and the `/statistics` page ([ADR 0023](../decisions/0023-collection-statistics-page.md)) on `agent/skull-statistics` | Add the sources that need the owner to open them, then widen coverage |

## Queued, not yet planned

| Work | Recorded | When |
| --- | --- | --- |
| Documentation and workflow restructure. Many root `docs/` files date from the start of the project and are outdated or loosely placed (for example `implementation_plan.md`, `skull_comparison_page.md`, `competitive_audit.md`, `phase_6_migration_audit.md`). Replace them with a smaller, current documentation system and agent workflow | Owner request, 2026-12-02 | After every gate of the specimen submission system. Until then, fix inefficient documentation only where a change already touches it |

## Document boundaries

- Plans explain intent, constraints, implementation order, acceptance criteria, and unresolved evidence. They are living documents: correct them during implementation when discoveries change the approach.
- [Architecture decision records](../decisions/README.md) remain in `docs/decisions/`. Do not create another decision-record directory. Material decisions belong there; accepted ADRs retain their historical reasoning and are superseded explicitly when necessary.
- `docs/implementation_plan.md` owns the overall phase sequence. GitHub issues/milestones remain the implementation tracker; a plan's gates describe prerequisites and acceptance, not a second issue backlog.
- Product, architecture, data, and design contracts remain in their existing canonical documents. A proposed plan does not silently change those contracts. Promote agreed behavior into them during implementation.
- Owner prompts and historical briefs in `agent_context/` remain context. Do not move them, raw assets, or private evidence into this directory. Link to the relevant input and synthesize its requirements into the maintained plan.
- Every new plan must state its approval state, source inputs, boundaries, decisions and reasons, implementation gates, verification, and update procedure. Mark unmeasured assumptions explicitly.
- Update this index, `AGENTS.md`, and `docs/project_status.md` when a significant plan is added or its approval/completion state changes.
