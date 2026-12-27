import os
import subprocess
import sys
from pathlib import Path

BACKEND = Path(__file__).parents[1]


def alembic(database: Path, *command: str) -> None:
    env = {**os.environ, "DATABASE_URL": f"sqlite:///{database}"}
    result = subprocess.run(
        [sys.executable, "-m", "alembic", *command],
        cwd=BACKEND,
        env=env,
        capture_output=True,
        text=True,
    )
    assert result.returncode == 0, result.stderr[-600:]


def test_migrations_match_the_models_and_reverse(tmp_path):
    database = tmp_path / "migrations.db"
    for command in (["upgrade", "head"], ["check"], ["downgrade", "base"], ["upgrade", "head"]):
        alembic(database, *command)
