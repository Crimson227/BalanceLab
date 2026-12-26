"""Ordered, bounded JSONL bridge. Each Node process owns one native VM."""

import json, os, subprocess, threading
from concurrent.futures import ThreadPoolExecutor


class Pool:
    def __init__(self, workers):
        self.executor = ThreadPoolExecutor(workers)
        self.local = threading.local()
        self.children = []

    def send(self, jobs):
        if not hasattr(self.local, "child"):
            p = subprocess.Popen(
                [os.environ.get("BALANCE_NODE", "node"), "worker.cjs"],
                env={**os.environ, "ELECTRON_RUN_AS_NODE": "1"} if "BALANCE_NODE" in os.environ else None,
                encoding="utf-8",
                creationflags=subprocess.CREATE_NO_WINDOW if os.name == "nt" else 0,
                stdin=subprocess.PIPE,
                stdout=subprocess.PIPE,
                text=True,
            )
            self.children.append(p)
            self.local.child = p
        p = self.local.child
        p.stdin.write(json.dumps(jobs) + "\n")
        p.stdin.flush()
        response = json.loads(p.stdout.readline())
        if isinstance(response, dict):
            raise ValueError(response["error"])
        return response

    def run(self, jobs, chunk=1):
        blocks = (jobs[i : i + chunk] for i in range(0, len(jobs), chunk))
        for group in self.executor.map(self.send, blocks):
            yield from group

    def __enter__(self):
        return self

    def __exit__(self, *args):
        self.executor.shutdown()
        for p in self.children:
            p.stdin.close()
            p.wait()
            p.stdout.close()
