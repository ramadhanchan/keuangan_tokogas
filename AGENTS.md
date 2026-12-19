## Agent skills

### Issue tracker

Issues and specs live as local markdown files under `.scratch/<feature>/`. See `docs/agents/issue-tracker.md`.

### Domain docs

Multi-context. See `docs/agents/domain.md`.

### Architecture

Module boundaries and design contracts: `src/toko/docs/arsitektur.md`. Read it before changing services or routes, and keep it in sync when contracts or schema change.

### Coding standards

Reviewer rules: `CODING_STANDARDS.md`.

### Reviewing

Before spawning review sub-agents, give them `docs/agents/reviewing.md` for context-efficient diff inspection.

### Checks

Run `bun run check` (typecheck + tests) before committing.
