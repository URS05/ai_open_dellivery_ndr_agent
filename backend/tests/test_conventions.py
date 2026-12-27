import io
import re
import subprocess
import tokenize
from pathlib import Path

ROOT = Path(__file__).parents[2]
EM_DASH = chr(0x2014)


def tracked(*patterns: str) -> list[Path]:
    command = ["git", "ls-files", "--cached", "--others", "--exclude-standard", "--", *patterns]
    output = subprocess.run(command, cwd=ROOT, capture_output=True, text=True, check=True).stdout
    return [
        ROOT / name
        for name in output.splitlines()
        if not name.startswith("problem/") and (ROOT / name).is_file()
    ]


def test_no_em_dashes():
    offenders = [
        str(path.relative_to(ROOT))
        for path in tracked()
        if b"\0" not in path.read_bytes() and EM_DASH in path.read_text(errors="ignore")
    ]
    assert offenders == []


def test_no_python_comments():
    offenders = []
    for path in tracked("*.py"):
        tokens = tokenize.generate_tokens(io.StringIO(path.read_text()).readline)
        offenders += [
            f"{path.relative_to(ROOT)}:{token.start[0]}"
            for token in tokens
            if token.type == tokenize.COMMENT
        ]
    assert offenders == []


def test_no_web_comments():
    comment = re.compile(r"^\s*//|(?:^|\s|\{)/\*|<!--", re.MULTILINE)
    offenders = [
        str(path.relative_to(ROOT))
        for path in tracked("*.ts", "*.tsx", "*.css", "*.html")
        if comment.search(path.read_text())
    ]
    assert offenders == []
