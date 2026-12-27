import sys
import zipfile

# Copy without 32-bit libraries and old signature; keep each entry's compression.
a = zipfile.ZipFile(sys.argv[1])
b = zipfile.ZipFile(sys.argv[2], "w")
for i in a.infolist():
    n = i.filename
    if n.startswith("lib/") and not n.startswith("lib/arm64-v8a/"):
        continue
    if n.startswith("META-INF/") and n.endswith((".SF", ".RSA", ".MF")):
        continue
    z = zipfile.ZipInfo(n, i.date_time)
    z.compress_type = i.compress_type
    b.writestr(z, a.read(n))
b.close()
