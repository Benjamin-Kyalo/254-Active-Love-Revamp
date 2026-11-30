from pathlib import Path
import os

BASE_DIR = Path(__file__).resolve().parent.parent
ROOT_DIR = BASE_DIR.parent


def load_env(path=None):
    """Load a simple KEY=VALUE .env file without overriding real environment variables."""
    if path is None:
        path = BASE_DIR / ".env" if (BASE_DIR / ".env").exists() else ROOT_DIR / ".env"
    path = Path(path) if path else BASE_DIR / ".env"
    if not path.exists():
        return
    for raw_line in path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        key = key.strip()
        value = value.strip().strip('"').strip("'")
        if key:
            os.environ.setdefault(key, value)


load_env()
