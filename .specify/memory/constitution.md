<!--
Sync Impact Report
- Version change: template -> 1.0.0
- Modified principles:
  - Principle 1 -> I. Code Quality Is a Product Requirement
  - Principle 2 -> II. Tests Prove Behavior Before Merge
  - Principle 3 -> III. User Experience Must Stay Consistent
  - Principle 4 -> IV. Performance Budgets Are Part of the Definition of Done
- Added sections:
  - Delivery Standards
  - Decision Governance
- Removed sections:
  - None
- Templates requiring updates:
  - ✅ updated .specify/templates/plan-template.md
  - ✅ updated .specify/templates/spec-template.md
  - ✅ updated .specify/templates/tasks-template.md
  - ⚠ pending .specify/templates/checklist-template.md (no constitution-specific drift found; review when checklist usage expands)
- Follow-up TODOs:
  - None
-->
# Chrollo Constitution

## Core Principles

### I. Code Quality Is a Product Requirement
All production code MUST be readable, modular, and intentionally small in scope. Every
change MUST use the smallest design that satisfies the requirement, reuse existing domain
concepts before adding new abstractions, and leave touched code clearer than before.
Duplication that risks drift MUST be removed or explicitly justified. Temporary workarounds,
commented-out code, and dead paths MUST not be merged. Technical decisions default to
maintainability over cleverness because Chrollo is expected to evolve iteratively.

### II. Tests Prove Behavior Before Merge
Every change that affects behavior MUST ship with automated tests at the level that best
proves the behavior: unit tests for local logic, integration tests for subsystem flows, and
end-to-end or API contract tests for critical user journeys. Regressions MUST be reproduced
with a failing test before the fix is merged. A change is not complete until the relevant test
suite passes locally and any required project verification command passes. When a change is
intentionally untested, the reason and residual risk MUST be documented in the plan and
review notes.

### III. User Experience Must Stay Consistent
User-facing changes MUST preserve a coherent experience across backend responses, frontend
states, copy, and interaction patterns. Existing design tokens, shared types, and common UI
components MUST be preferred over one-off styling or bespoke interaction logic. Empty,
loading, error, and success states MUST be specified for every user journey. Accessibility,
small-screen behavior, and recoverable error handling are mandatory parts of implementation,
not polish items, because inconsistent interfaces create user-visible defects even when the
code is correct.

### IV. Performance Budgets Are Part of the Definition of Done
Features MUST define explicit performance expectations before implementation when they touch
rendering, storage, network, file processing, or model inference. New code MUST avoid
obvious N+1 patterns, unnecessary re-renders, redundant I/O, and unbounded memory growth.
Any change that can materially affect latency, throughput, or responsiveness MUST include a
verification method proportionate to the risk, such as benchmarks, profiling notes, or
measured acceptance criteria. Performance regressions are defects and MUST be fixed, rolled
back, or explicitly accepted with documented tradeoffs.

## Delivery Standards

1. Specifications MUST state the user outcome, quality risks, UX expectations, and measurable
   performance or responsiveness targets for the affected journey.
2. Plans MUST document the simplest implementation approach that satisfies the constitution and
   MUST call out any exception to testing, UX consistency, or performance expectations.
3. Tasks MUST include the validation work needed to prove code quality, test coverage,
   experience consistency, and performance conformance.
4. Reviews MUST reject changes that add unjustified abstraction, omit user-state handling,
   weaken automated verification, or defer measurable performance concerns without approval.
5. Release readiness requires relevant project verification commands to pass and any remaining
   risks to be explicit, bounded, and accepted.

## Decision Governance

1. This constitution governs technical decisions, implementation choices, and review outcomes
   for Chrollo.
2. When principles conflict, decisions MUST be made in this order: user correctness,
   automated verification, experience consistency, performance preservation, then delivery
   speed.
3. Simpler designs MUST win unless a more complex option is required to satisfy a principle;
   the added complexity MUST be documented in the plan.
4. Exceptions MUST be time-bounded, documented in the relevant plan or review artifact, and
   approved before merge by the responsible maintainer.
5. Amendments MUST update this constitution and any affected templates in the same change so
   workflow guidance stays aligned with governance.

## Governance

This constitution supersedes ad hoc local practice for specification, planning,
implementation, and review. Compliance MUST be checked during planning, task generation,
implementation review, and final verification. Versioning follows semantic rules: MAJOR for
principle removal or incompatible governance changes, MINOR for new principles or materially
expanded guidance, and PATCH for clarifications that do not change expected behavior.
Amendments MUST include a Sync Impact Report, update dependent templates before completion,
and record the new amendment date in ISO format.

**Version**: 1.0.0 | **Ratified**: 2026-04-28 | **Last Amended**: 2026-04-28
