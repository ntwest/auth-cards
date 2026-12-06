---
kind: context
status: active
last_verified: 2026-12-05
---
# Documentation decisions and retirements

Current design belongs in [architecture topic pages](../architecture/README.md).
This log preserves migration rationale and lifecycle receipts.

### 2026-12-05 — Split the walkthrough into checked architecture

- **Context:** the former architecture walkthrough mixed implemented behavior, rollout observations,
  alternatives, and unfinished questions. The owner requested architecture migration using the docs skills.
- **Decision:** promote current behavior into five topic pages, keep the open-work list, and move
  unfinished intent into [intent-map.md](intent-map.md). Initialize Agent Practice Docs for documentation only.
- **Rationale:** readers can find current behavior without treating dated host state or open questions as design.
- **Evidence:** auth-cards master `0d758ba`; [schema](../../protocol/card-v1.schema.json),
  [plugin](../../plugin/), [model tests](../../plugin/test-card-model.js), and [Qt tests](../../tests/qml/tst_auth_card.qml).
  Read-only analyzers checked the original walkthrough, open-work list, and diagram index against these sources.
- **Remaining work:** behavior and coverage choices in the intent map; no implementation or deployment is authorized here.

### 2026-12-05 — Retired: the monolithic architecture walkthrough

- Old path: [docs/architecture.md](../architecture.md).
- Outcome: superseded after promotion. No local spec or plan files existed to retire.
- Superseded by: [docs/architecture/README.md](../architecture/README.md) and its five topic pages.
- Removal commit: no file deletion; the replacement commit is recorded in this file's Git history.
- Rationale kept: the architecture pages describe the fixed helper, FIFO guard, distinct expiry outcome,
  shared drawing, and display/authentication boundary. This log records the migration choice.
- Remaining work: [intent map](intent-map.md) and [open-work list](../open-items.md).

The old path retains a short redirect because sibling documentation refers to it.
The previous full text remains in Git at `0d758ba`; no archive copy is needed.
Local link-impact analysis found the diagram index as the walkthrough's inbound reader; it now links
the topic index. Cross-repository links remain usable through the redirect.
The rules and gate in AGENTS.md and its CLAUDE.md symlink remain unchanged.

### 2026-12-05 — Reuse diagram sources and distinguish history

- **Context:** existing PlantUML already covers boundaries, card lifetime, PIN flow, and consumer examples.
- **Decision:** update those sources in place, render SVG beside each source, and add one keyboard activity picture.
- **Rationale:** avoid duplicate diagrams and correct the obsolete missing-helper branch.
  Label the machine inventory as the December 1 snapshot; remove dated host assumptions from the delivery sequence.
- **Evidence:** [diagram index](../diagrams/README.md), [PIN model](../../plugin/CardModel.js),
  [keyboard handlers](../../plugin/AuthCard.qml), and the [gate](../../justfile).
- **Remaining work:** no live-host validation is claimed. Consumer examples remain scoped to their recorded external sources.

### 2026-12-05 — Migration verification receipt

- **Scope:** six architecture files, three context files, the open-work reconciliation, diagram navigation,
  and docs-only governance. No code, tests, protocol, justfile, sprawl configuration, or sibling files changed.
- **Baseline:** six indexed Markdown documents; zero legacy-unverified findings; zero errors;
  three advisories, comprising two orphans and an unresolved default base branch.
- **Final docs check:** reindex followed by strict check reports 15 indexed documents, zero errors,
  zero dangling links, and zero issues. The configured comparison base is `master`.
- **Rendering:** all 12 standalone PlantUML sources render to SVG and PNG. The registry is include-only.
  Updated diagrams and the new keyboard activity were read visually after rendering.
- **Repository gate:** `just check` passes with 205 model checks and 16 Qt results. QML lint exits 0
  with existing warnings; no warning suppression or gate change was added.
- **Environment:** `/tmp` had no free inodes. Tests use a task-owned `TMPDIR` under this repository's
  shared Git directory. No unrelated temporary files were removed.
- **Retirement:** one superseded walkthrough retains a compatibility redirect; zero deleted or archived
  docs. The diagram index and open-work list stay active. No local specs or plans existed.
- **Remaining decisions:** fetch timing, pre-verification presentation, unused protocol states, and
  growth policy remain in the intent map. This migration does not resolve product policy.
