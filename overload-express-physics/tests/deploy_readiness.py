"""Exercise the real Bash readiness functions against an owned loopback fixture."""
import ast
import hashlib
import os
import re
import shlex
import shutil
import subprocess
import tempfile
import threading
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TREE = ast.parse((ROOT / "deploy/deploy.py").read_text(encoding="utf-8"))
REMOTE = next(ast.literal_eval(node.value) for node in TREE.body if isinstance(node, ast.Assign)
              and any(isinstance(target, ast.Name) and target.id == "REMOTE" for target in node.targets))
FUNCTIONS = "\n".join(re.search(r"^" + name + r"\(\) \{.*?^\}", REMOTE, re.M | re.S).group()
                      for name in ("http_hash", "wait_for_route"))

class ReadinessTest(unittest.TestCase):
    def exercise(self, warms_up):
        index, bundle = b"verified index", b"verified bundle"
        hits = []
        class Handler(BaseHTTPRequestHandler):
            def log_message(self, *args):
                pass
            def do_GET(self):
                hits.append(self.path)
                ready = warms_up and len(hits) >= 3
                status = 404 if len(hits) == 1 else 200
                body = (index if "index.html" in self.path else bundle) if ready else b"old worker content"
                self.send_response(status)
                self.end_headers()
                self.wfile.write(body)
        server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        worker = threading.Thread(target=server.serve_forever, daemon=True)
        worker.start()
        origin = "http://127.0.0.1:" + str(server.server_port)
        print("Owned readiness fixture PID=" + str(os.getpid()) + " " + origin, flush=True)
        try:
            with tempfile.TemporaryDirectory(prefix="physics-route-test-") as temporary:
                bash = str(Path("C:/Program Files/Git/bin/bash.exe")) if os.name == "nt" else shutil.which("bash")
                self.assertTrue(bash and Path(bash).is_file(), "A local Bash is required to validate deployment")
                variables = dict(local_origin=origin, public="/app/", host="82.157.43.206", release="fixture",
                                 stage=Path(temporary).as_posix(), index_hash=hashlib.sha256(index).hexdigest(),
                                 bundle_hash=hashlib.sha256(bundle).hexdigest())
                script = "set -euo pipefail\n" + "\n".join(k+"="+shlex.quote(v) for k,v in variables.items())
                script += "\n" + FUNCTIONS + "\nwait_for_route\n"
                result = subprocess.run([bash, "--noprofile", "--norc", "-c", script], capture_output=True,
                                        text=True, timeout=10)
                if warms_up:
                    self.assertEqual(result.returncode, 0, result.stderr)
                    self.assertIn("ROUTE_HASHES_READY", result.stdout)
                    self.assertGreaterEqual(len(hits), 4)
                else:
                    self.assertNotEqual(result.returncode, 0)
                    self.assertIn("ROUTE_NOT_READY", result.stderr)
        finally:
            server.shutdown()
            server.server_close()
            worker.join(timeout=3)
        self.assertFalse(worker.is_alive(), "Owned fixture did not stop")

    def test_waits_for_new_worker_and_exact_artifact_hashes(self):
        self.exercise(True)

    def test_refuses_persistent_old_content(self):
        self.exercise(False)

if __name__ == "__main__":
    unittest.main()
