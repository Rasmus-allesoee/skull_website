# Implementation plans

This directory holds maintained plans for substantial features and migrations. Start with [AGENTS.md](../../AGENTS.md), [project status](../project_status.md), and the relevant section of the [implementation sequence](../implementation_plan.md).

| Plan | Status | Next action |
| --- | --- | --- |
| [Specimen 3D viewer](3d-specimen-viewer.md) | Approved 2026-11-13; local implementation and asset preparation complete | Review the concrete free asset release, authorize account/publication, verify live delivery, and complete device/release gates |

## Document boundaries

- Plans explain intent, constraints, implementation order, acceptance criteria, and unresolved evidence. They are living documents: correct them during implementation when discoveries change the approach.
- [Architecture decision records](../decisions/README.md) remain in `docs/decisions/`. Do not create another decision-record directory. Material decisions belong there; accepted ADRs retain their historical reasoning and are superseded explicitly when necessary.
- `docs/implementation_plan.md` owns the overall phase sequence. GitHub issues/milestones remain the implementation tracker; a plan's gates describe prerequisites and acceptance, not a second issue backlog.
- Product, architecture, data, and design contracts remain in their existing canonical documents. A proposed plan does not silently change those contracts. Promote agreed behavior into them during implementation.
- Owner prompts and historical briefs in `agent_context/` remain context. Do not move them, raw assets, or private evidence into this directory. Link to the relevant input and synthesize its requirements into the maintained plan.
- Every new plan must state its approval state, source inputs, boundaries, decisions and reasons, implementation gates, verification, and update procedure. Mark unmeasured assumptions explicitly.
- Update this index, `AGENTS.md`, and `docs/project_status.md` when a significant plan is added or its approval/completion state changes.
