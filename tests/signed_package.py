"""Compare SC283 release payloads. Firefox itself checks Mozilla's signature."""
import hashlib
import sys
import zipfile
from pathlib import Path


def check_payload(unsigned, candidate):
    with zipfile.ZipFile(unsigned) as original, zipfile.ZipFile(candidate) as package:
        paths = set(package.namelist())
        if len(paths) != len(package.namelist()) or len(set(original.namelist())) != len(original.namelist()):
            raise ValueError("Duplicate package entries")
        metadata = {n for n in paths if n.startswith("META-INF/")}
        required = {"META-INF/manifest.mf", "META-INF/mozilla.sf", "META-INF/mozilla.rsa"}
        if not required <= metadata:
            raise ValueError("Missing Mozilla signature files")
        different = (paths - metadata).symmetric_difference(original.namelist())
        if different:
            raise ValueError(f"Changed file list: {sorted(different)}")
        for info in original.infolist():
            if package.getinfo(info.filename).file_size != info.file_size or package.read(info.filename) != original.read(info.filename):
                raise ValueError(f"Changed file: {info.filename}")
        print("Identical extension files:", len(original.namelist()))
        print("Signature entries:", sorted(metadata))
        print("SHA-256:", hashlib.sha256(Path(candidate).read_bytes()).hexdigest())


if __name__ == "__main__":
    if len(sys.argv) != 3:
        raise SystemExit("Usage: python tests/signed_package.py UNSIGNED.xpi DOWNLOADED.xpi")
    check_payload(*sys.argv[1:])
