"""Apply field-level edits to data/src/u*.mjs.

Usage: python3 scripts/apply_patch.py PATCH.py
PATCH.py defines PATCH = {term_id: {field: value, ...}}.
  - string fields (who_what, when, where, why, id_answer, date_pick_note, notes_differ,
    term, source) replace the existing line or are appended to the block
  - "country": replaces the country value on the themes/country line
  - "verified": True removes `verified: false` and TODO comments; False adds it
  - "_todo": a TODO comment written above `verified: false`
"""
import json, re, sys, glob, runpy

patch = runpy.run_path(sys.argv[1])["PATCH"]
files = sorted(glob.glob("data/src/u*.mjs"))
seen = set()

def js(v):
    return json.dumps(v, ensure_ascii=False)

for path in files:
    src = open(path, encoding="utf8").read()
    out, pos = [], 0
    for m in re.finditer(r'  \{\n    id: "([^"]+)".*?\n  \},\n', src, re.S):
        tid, block = m.group(1), m.group(0)
        out.append(src[pos:m.start()]); pos = m.end()
        if tid in patch:
            seen.add(tid)
            lines = block.split("\n")  # last two: "  }," and ""
            body, tail = lines[:-2], lines[-2:]
            for field, val in patch[tid].items():
                if field == "country":
                    body = [re.sub(r'country: "[^"]+"', f'country: {js(val)}', l) for l in body]
                elif field == "verified":
                    body = [l for l in body if not l.strip().startswith(("verified:", "// TODO"))]
                    if val is False:
                        todo = patch[tid].get("_todo")
                        if todo: body.append(f"    // TODO: {todo}")
                        body.append("    verified: false,")
                elif field == "_todo":
                    continue
                else:
                    rx = re.compile(rf"^    {field}: ")
                    idx = [i for i, l in enumerate(body) if rx.match(l)]
                    newline = f"    {field}: {js(val)},"
                    if val is None:
                        body = [l for i, l in enumerate(body) if i not in idx]
                    elif idx:
                        body[idx[0]] = newline
                    else:
                        # insert before any trailing source/verified/TODO lines
                        k = len(body)
                        while k > 0 and body[k-1].strip().startswith(("verified:", "// TODO", "source:")):
                            k -= 1
                        body.insert(k, newline)
            block = "\n".join(body + tail)
        out.append(block)
    out.append(src[pos:])
    open(path, "w", encoding="utf8").write("".join(out))

missing = set(patch) - seen
if missing:
    print("NOT FOUND:", sorted(missing)); sys.exit(1)
print(f"Patched {len(seen)} terms.")
