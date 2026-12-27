# Contributing

## Workflow

1. Branch from `main` as `feat/name`, `fix/name` or `chore/name`.
2. Write a failing test, watch it fail, then write the smallest change that passes it.
3. Run `uv run ruff format .`, `uv run ruff check .` and `uv run pytest` in `backend`.
4. Open a pull request using the template.

## Commit messages

[Conventional Commits](https://www.conventionalcommits.org): `type(scope): summary` in the imperative, under 72 characters. Explain why in the body when it is not obvious.

Types: `feat`, `fix`, `test`, `docs`, `refactor`, `chore`, `ci`.

## Code conventions

- Names explain the code. No comments.
- No em dashes anywhere.
- One definition for each rule. Reuse before adding.
- Add a dependency only when a few lines cannot do the job.
- Schema changes need an Alembic migration.
- Customer replies live in `backend/app/replies.json`, one entry per language.
