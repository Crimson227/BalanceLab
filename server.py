import json, os, re, sys, uuid, webbrowser
from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from concurrent.futures import ThreadPoolExecutor
from lab import validate, run

local = Path(os.environ.get("BALANCE_DATA", "local"))
local.mkdir(parents=True, exist_ok=True)
queue = ThreadPoolExecutor(1)
tasks = {}


def execute(key, c):
    t = tasks[key]

    def update(n):
        t.update(done=n)

    try:
        t.update(status="running")
        result = run(c, update)
        tmp = local / (key + ".tmp")
        tmp.write_text(json.dumps(result, ensure_ascii=False), encoding="utf-8")
        tmp.replace(local / (key + ".json"))
        t.update(status="complete")
    except Exception as e:
        t.update(status="failed", error=str(e))


class Handler(SimpleHTTPRequestHandler):
    def end_headers(self):
        # Revalidate both halves of the workshop together on each page load.
        if self.path in ("/web/index.html", "/web/classic.html", "/web/app.js", "/web/style.css", "/web/parameters.js", "/web/splash.js"):
            self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def respond(self, data, status=200):
        body = json.dumps(data, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def translate_path(self, path):
        if re.fullmatch(r"/local/[a-z0-9]+\.(json|csv)", path):
            return str(local / Path(path).name)
        return super().translate_path(path)

    def do_GET(self):
        report = re.fullmatch(r"/reports/(local|runs)/([a-z0-9]+)\.pdf", self.path)
        if report:
            folder, key = report.groups()
            if folder == "runs" and key not in {"robust","icejoint","icebatch","meridian","snake","workshop"}:
                return self.send_error(404)
            source = (local if folder == "local" else Path("runs")) / (key + ".json")
            if not source.is_file():
                return self.send_error(404)
            try:
                from report_pdf import render_pdf
                data = render_pdf(json.loads(source.read_text(encoding="utf8")), key)
            except (ValueError, KeyError, TypeError, OSError, ImportError) as exc:
                return self.respond({"error": "报告生成失败 · "+str(exc)}, 500)
            self.send_response(200)
            self.send_header("Content-Type","application/pdf")
            self.send_header("Content-Disposition", f'attachment; filename="BalanceLab-{key}.pdf"')
            self.send_header("Content-Length",str(len(data)))
            self.send_header("Cache-Control","no-store")
            self.end_headers()
            if self.command != "HEAD":
                self.wfile.write(data)
            return
        if self.path == "/api/tasks":
            return self.respond(
                {
                    **{p.stem: dict(status="complete") for p in local.glob("*.json")},
                    **tasks,
                }
            )
        if self.path == "/charts.js":
            self.path = "/node_modules/echarts/dist/echarts.min.js"
        elif self.path in [
            "/",
            "/style.css",
            "/splash.js",
            "/feedback.js",
            "/launch.wav",
            "/controls.wav",
            "/app.js",
            "/parameters.js",
            "/classic.html",
        ]:
            self.path = "/web" + ("/index.html" if self.path == "/" else self.path)
        elif not re.fullmatch(
            r"/(runs|local|configs)/[a-z0-9]+\.(json|csv)", self.path
        ):
            return self.send_error(404)
        super().do_GET()

    do_HEAD = do_GET

    def do_POST(self):
        if self.path != "/api/tasks":
            return self.send_error(404)
        try:
            if self.headers.get("Content-Type") != "application/json":
                raise ValueError("需要 JSON")
            size = int(self.headers["Content-Length"])
            if not 0 < size < 2_000_000:
                raise ValueError("配置须小于 2 MB")
            c = json.loads(self.rfile.read(size))
            validate(c)
            key = uuid.uuid4().hex[:12]
            tasks[key] = dict(
                status="queued",
                done=0,
                total=(
                    c["samples"] * len(c["policies"]) if c.get("batch") else c["budget"]
                ),
                game=c["game"],
            )
            queue.submit(execute, key, c)
            self.respond(dict(key=key), 202)
        except (TypeError, KeyError, ValueError) as e:
            self.respond(dict(error=str(e)), 400)


if __name__ == "__main__":
    port = int(os.environ.get("BALANCE_PORT", "8765"))
    server = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    url = f"http://127.0.0.1:{server.server_port}/"
    print(url, flush=True)
    if "--open" in sys.argv:
        webbrowser.open(url)
    server.serve_forever()
