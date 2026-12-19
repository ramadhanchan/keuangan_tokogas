# Coding Standards

Judgement-call rules for review. Mechanical rules (no direct DB access in behavior tests, Indonesian Zod messages) are enforced by `tests/00-konvensi.test.ts`.

## Architecture docs stay live

- When a module contract, schema/migration, error status mapping, or operational script changes, update `src/toko/docs/arsitektur.md` (and the relevant ADR/README) in the same change.
- New tables or columns belong in the documented data model section.

## Module boundaries

- A module reads/writes its own tables through its interface; other modules call that interface rather than writing raw SQL into another module's tables.
- `laporan` composes metrics via owner-module read functions; it owns no tables and issues no SQL.

## Tests at the seam

- Behavior tests go through the HTTP seam and assert what the Pemilik sees (visible text, numbers, status, redirects). `data-*` attributes may support parsing but never replace a visible-text assertion where the user-facing output matters.
- Direct SQL access to application tables is limited to `tests/00-infrastruktur.test.ts` (security/schema invariants) and pragma checks.
- Tests must not depend on the process working directory; derive repo paths from `import.meta.dir`.

## Validation and UI language

- Labels and validation messages are in Bahasa Indonesia. Use shared helpers in `src/toko/lib/validation.ts` (`teksWajib`, `teksOpsional`, `uangSchema`, `bulatSchema`) instead of ad-hoc `z.string().max(...)` without a message.

## Scope discipline

- Add UI controls/columns only when the spec or a direct user request calls for them; avoid exposing internals solely as test oracles.
- Update `README.md` when scripts, security controls, backup workflow, or file permissions change.
