"""Emit a review inventory for one committed Coven source tree as JSON.

Run python3 scripts/castle-census.py PATH_TO_COVEN FULL_COMMIT > census.json.
Compare output between revisions and inspect all changed implementations.
Lexical groups are review leads only. This script cannot establish authority.
"""
import io
import json
from pathlib import PurePosixPath
import re
import subprocess
import sys
import tarfile


ROOT = "crates/coven-cli/src/"
AUTHORITY = re.compile(
    r"crate::ward::|crate::ward\b|\bward::[A-Za-z_]|threads_gate::|coven_threads_core::|"
    r"proposal_store::|proposal_scheduler::|ward_identity::|ward_probes::|decide_threads_proposal"
)
CASTLE = re.compile(r"\bcoven_host\b|\bhost_sync\b|\bhost_worker\b|/host/|\bhost_cli\b")
MUTATION = re.compile(
    r"\b(?:write|write_all|rename|remove_file|remove_dir_all|copy|persist|create_dir_all|"
    r"create_new|replace|retain_deleted|execute|execute_batch)\s*\("
)


def dispatch(source):
    lines = source.splitlines()
    start, = [i for i, line in enumerate(lines) if "match (method, route.as_ref())" in line]
    indent = len(lines[start]) - len(lines[start].lstrip())
    end = lines.index(" " * indent + "}", start + 1)
    headers = [i for i in range(start + 1, end) if re.match(r"^ {8}(?:\(|_ *=>)", lines[i])]
    arms = []
    for i, stop in zip(headers, headers[1:] + [end]):
        header, sep, _ = " ".join(lines[i:stop]).partition("=>")
        if not sep:
            raise ValueError(f"Unrecognized dispatch arm at {i + 1}")
        arms.append(dict(line=i + 1, end=stop, header=" ".join(header.split())))
    if sum(arm["header"] == "_" for arm in arms) != 1:
        raise ValueError("Recheck default arm and dispatch formatting")
    if sum('"/host/"' in arm["header"] for arm in arms) != 1:
        raise ValueError("Review Castle dispatch routing")
    return arms


def census(repo, rev):
    if not re.fullmatch("[0-9a-f]{40}", rev):
        raise ValueError("Provide a full commit ID")

    def git(*args):
        return subprocess.check_output(["git", "-C", repo, *args])

    commit, tree = git("show", "-s", "--format=%H %T", rev).decode().split()
    files = {}
    listing = git("ls-tree", "-rz", rev, "--", ROOT).decode().split("\0")
    for entry in filter(None, listing):
        meta, path = entry.split("\t", 1)
        files[path.removeprefix(ROOT)] = dict(blob=meta.split()[2])
    archive = git("archive", "--format=tar", rev, ROOT)
    with tarfile.open(fileobj=io.BytesIO(archive)) as bundle:
        for member in bundle:
            if not member.isfile():
                continue
            key = member.name.removeprefix(ROOT)
            source = bundle.extractfile(member).read().decode()
            hits = {}
            for name, pattern in (("authority", AUTHORITY), ("castle", CASTLE), ("mutation", MUTATION)):
                hits[name] = [i for i, line in enumerate(source.splitlines(), 1) if pattern.search(line)]
            hits["audit_insert"] = [i for i, line in enumerate(source.splitlines(), 1)
                                    if "INSERT INTO ward_audit" in line]
            files[key].update(hits)
            if key == "api.rs":
                arms = dispatch(source)
    if any("authority" not in row for row in files.values()):
        raise ValueError("Archive omitted tracked files. Inspect attributes or non-regular entries.")
    summary = {name: sum(bool(row[name]) for row in files.values())
               for name in ("authority", "castle", "mutation")}
    summary["audit_lines"] = sum(len(row["audit_insert"]) for row in files.values())
    summary["api_audit_lines"] = sum(len(row["audit_insert"]) for path, row in files.items()
                                     if path == "api.rs" or PurePosixPath(path).parent == PurePosixPath("api"))
    summary.update(files=len(files), headers=len(arms) - 1, default=1)
    return dict(commit=commit, tree=tree, summary=summary, dispatch=arms, files=files)


if __name__ == "__main__":
    print(json.dumps(census(*sys.argv[1:]), indent=2))
