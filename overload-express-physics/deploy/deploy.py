"""Prepare a checked static package, then publish it with pinned SSH and rollback."""
import argparse
import hashlib
import json
import re
import shlex
import shutil
import subprocess
import tarfile
from datetime import datetime, timezone
from pathlib import Path
from urllib.request import ProxyHandler, Request, build_opener

ROOT = Path(__file__).resolve().parents[1]
CONFIG = ROOT / "deploy/remote-deploy.json"
C = json.loads(CONFIG.read_text(encoding="utf-8"))
S, F = C["server"], C["frontend"]
OPENER = build_opener(ProxyHandler({}))

REMOTE = r"""
set -euo pipefail
umask 022
action="$1"; base="$2"; route="$3"; parent="$4"; public="$5"; host="$6"
release="$7"; package_hash="$8"; index_hash="$9"
shift 9
bundle_hash="$1"
stage="$base/releases/$release"; next="$stage/web"
test -d /etc/nginx/public-apps.d
grep -Fq 'include /etc/nginx/public-apps.d/*.conf;' "$parent"
grep -Eq 'server_name[[:space:]]+82[.]157[.]43[.]206;' "$parent"
nginx -t
systemctl is-active --quiet nginx
if [ "$action" = deploy ]; then mkdir -p -m 0755 -- "$base/releases"; fi
test -d "$base/releases"
exec 9>"$base/.deploy.lock"; flock -n 9
exec 8>/etc/nginx/.physics-location.lock; flock -n 8
local_origin=http://127.0.0.1
http_hash() {
  curl --noproxy '*' --fail --silent --show-error --max-time 1 -H "Host: $host" \
    "$local_origin$public$1?v=$release" | sha256sum | cut -d ' ' -f 1
}
wait_for_route() {
  deadline=$((SECONDS + 5))
  while [ "$SECONDS" -lt "$deadline" ]; do
    if [ "$(http_hash index.html 2>"$stage/index-probe.error")" = "$index_hash" ] &&
       [ "$(http_hash game.bundle.js 2>"$stage/bundle-probe.error")" = "$bundle_hash" ]; then
      printf 'ROUTE_HASHES_READY\n'
      return 0
    fi
    sleep 0.1
  done
  printf 'ROUTE_NOT_READY: content did not match within startup window\n' >&2
  return 1
}
swap() {
  ln -s -- "$1" "$base/current.$release.$2"
  mv -Tf -- "$base/current.$release.$2" "$base/current"
}
restore() {
  test "$(readlink -f "$base/current")" = "$next"
  if [ -e "$route" ]; then
    if ! cmp -- "$stage/location.conf" "$route"; then
      test "$had_route" = yes
      cmp -- "$stage/nginx.previous" "$route"
    fi
  fi
  if [ -n "$old" ]; then
    swap "$old" rollback
  else
    test -L "$base/current"
    unlink -- "$base/current"
  fi
  if [ "$had_route" = yes ]; then
    cp -- "$stage/nginx.previous" "$route.$release.restore"
    mv -Tf -- "$route.$release.restore" "$route"
  else
    if [ -e "$route" ]; then unlink -- "$route"; fi
  fi
  nginx -t
  systemctl reload nginx
  systemctl is-active --quiet nginx
  if [ -n "$old" ]; then
    test "$(readlink -f "$base/current")" = "$old"
    test "$(http_hash index.html)" = "$old_index"
    test "$(http_hash game.bundle.js)" = "$old_bundle"
  else
    test ! -L "$base/current"
    test ! -e "$route"
  fi
  printf 'ROLLBACK_VERIFIED\n'
}
if [ "$action" = verify ]; then
  test "$(readlink -f "$base/current")" = "$next"
  cmp -- "$stage/location.conf" "$route"
  printf '%s  %s\n%s  %s\n' "$index_hash" "$next/index.html" "$bundle_hash" "$next/game.bundle.js" | sha256sum --check --status
  systemctl is-active --quiet nginx
  printf 'ACTIVE_RELEASE_VERIFIED\n'
  exit 0
fi
if [ "$action" = rollback ]; then
  test -f "$stage/previous"
  old="$(sed -n '1p' "$stage/previous")"
  had_route="$(sed -n '2p' "$stage/previous")"
  old_index="$(sed -n '3p' "$stage/previous")"
  old_bundle="$(sed -n '4p' "$stage/previous")"
  restore
  exit 0
fi
test "$action" = deploy
test ! -e "$stage"
old=""; had_route=no; old_index=""; old_bundle=""
if [ -L "$base/current" ]; then
  old="$(readlink -f "$base/current")"
  case "$old" in "$base"/releases/*/web) ;; *) exit 31;; esac
  old_index="$(sha256sum "$old/index.html" | cut -d ' ' -f 1)"
  old_bundle="$(sha256sum "$old/game.bundle.js" | cut -d ' ' -f 1)"
else
  test ! -e "$base/current"
fi
if [ -e "$route" ]; then
  test ! -L "$route"
  grep -Fxq '# Managed by overload-express-physics deploy.' "$route"
  had_route=yes
fi
if [ -z "$old" ]; then test "$had_route" = no; else test "$had_route" = yes; fi
mkdir -m 0755 -- "$stage"
cat > "$stage/web.tar"
printf '%s  %s\n' "$package_hash" "$stage/web.tar" | sha256sum --check --status
test "$(tar -tf "$stage/web.tar")" = "$(printf 'index.html\ngame.bundle.js')"
mkdir -m 0755 -- "$next"
tar -xf "$stage/web.tar" -C "$next" --no-same-owner --no-same-permissions
chmod 0644 "$next/index.html" "$next/game.bundle.js"
printf '%s  %s\n%s  %s\n' "$index_hash" "$next/index.html" "$bundle_hash" "$next/game.bundle.js" | sha256sum --check
printf '%s\n%s\n%s\n%s\n' "$old" "$had_route" "$old_index" "$old_bundle" > "$stage/previous"
if [ "$had_route" = yes ]; then cp -- "$route" "$stage/nginx.previous"; fi
cat > "$stage/location.conf" <<EOF
# Managed by overload-express-physics deploy.
location = /overload-express-physics { return 302 $public; }
location ^~ $public {
  alias $base/current/;
  index index.html;
  add_header Cache-Control "no-store" always;
}
EOF
activated=no
failure() {
  rc=$?; trap - EXIT
  if [ "$rc" -ne 0 ] && [ "$activated" = yes ]; then restore; fi
  exit "$rc"
}
trap failure EXIT
swap "$next" activate
activated=yes
cp -- "$stage/location.conf" "$route.$release.next"
mv -Tf -- "$route.$release.next" "$route"
nginx -t
systemctl reload nginx
systemctl is-active --quiet nginx
test "$(readlink -f "$base/current")" = "$next"
wait_for_route
printf 'ACTIVATED %s\n' "$next"
"""

def run(args, **kwargs):
    return subprocess.run(args, cwd=ROOT, check=True, **kwargs)

def git(*args):
    return run(["git", *args], capture_output=True, text=True).stdout.strip()

def sha(raw):
    return hashlib.sha256(raw).hexdigest()

def sources():
    return {name: sha((ROOT / name).read_bytes()) for name in git("ls-files", "--", ".").splitlines()}

def require(condition, message):
    if not condition:
        raise ValueError(message)

def validate():
    require(S["host"] == "82.157.43.206" and S["sshPort"] == 22 and S["user"] == "root", "Release precondition failed")
    require(F["remoteRoot"] == "/opt/overload-express-physics", "Release precondition failed")
    require(F["publicPath"] == "/overload-express-physics/", "Release precondition failed")
    require(F["publicUrl"] == "http://82.157.43.206/overload-express-physics/", "Release precondition failed")
    require(F["nginxLocationFile"] == "/etc/nginx/public-apps.d/overload-express-physics.conf", "Release precondition failed")
    require(F["nginxParentFile"] == "/etc/nginx/sites-enabled/public-apps-frontend", "Release precondition failed")
    require(Path(S["sshKeyPath"]).is_file() and Path(S["sshKnownHostsPath"]).is_file(), "Release precondition failed")
    require(not git("status", "--porcelain", "--", "."), "Commit project changes before preparing a release")

def prepare(out):
    validate()
    out.mkdir(parents=True, exist_ok=False)
    npm = shutil.which("npm.cmd" if __import__("os").name == "nt" else "npm")
    require(npm, "Release precondition failed")
    for command in ("test", "run build"):
        with (out / (command.replace(" ", "-") + ".log")).open("w", encoding="utf-8") as log:
            run([npm, *command.split()], stdout=log, stderr=subprocess.STDOUT)
    commit = git("rev-parse", "HEAD")
    release = "physics-" + datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ") + "-" + commit[:12]
    files = {name: sha((ROOT / "dist" / name).read_bytes()) for name in ("index.html", "game.bundle.js")}
    with tarfile.open(out / "web.tar", "w", format=tarfile.USTAR_FORMAT) as package:
        for name in files:
            path = ROOT / "dist" / name
            require(path.is_file() and not path.is_symlink(), "Release precondition failed")
            package.add(path, arcname=name)
    manifest = dict(commit=commit, release=release, files=files, sources=sources(),
                    archive=sha((out / "web.tar").read_bytes()), checkedCommands=["npm test", "npm run build"])
    (out / "release.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    print(json.dumps(dict(prepared=str(out), release=release, files=files)), flush=True)

def remote(action, manifest, out, payload=b""):
    args = [action, F["remoteRoot"], F["nginxLocationFile"], F["nginxParentFile"], F["publicPath"],
            S["host"], manifest["release"], manifest["archive"],
            manifest["files"]["index.html"], manifest["files"]["game.bundle.js"]]
    command = "bash -c " + shlex.quote(REMOTE) + " -- " + " ".join(map(shlex.quote, args))
    ssh = ["ssh", "-i", S["sshKeyPath"], "-p", str(S["sshPort"]), "-o", "StrictHostKeyChecking=yes",
           "-o", "UserKnownHostsFile=" + S["sshKnownHostsPath"], "-o", "BatchMode=yes",
           "-o", "IdentitiesOnly=yes", "-o", "ConnectTimeout=10", S["user"] + "@" + S["host"], command]
    result = subprocess.run(ssh, input=payload, capture_output=True, timeout=60)
    with (out / "remote.log").open("ab") as log:
        log.write(result.stdout); log.write(result.stderr)
    print(result.stdout.decode("utf-8", "replace").strip(), flush=True)
    if result.returncode:
        raise RuntimeError("Remote command failed; inspect " + str(out / "remote.log"))

def public(manifest, out):
    rows = []
    for name, expected in manifest["files"].items():
        url = F["publicUrl"] + ("" if name == "index.html" else name) + "?v=" + manifest["release"]
        with OPENER.open(Request(url, headers={"Cache-Control": "no-cache"}), timeout=12) as response:
            raw, status = response.read(), response.status
        (out / ("public-" + name)).write_bytes(raw)
        require(status == 200 and sha(raw) == expected, "Public artifact mismatch for " + name)
        rows.append(dict(file=name, bytes=len(raw), status=status, sha256=sha(raw)))
    return rows

def publish(out, dry_run):
    validate()
    manifest = json.loads((out / "release.json").read_text(encoding="utf-8"))
    require(manifest["commit"] == git("rev-parse", "HEAD") and manifest["sources"] == sources(), "Release precondition failed")
    require(re.fullmatch(r"physics-[0-9]{8}T[0-9]{6}Z-[0-9a-f]{12}", manifest["release"]), "Release precondition failed")
    require(manifest["archive"] == sha((out / "web.tar").read_bytes()), "Release precondition failed")
    require(set(manifest["files"]) == {"index.html", "game.bundle.js"}, "Release precondition failed")
    require(manifest["checkedCommands"] == ["npm test", "npm run build"], "Release precondition failed")
    with tarfile.open(out / "web.tar") as package:
        require(package.getnames() == ["index.html", "game.bundle.js"], "Release precondition failed")
        for name, expected in manifest["files"].items():
            require(package.getmember(name).isfile() and sha(package.extractfile(name).read()) == expected, "Release precondition failed")
    if dry_run:
        print(json.dumps(dict(dryRun=True, release=manifest["release"], url=F["publicUrl"], packageVerified=True)))
        return
    remote("deploy", manifest, out, (out / "web.tar").read_bytes())
    try:
        rows = public(manifest, out)
        remote("verify", manifest, out)
    except Exception:
        remote("rollback", manifest, out)
        raise
    receipt = dict(commit=manifest["commit"], release=manifest["release"], publicUrl=F["publicUrl"],
                   verifiedUTC=datetime.now(timezone.utc).isoformat(), files=rows)
    (out / "public-result.json").write_text(json.dumps(receipt, indent=2), encoding="utf-8")
    print(json.dumps(receipt), flush=True)

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=["prepare", "publish"])
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--dry-run", action="store_true")
    arguments = parser.parse_args()
    if arguments.action == "prepare":
        require(not arguments.dry_run, "Use publish --dry-run after prepare")
        prepare(arguments.out.resolve())
    else:
        publish(arguments.out.resolve(), arguments.dry_run)
