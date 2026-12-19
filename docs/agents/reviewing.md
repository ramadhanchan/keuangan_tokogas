# Reviewing

Guidance for review sub-agents (Standards and Spec) and the parent agent dispatching them.

## Context budget

- Start with `git diff --stat <fixed-point>..HEAD` and `git log <fixed-point>..HEAD --oneline`.
- Read only the changed files plus files they directly reference. Do not print or dump the full diff; use targeted `read_file` and `grep`.
- Do not re-read large unchanged documents (full glossary/ADR collection) unless a finding depends on them.
- Run only targeted checks: `bun run typecheck` or `bun test tests/<file>`.
- Cap the report at roughly 15 highest-impact findings per axis. Note passing checks in one short list.

## Report shape

- Standards: separate hard violations (cite file + rule) from judgement calls (name the smell and quote the hunk).
- Spec: quote the spec line for each finding; group by missing/partial, scope creep, and implemented-but-wrong.
- Every finding includes an exact file path and line number.

## When a sub-agent errors

If a review sub-agent fails or returns empty output, retry with a narrower prompt ("use `--stat`, inspect listed files directly, max 15 findings") rather than pasting the full diff into its context.
