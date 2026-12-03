// Owner: Agent 4. The release smoke test: a fixed script, no AI. It serves the checked-out build on localhost inside the
// test sandbox, loads the page, checks that every local script/style/image it references is served, and syntax-checks
// scripts with `node --check` (parse only: developer code is never executed). It writes /home/user/report.json.
export const SMOKE_SCRIPT_PATH = "/home/user/smoke.py";
export const SMOKE_REPORT_PATH = "/home/user/report.json";

export const SMOKE_SCRIPT = String.raw`import sys, os, json, shutil, subprocess, threading, functools, http.server, socketserver, urllib.request, urllib.error, urllib.parse
from html.parser import HTMLParser
root = os.path.realpath(sys.argv[1])
bugs = []
def bug(title, steps, sev): bugs.append({"title": title[:200], "steps": steps[:1000], "severity": sev})
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = socketserver.TCPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=root))
port = srv.server_address[1]
threading.Thread(target=srv.serve_forever, daemon=True).start()
def get(path):
    try:
        with urllib.request.urlopen("http://127.0.0.1:%d/%s" % (port, path), timeout=10) as r: return r.status, r.read(2000000)
    except urllib.error.HTTPError as e: return e.code, b""
    except Exception: return 0, b""
class Refs(HTMLParser):
    def __init__(self): super().__init__(); self.refs = []; self.title = False; self.has_title = False
    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "title": self.title = True
        for k in ("src", "href"):
            v = a.get(k)
            if v and tag in ("script", "link", "img") and not v.startswith(("http:", "https:", "//", "data:", "#", "mailto:", "javascript:")): self.refs.append(v)
    def handle_data(self, d):
        if self.title and d.strip(): self.has_title = True
    def handle_endtag(self, tag):
        if tag == "title": self.title = False
status, body = get("")
refs = []; scripts = 0; checked = 0
if status != 200:
    bug("The start page does not load", "Open / of the build: HTTP %s" % status, "high")
else:
    p = Refs()
    try: p.feed(body.decode("utf-8", "replace"))
    except Exception: bug("The start page is not valid HTML", "Open / of the build", "medium")
    if not p.has_title: bug("The page has no title", "Open / and look at the tab title", "low")
    for ref in sorted(set(p.refs))[:50]:
        path = urllib.parse.urlparse(ref).path.lstrip("/")
        if not path: continue
        checked += 1
        st, _ = get(path)
        if st != 200: bug("Missing file: " + path[:150], "Load / and request " + path[:150] + ": HTTP %s" % st, "high"); continue
        full = os.path.realpath(os.path.join(root, path))
        if path.endswith(".js") and full.startswith(root + os.sep) and shutil.which("node"):
            scripts += 1
            r = subprocess.run(["node", "--check", full], capture_output=True, timeout=20)
            if r.returncode != 0: bug("Script does not parse: " + path[:150], "Run node --check on " + path[:150], "high")
srv.shutdown()
summary = "Automated smoke test (scripted, no AI): start page HTTP %s, %d local files checked, %d scripts syntax-checked, %d problem(s) found." % (status, checked, scripts, len(bugs))
json.dump({"summary": summary, "bugs": bugs[:20], "fun_notes": "Not a play test: gameplay, restart, resize and input were not exercised."}, open("/home/user/report.json", "w"))
`;
