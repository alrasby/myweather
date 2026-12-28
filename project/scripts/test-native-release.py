"""Test the Play packaging gate with small local ELF fixtures, without signing."""
from io import BytesIO
from pathlib import Path
import runpy
import subprocess
import tempfile
import unittest
from zipfile import ZipFile

gate = runpy.run_path(str(Path(__file__).with_name("verify-native-release.py")))
verify = gate["verify"]
KEY = "x86_64/libfixture.so"


def package(bundle, library=None, symbols=None, mapping=True):
    data = BytesIO()
    prefix = "base/" if bundle else ""
    with ZipFile(data, "w") as archive:
        archive.writestr("base/manifest/AndroidManifest.xml" if bundle else "AndroidManifest.xml", "fixture")
        if bundle and mapping:
            archive.writestr(gate["MAPPING"], "fixture")
        if library:
            archive.writestr(prefix + "lib/" + KEY, library)
        if symbols:
            archive.writestr(gate["SYMBOLS_PREFIX"] + KEY + ".dbg", symbols)
    return data


def compile_fixture(value, alignment=16384):
    with tempfile.TemporaryDirectory() as folder:
        image = Path(folder) / "libfixture.so"
        subprocess.run(["cc", "-shared", "-g", "-fPIC", "-Wl,--build-id",
                        f"-Wl,-z,max-page-size={alignment}", "-x", "c", "-", "-o", image],
                       input=f"int fixture(void) {{return {value};}}", text=True, check=True)
        full = image.read_bytes()
        subprocess.run(["strip", "--strip-debug", image], check=True)
        return image.read_bytes(), full


class ReleaseTest(unittest.TestCase):
    def test_managed_only(self):
        self.assertEqual(verify(package(False), package(True)), 0)
        with self.assertRaisesRegex(ValueError, "R8 mapping"):
            verify(package(False), package(True, mapping=False))

    def test_full_and_invalid_symbols(self):
        binary, full = compile_fixture(1)
        self.assertEqual(verify(package(False, binary), package(True, binary, full)), 1)
        for symbols, error in [(None, "Missing matching"), (binary, "Missing matching"),
                               (compile_fixture(2)[1], "Build ID mismatch")]:
            with self.subTest(error=error), self.assertRaisesRegex(ValueError, error):
                verify(package(False, binary), package(True, binary, symbols))
        with self.assertRaisesRegex(ValueError, "libraries differ"):
            verify(package(False), package(True, binary, full))
        with self.assertRaisesRegex(ValueError, "No shipped library"):
            verify(package(False), package(True, symbols=full))

    def test_bad_alignment(self):
        binary, full = compile_fixture(3, 4096)
        with self.assertRaisesRegex(ValueError, "alignment"):
            verify(package(False, binary), package(True, binary, full))


if __name__ == "__main__":
    unittest.main()
