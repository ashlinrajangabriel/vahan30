#!/usr/bin/env python3
"""Refresh data/reference/offices.json from the public Vahan dashboard filter.

Read-only, no login, one request per state with a pause between requests.
"""
import datetime, html, http.cookiejar, json, pathlib, re, time, urllib.parse, urllib.request

URL = "https://vahan.parivahan.gov.in/vahan4dashboard/vahan/dashboardview.xhtml"
OUT = pathlib.Path(__file__).resolve().parent.parent / "data/reference/offices.json"
DELAY_SECONDS = 1.5

opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
opener.addheaders = [("User-Agent", "Mozilla/5.0 (compatible; reference-data-refresh/1.0)")]


def get(data=None, headers=None):
    req = urllib.request.Request(URL, data=data, headers=headers or {})
    with opener.open(req, timeout=60) as res:
        return res.read().decode("utf-8", "replace")


def options(markup, select_id):
    block = re.search(rf'<select id="{re.escape(select_id)}".*?</select>', markup, re.S)
    if not block:
        return []
    found = re.findall(r'<option value="([^"]*)"[^>]*>(.*?)</option>', block.group(0), re.S)
    return [(v, html.unescape(t).strip()) for v, t in found if v != "-1"]


def main():
    page = get()
    view_state = re.search(r'name="javax\.faces\.ViewState"[^>]*value="([^"]+)"', page).group(1)
    state_id = next(
        sid for sid in re.findall(r'<select id="([^"]+)_input"', page)
        if any(code == "TN" for code, _ in options(page, sid + "_input"))
    )
    states = []
    for code, label in options(page, state_id + "_input"):
        time.sleep(DELAY_SECONDS)
        body = urllib.parse.urlencode({
            "javax.faces.partial.ajax": "true",
            "javax.faces.source": state_id,
            "javax.faces.partial.execute": state_id,
            "javax.faces.partial.render": "selectedRto",
            "javax.faces.behavior.event": "change",
            "masterLayout_formlogin": "masterLayout_formlogin",
            state_id + "_input": code,
            "javax.faces.ViewState": view_state,
        }).encode()
        reply = get(body, {"Faces-Request": "partial/ajax",
                           "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8"})
        offices = []
        for value, text in options(reply, "selectedRto_input"):
            m = re.match(r"^(.*?)\s*-\s*([A-Z]{2}\d+)\s*\(\s*([^)]*?)\s*\)$", text)
            name, office_code, since = m.groups() if m else (text, code + value, None)
            offices.append({"code": office_code, "name": name, "onboarded": since})
        states.append({"code": code, "name": re.sub(r"\(\d+\)$", "", label), "offices": offices})
        print(f"{code}: {len(offices)}")
    if not any(s["offices"] for s in states):
        raise SystemExit("No offices parsed; the source page layout may have changed.")
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps({"source": URL, "fetched": datetime.date.today().isoformat(),
                               "states": states}, ensure_ascii=False, indent=1) + "\n")


if __name__ == "__main__":
    main()
