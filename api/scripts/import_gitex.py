"""Make the website's GITEX Global 2026 company list from the exhibitor spreadsheet.

Reads the "AI" and "Automation" tabs of the .xlsx (Python standard library only, no Excel needed)
and writes website/src/data/gitex-global-2026.json. Run it again whenever there is a new file:

    python api/scripts/import_gitex.py GITEX_2026_Exhibitors_Complete_Master_Directory-v2.xlsx

Only public exhibitor facts are kept: company name, website, country, stand and sectors. GITEX
profile links, company size, partner programmes and the other columns are left out.
"""

from __future__ import annotations

import json
import re
import sys
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path

NS = {
    "m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main",
    "r": "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
}
TABS = {"AI": "ai", "Automation": "automation"}
OUT = Path(__file__).resolve().parents[2] / "website" / "src" / "data" / "gitex-global-2026.json"
MAX_SECTORS = 6


def _col(ref: str) -> int:
    n = 0
    for ch in re.match(r"[A-Z]+", ref).group(0):
        n = n * 26 + ord(ch) - 64
    return n - 1


MOJIBAKE = re.compile("[\u00c2\u00c3\u00c5\u00c4]|\u00e2\u20ac")


def fix_text(s: str) -> str:
    """Repair text that was saved as UTF-8 but read as Windows-1252 somewhere on the way:
    "T\u00c3\u00bcrkiye" -> "T\u00fcrkiye", "\u00e2\u20ac\u201c" -> an en dash."""
    if not MOJIBAKE.search(s):
        return s
    try:
        return s.encode("cp1252").decode("utf-8")
    except UnicodeError:
        return s


def read_tabs(path: str) -> dict[str, list[dict[str, str]]]:
    """Each wanted tab as a list of {header: value} rows."""
    z = zipfile.ZipFile(path)
    strings: list[str] = []
    if "xl/sharedStrings.xml" in z.namelist():
        for si in ET.fromstring(z.read("xl/sharedStrings.xml")).findall("m:si", NS):
            strings.append("".join(t.text or "" for t in si.iter(f"{{{NS['m']}}}t")))
    book = ET.fromstring(z.read("xl/workbook.xml"))
    rels = {r.get("Id"): r.get("Target") for r in ET.fromstring(z.read("xl/_rels/workbook.xml.rels"))}
    out: dict[str, list[dict[str, str]]] = {}
    for sheet in book.find("m:sheets", NS):
        name = sheet.get("name")
        if name not in TABS:
            continue
        target = rels[sheet.get(f"{{{NS['r']}}}id")].lstrip("/")
        target = target if target.startswith("xl/") else f"xl/{target}"
        rows: list[list[str]] = []
        for row in ET.fromstring(z.read(target)).iter(f"{{{NS['m']}}}row"):
            cells: dict[int, str] = {}
            for c in row.findall("m:c", NS):
                v = c.find("m:v", NS)
                kind = c.get("t")
                if kind == "s" and v is not None:
                    val = strings[int(v.text)]
                elif kind == "inlineStr":
                    val = "".join(x.text or "" for x in c.iter(f"{{{NS['m']}}}t"))
                else:
                    val = v.text if v is not None else ""
                cells[_col(c.get("r"))] = fix_text(val or "").strip()
            if any(cells.values()):
                rows.append([cells.get(i, "") for i in range(max(cells) + 1)])
        head, body = rows[0], rows[1:]
        out[name] = [{h: (r[i] if i < len(r) else "") for i, h in enumerate(head)} for r in body]
    missing = set(TABS) - set(out)
    if missing:
        sys.exit(f"The file has no tab named {', '.join(sorted(missing))}")
    return out


def clean_name(name: str) -> str:
    name = re.sub(r"\s+", " ", name).strip()
    # The export dropped some closing brackets and quotes: "KOTRA (Korea Trade Investment Promotion Agency"
    name += ")" * max(0, name.count("(") - name.count(")"))
    return name + "\u201d" * max(0, name.count("\u201c") - name.count("\u201d"))


def clean_url(url: str) -> str:
    url = url.strip()
    return url if re.match(r"^https?://[^\s/]+\.[^\s]+$", url, re.I) else ""


def pick_website(cell: str, name: str) -> str:
    """The company's website. A cell may hold several ("https://a.ae/ , https://b.ai/"): prefer the
    one whose address contains the first word of the company name."""
    cell = re.sub(r"(?i)//www,", "//www.", cell)  # "https://www,globalis.com" (typo in the sheet)
    urls = [u for u in (clean_url(x) for x in re.split(r"[\s,;]+", cell)) if u]
    word = re.sub(r"[^a-z0-9]", "", name.lower().split(" ")[0]) if name else ""
    return next((u for u in urls if word and word in u.lower()), urls[0] if urls else "")


def main(path: str) -> None:
    tabs = read_tabs(path)
    companies: dict[str, dict] = {}
    for tab, key in TABS.items():
        for row in tabs[tab]:
            name = clean_name(row.get("Company Name", ""))
            if not name:
                continue
            c = companies.setdefault(name.lower(), {
                "name": name,
                "website": pick_website(row.get("Website Address", ""), name),
                "country": row.get("Country", ""),
                "stands": [],
                "focus": [],
                "sectors": [s.strip() for s in row.get("Sectors", "").split(";") if s.strip()][:MAX_SECTORS],
            })
            if key not in c["focus"]:
                c["focus"].append(key)
            stand = row.get("Stand", "")
            if stand and stand not in c["stands"]:
                c["stands"].append(stand)  # a company with two stands (e.g. SoftwareOne) keeps both

    items = sorted(companies.values(), key=lambda c: c["name"].casefold())
    data = {
        "event": "GITEX Global 2026",
        "source": Path(path).name,
        "counts": {
            "companies": len(items),
            "ai": sum("ai" in c["focus"] for c in items),
            "automation": sum("automation" in c["focus"] for c in items),
            "both": sum(len(c["focus"]) == 2 for c in items),
            "countries": len({c["country"] for c in items if c["country"]}),
        },
        "companies": items,
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"Wrote {OUT} : {data['counts']}")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
