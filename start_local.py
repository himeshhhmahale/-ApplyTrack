import os
import sys
import secrets
import subprocess

from pathlib import Path

ROOT = Path(__file__).resolve().parent
os.chdir(ROOT)

config = Path(os.environ["LOCALAPPDATA"]) / "ApplyTrack"
config.mkdir(parents=True, exist_ok=True)

key_file = config / "secret.key"

if not os.environ.get("APPLYTRACK_SECRET_KEY"):

    if not key_file.exists():
        with key_file.open("x", encoding="utf-8") as file:
            file.write(secrets.token_hex(64))

    secret = key_file.read_text(encoding="utf-8").strip()

    if len(secret) < 32:
        raise SystemExit("Invalid local secret key.")

    os.environ["APPLYTRACK_SECRET_KEY"] = secret

print("=" * 50)
print("APPLYTRACK LOCAL SERVER")
print("=" * 50)
print("Secret key configured")
print("Starting backend...")
print("http://127.0.0.1:8003")
print("=" * 50, flush=True)

try:
    result = subprocess.run([
        sys.executable,
        "-m",
        "uvicorn",
        "main:app",
        "--host",
        "127.0.0.1",
        "--port",
        "8003",
        "--reload"
    ])

    sys.exit(result.returncode)

except KeyboardInterrupt:
    print("ApplyTrack stopped.")
