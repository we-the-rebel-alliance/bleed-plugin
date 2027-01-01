"""Install the pinned Bleed runtime separately from the OpenCode plugin."""
import argparse
import hashlib
import os
from pathlib import Path
import platform
import shutil
import stat
import subprocess
import tarfile
import tempfile

VERSION = "0.1.0-alpha.14"
ARCHIVE = "a5cc72ebc91912754966d9d088b3d6ad77bcb33bbb3ac203b684a4408e48f7a7"
BINARY = "64bb12bacc6334e8265cf9ec7fb43bd76193fe92dfa69f9e1b412aece49eb100"
DIST = "aa164f9ef92d5390dd69f09efe9e49b9ee5c250392ba64253783947faa961e42"
URL = f"https://github.com/anomalyco/bleed/releases/download/v{VERSION}/Bleed-linux-x86_64.tar.gz"
DEFAULT = Path.home() / ".local/share/opencode/runtimes/bleed" / VERSION


def install():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("destination", nargs="?", type=Path, default=DEFAULT)
    parser.add_argument("--archive", type=Path, help="Local copy of the exact published archive")
    parser.add_argument("--chrome", type=Path, help="Trusted local Chromium executable for browser rendering")
    args = parser.parse_args()
    if platform.system() != "Linux" or platform.machine() != "x86_64":
        parser.error("Linux x64 is required")
    os.umask(0o077)
    target = args.destination.absolute()
    if target.resolve() != target or os.path.lexists(target):
        parser.error("Choose a new directory without symbolic links")
    target.parent.mkdir(parents=True, exist_ok=True)
    chrome = args.chrome.resolve(strict=True) if args.chrome else None
    if chrome:
        info = chrome.stat()
        if (not stat.S_ISREG(info.st_mode) or info.st_uid not in (0, os.getuid())
                or info.st_mode & 0o022 or not os.access(chrome, os.X_OK)):
            parser.error("Choose a trusted, non-writable Chromium executable owned by you or root")
    with tempfile.TemporaryDirectory(dir=target.parent) as tmp:
        root = Path(tmp) / "runtime"
        root.mkdir()
        source = args.archive or (Path(tmp) / "archive.tar.gz")
        if not args.archive:
            subprocess.run(["curl", "-q", "--proto", "=https", "-fsSL", "--max-time", "180",
                            "--max-filesize", "70000000", URL, "-o", str(source)], check=True)
        if source.stat().st_size != 64476423:
            parser.error("Unexpected Bleed archive size")
        # Verify the same bytes we unpack, including when a local archive was supplied.
        import io
        data = source.read_bytes()
        if hashlib.sha256(data).hexdigest() != ARCHIVE:
            parser.error("Bleed archive checksum mismatch")
        base = "Bleed.AppDir/usr/"
        shared = base + "share/bleed/"
        names = {base + "bin/bleed": "bleed", shared + "LICENSE": "LICENSE",
                 shared + "THIRD-PARTY-NOTICES.md": "THIRD-PARTY-NOTICES.md"}
        with tarfile.open(fileobj=io.BytesIO(data), mode="r:gz") as archive:
            for entry in archive:
                if not entry.isfile():
                    continue
                name = names.get(entry.name)
                if entry.name.startswith(shared + "dist/"):
                    name = entry.name[len(shared):]
                if name:
                    dest = root / name
                    if not dest.resolve().is_relative_to(root):
                        parser.error("Unexpected archive path")
                    dest.parent.mkdir(parents=True, exist_ok=True)
                    with archive.extractfile(entry) as src, dest.open("xb") as dst:
                        shutil.copyfileobj(src, dst)
        binary = root / "bleed"
        digest = hashlib.sha256()
        dist = root / "dist"
        for item in sorted(p for p in dist.rglob("*") if p.is_file()):
            digest.update(item.relative_to(dist).as_posix().encode() + b"\0")
            digest.update(hashlib.sha256(item.read_bytes()).digest())
        if digest.hexdigest() != DIST or hashlib.sha256(binary.read_bytes()).hexdigest() != BINARY:
            parser.error("Unexpected executable or renderer files")
        if not all((root / p).is_file() for p in names.values()):
            parser.error("Missing licence files")
        binary.chmod(0o700)
        if chrome:
            (root / "chrome").write_text(str(chrome), encoding="utf-8")
        version = subprocess.check_output([binary, "--version"], env={"HOME": tmp, "PATH": "/usr/bin:/bin",
                                           "BLEED_NO_UPDATE_CHECK": "1"}, cwd=tmp, timeout=10)
        if version.strip() != b"bleed 0.1.0":
            parser.error("Unexpected CLI version")
        if os.path.lexists(target):
            parser.error("Destination appeared during installation")
        root.rename(target)
    print(f"Installed Bleed {VERSION} at {target}. Default renderer: {'browser' if chrome else 'cpu'}.")


if __name__ == "__main__":
    install()
