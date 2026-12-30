#!/usr/bin/env python3
"""Check R8 metadata and native coverage; a managed-only release needs no JNI symbols."""

import argparse
import hashlib
import re
import subprocess
import tempfile
from zipfile import ZipFile

SYMBOLS_PREFIX = "BUNDLE-METADATA/com.android.tools.build.debugsymbols/"
SECTION = re.compile(r"^\s*\[\s*\d+\]\s+(\S+)\s+\S+\s+[0-9a-f]+\s+[0-9a-f]+\s+([0-9a-f]+)", re.MULTILINE | re.IGNORECASE)


def require(condition, message):
    if not condition:
        raise ValueError(message)


def elf_metadata(data, readelf):
    with tempfile.NamedTemporaryFile() as image:
        image.write(data)
        image.flush()
        output = subprocess.check_output(
            [readelf, "-W", "-l", "-n", "-S", image.name], text=True,
        )
    build_ids = re.findall(r"Build ID:\s*([0-9a-f]+)", output, re.IGNORECASE)
    require(len(set(build_ids)) == 1, "ELF has no unique Build ID")
    sections = {name for name, size in SECTION.findall(output) if int(size, 16)}
    segments = []
    for line in output.splitlines():
        fields = line.split()
        if fields and fields[0] == "LOAD":
            segments.append(tuple(int(fields[i], 16) for i in (1, 2, -1)))
    return {
        "buildId": build_ids[0].lower(),
        "sha256": hashlib.sha256(data).hexdigest(),
        "debugInfoPresent": bool(sections & {".debug_info", ".zdebug_info"}),
        "elf16KiB": bool(segments) and all(
            align >= 16384 and (address - offset) % 16384 == 0
            for offset, address, align in segments
        ),
    }


def native_libraries(archive, readelf):
    libraries = {}
    for member in archive.infolist():
        match = re.search(r"(?:^|/)lib/([^/]+/[^/]+\.so)$", member.filename)
        if not match:
            continue
        key = match[1]
        require(key not in libraries, f"Duplicate native library: {key}")
        libraries[key] = elf_metadata(archive.read(member), readelf)
    return libraries


def match_symbols(archive, members, libraries, readelf, dwarfdump=None):
    matches = set()
    for member in members:
        key = re.fullmatch(r"([^/]+/[^/]+\.so)\.dbg", member.filename[len(SYMBOLS_PREFIX):])
        if not key:
            continue
        key = key[1]
        require(key not in matches, f"Duplicate native symbols: {member.filename}")
        require(key in libraries, f"No shipped library for {member.filename}")
        data = archive.read(member)
        metadata = elf_metadata(data, readelf)
        require(metadata["buildId"] == libraries[key]["buildId"],
                f"Build ID mismatch: {member.filename}")
        require(metadata["debugInfoPresent"], f"Missing matching FULL debug symbols: {key}")
        if dwarfdump:
            with tempfile.NamedTemporaryFile() as image:
                image.write(data)
                image.flush()
                result = subprocess.run([dwarfdump, "--verify", image.name], capture_output=True, text=True)
                require(result.returncode == 0,
                        f"Invalid DWARF in {member.filename}: {result.stdout[-800:]} {result.stderr[-400:]}")
        matches.add(key)
    return matches


MAPPING = "BUNDLE-METADATA/com.android.tools.build.obfuscation/proguard.map"


def verify(apk_path, aab_path, readelf="readelf", dwarfdump=None):
    with ZipFile(apk_path) as apk, ZipFile(aab_path) as aab:
        require("AndroidManifest.xml" in apk.namelist(), "Invalid APK")
        require("base/manifest/AndroidManifest.xml" in aab.namelist(), "Invalid AAB")
        require(MAPPING in aab.namelist() and aab.getinfo(MAPPING).file_size > 0,
                "Missing R8 mapping for minified release")
        libraries = native_libraries(aab, readelf)
        require(native_libraries(apk, readelf) == libraries, "APK and AAB native libraries differ")
        symbols = match_symbols(aab, (
            entry for entry in aab.infolist() if entry.filename.startswith(SYMBOLS_PREFIX)
        ), libraries, readelf, dwarfdump)
        for key, library in libraries.items():
            require(library["elf16KiB"], f"Invalid 16 KiB alignment: {key}")
            require(key in symbols,
                    f"Missing matching FULL debug symbols: {key}")
        return len(libraries)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("apk")
    parser.add_argument("aab")
    parser.add_argument("--readelf", default="readelf")
    parser.add_argument("--dwarfdump", help="LLVM DWARF verifier")
    args = parser.parse_args()
    count = verify(args.apk, args.aab, args.readelf, args.dwarfdump)
    status = f"FULL {count}/{count}, Build IDs and 16 KiB OK" if count else "N/A (no native libraries)"
    print(f"R8 mapping present. Native symbols: {status}")
