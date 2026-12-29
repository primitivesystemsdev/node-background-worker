"""Build the offline CSV worker project from a reviewed checkout."""

import argparse
from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path
from zipfile import ZipFile, ZipInfo

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
NAME = "first-worker-v1.0.0.zip"
CONFIG = ".devcontainer/devcontainer.json"


def read(path):
    if path.parent.is_symlink() or path.is_symlink() or not path.is_file():
        raise ValueError(f"Expected a regular file at {path}")
    return path.read_bytes()


def bundle():
    # Package named inputs only. A checkout can contain databases and reports.
    files = {
        ".gitignore": read(ROOT / ".gitignore"),
        ".vscode/tasks.json": read(HERE / "tasks.json"),
        "FIRST-WORKER.md": read(HERE / "FIRST-WORKER.md"),
    }
    for name in (
        ".gitignore", "LICENSE", "app.mjs", "app.test.mjs", "demo.mjs", "demo.test.mjs",
        "save-csv.mjs", "save-csv.test.mjs", "worker.mjs", "worker.test.mjs",
    ):
        files["first-export/" + name] = read(ROOT / "first-export" / name)

    config = json.loads(read(ROOT / CONFIG))
    config["customizations"]["codespaces"]["openFiles"] = ["FIRST-WORKER.md"]
    files[CONFIG] = (json.dumps(config, indent=2) + "\n").encode()

    # ZipInfo fixes the timestamp. Stored entries avoid compressor differences.
    buffer = BytesIO()
    with ZipFile(buffer, "w") as archive:
        for name, data in sorted(files.items()):
            info = ZipInfo("first-worker/" + name)
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            archive.writestr(info, data)
    return buffer.getvalue()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path, help="New directory for the ZIP and SHA256SUMS")
    output = parser.parse_args().output
    try:
        data = bundle()
        output.mkdir(mode=0o700)
        with (output / NAME).open("xb") as archive:
            archive.write(data)
        checksum = f"{sha256(data).hexdigest()}  {NAME}\n"
        with (output / "SHA256SUMS").open("xb") as receipt:
            receipt.write(checksum.encode("ascii"))
        print(checksum, end="")
    except (OSError, ValueError, KeyError) as error:
        raise SystemExit(f"Could not build the worker ZIP. {error}") from None


if __name__ == "__main__":
    main()
