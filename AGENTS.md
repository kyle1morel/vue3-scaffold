# AGENTS.md

Rules for AI coding agents that the code and tooling don't show. Follow the patterns in the existing code for
everything else.

## Standards

Read these before working in their area:

- [app/src/db/README.md](app/src/db/README.md): database schemas, migrations and seeds.
- [frontend/src/locales/I18N-STANDARDS.md](frontend/src/locales/I18N-STANDARDS.md): user-facing text.
- [frontend/tests/TESTING-STANDARDS.md](frontend/tests/TESTING-STANDARDS.md): frontend tests.

## Commands

- `app/` and `frontend/` are separate npm packages, each with its own `node_modules` and lockfile. Run their scripts
  from inside them. The root package only installs the git hooks: on a fresh clone, run `npm i` there too.
- While iterating, run one test file with `npx vitest run <path>`. `npm test` typechecks, lints and runs the whole
  suite with coverage, so save it for before a commit.
- `npm run dev`, `npm run debug` and `npm run test:dev` never exit. Don't run them in the foreground and wait.

## Gotchas

- The Prisma client in `app/src/db/generated/` is git-ignored and built on install. After pulling a change to
  `schema.prisma`, run `npm run prisma:generate` in `app/`, or typecheck and tests fail. Unit tests mock Prisma and
  need no database.
- `app/src/db/prisma/schema.prisma` is pulled from the database. Never edit it by hand: change the database with a
  migration and `npm run migrate:latest`, which needs a running Postgres and `app/.env`. Never run `prisma migrate` or
  `prisma db push`.
- Never edit a migration once it is merged. Deployed databases record migrations by name, so add a new one instead.
- Add dependencies at exact versions with `npm i -E`; plain `npm i` saves a `^` range.

## Don't change unless asked

- Version numbers in `package.json`, `Chart.yaml`, the chart README and `SECURITY.md`. `npm run release` sets them.
- Dependency versions. Renovate upgrades them weekly.
- `charts/`, `infra/`, `.github/workflows/`, `.github/environments/`, `CODEOWNERS` and `COMPLIANCE.yaml`.
- `app/.env.default`: never put secrets in it. Local values go in the git-ignored `app/.env`.

## Commits

- Before every commit, run `npm run test` in both `app/` and `frontend/`, even if the change touches only one of
  them. Commit only if both pass; a lint or typecheck failure counts as a failure. Otherwise report the failure.
- Write the commit body as prose that says what changed and why. Mark a breaking change with `!` after the type or
  scope (`refactor!:`) and a `BREAKING CHANGE:` footer that says what callers must change.

## Pull requests

- Give a title in Conventional Commits style, e.g. `feat(frontend): link the header title back to home`.
- Read [.github/pull_request_template.md](.github/pull_request_template.md) each time, since it may change, and fill
  in every section:
  - Replace the `<!-- guidance -->` comments with real content.
  - Under "Types of changes", uncomment only the types that apply.
  - In the Checklist, tick only the boxes that are true. Tick "unit tests pass" only after both suites have passed.

## Jira tickets

Follow [.github/ticket-template.md](.github/ticket-template.md).

## Code

- Comments explain why, not what.
- Don't write a `catch` that only shows a toast. Unhandled errors already reach `showError`. To show the user a
  specific message, rethrow it: `.catch(rethrowAs(t('...')))`.
- Check mocked calls with both `toHaveBeenCalledTimes(n)` and `toHaveBeenCalledWith(...)`, even where existing tests
  check only one.
- Tests must not depend on their order. Check with `npm run test:shuffle`.
