"""Migrate only the playground bind home to a Docker volume; retain rollback containers."""
import json, subprocess

def run(*args):
    return subprocess.check_output(["docker", *args], text=True).strip()

def inspect(name):
    return json.loads(run("inspect", name))[0]

main = inspect("hermes-playground")
edge = inspect("hermes-playground-web-edge")
volume = "hermes-playground-data"
run("volume", "create", volume)
run("stop", "hermes-playground-web-edge", "hermes-playground")
source = next(m["Source"] for m in main["Mounts"] if m["Destination"] == "/opt/data")
run("run", "--rm", "--entrypoint", "sh", "-v", source+":/source:ro", "-v", volume+":/target", main["Config"]["Image"], "-c", "cp -a /source/. /target/ && chown -R 0:0 /target && chmod 700 /target")
for name in ("hermes-playground-web-edge", "hermes-playground"):
    run("rename", name, name+"-bind-backup")

def recreate(old, name, mounts, network=None):
    args = ["run", "-d", "--name", name]
    if network:
        args += ["--network", network]
    for keyval in old["Config"].get("Env", []):
        args += ["-e", keyval]
    if old["Config"].get("User"):
        args += ["--user", old["Config"]["User"]]
    for mount in mounts:
        args += ["-v", mount]
    for port, bindings in (old["HostConfig"].get("PortBindings") or {}).items():
        for b in bindings or []:
            args += ["-p", b["HostIp"]+":"+b["HostPort"]+":"+port]
    args += [old["Config"]["Image"], *(old["Config"].get("Cmd") or [])]
    run(*args)

recreate(main, "hermes-playground", [volume+":/opt/data"])
recreate(edge, "hermes-playground-web-edge", [m["Source"]+":"+m["Destination"]+(":ro" if not m["RW"] else "") for m in edge["Mounts"]], "container:hermes-playground")
print("Playground migrated; original stopped containers retained with -bind-backup suffix.")
