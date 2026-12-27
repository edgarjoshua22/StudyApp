# Stage 02: Plan

Cut the spec into small tickets that each end in something you can check.

## Inputs

| Source | File/Location | Section/Scope | Why |
|--------|---------------|---------------|-----|
| Stage 01 | `../01-spec/output/[topic-slug]-spec.md` | Full file | What to build |
| Config | `../../_config/conventions.md` | Full file | How we build |

## Process

1. Slice by feature end to end (thin vertical slices), not by layer.
2. For each ticket: goal, kind (from `_config/routing.json`), files likely touched, the check that proves it, blocked-by. Tickets form a dependency graph, not numbered phases, so tickets with no shared files can run in parallel (`swarm` skill). Size each to finish well under 50k tokens (a few files, one check), so no handoff is ever needed inside a ticket.
3. Mark each ticket AFK (agent can finish alone) or HITL (needs the owner: login, key, phone, judgment).
4. **[Checkpoint]** Owner approves the order.

## Checkpoints

| After Step | Agent Presents | Human Decides |
|------------|----------------|---------------|
| 4 | Ticket list in order | Approve or reorder |

## Audit

| Check | Pass Condition |
|-------|----------------|
| Each ticket has a check | No ticket without a proof step |
| HITL is explicit | Every step needing the owner is marked |

## Outputs

| Artifact | Location | Format |
|----------|----------|--------|
| Tickets | `output/[topic-slug]-tickets.md` | Markdown checklist, or GitHub issues if the owner asked |
