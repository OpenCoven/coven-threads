"""Emit a review inventory for one committed Coven source tree as JSON.

Run python3 scripts/castle-census.py PATH_TO_COVEN FULL_COMMIT > census.json.
Compare output between revisions and inspect all changed implementations.
Binary blobs are retained separately; Rust source files must be valid UTF-8.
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


def decode_source(path, raw):
    """Return (text, None) for UTF-8 text without NUL bytes, or (None, reason) for binary blobs.

    Refuses non-UTF-8 or NUL-containing Rust source files so a `.rs` file cannot
    masquerade as a binary asset to bypass lexical review.
    """
    reasons = []
    if b"\x00" in raw:
        reasons.append("nul_byte")
    try:
        text = raw.decode("utf-8")
    except UnicodeDecodeError:
        text = None
        reasons.append("invalid_utf8")
    if reasons:
        reason = "+".join(reasons)
        if PurePosixPath(path).suffix.lower() == ".rs":
            raise ValueError(f"Rust source file is not valid UTF-8 text ({reason}): {path}")
        return None, reason
    return text, None


def census(repo, rev):
    if not re.fullmatch("[0-9a-f]{40}", rev):
        raise ValueError("Provide a full commit ID")

    def git(*args):
        return subprocess.check_output(["git", "-C", repo, *args])

    commit, tree = git("show", "-s", "--format=%H %T", rev).decode().split()
    tracked = {}
    listing = git("ls-tree", "-rz", rev, "--", ROOT).decode().split("\0")
    for entry in filter(None, listing):
        meta, path = entry.split("\t", 1)
        tracked[path.removeprefix(ROOT)] = meta.split()[2]
    files = {}
    binary_files = {}
    arms = None
    archive = git("archive", "--format=tar", rev, ROOT)
    with tarfile.open(fileobj=io.BytesIO(archive)) as bundle:
        for member in bundle:
            if not member.isfile():
                continue
            key = member.name.removeprefix(ROOT)
            if key not in tracked:
                raise ValueError(f"Archive contained untracked file: {key}")
            if key in files or key in binary_files:
                raise ValueError(f"Archive contained duplicate file: {key}")
            raw = bundle.extractfile(member).read()
            source, binary_reason = decode_source(key, raw)
            if binary_reason is not None:
                ext = PurePosixPath(key).suffix.lower() or "(none)"
                binary_files[key] = dict(
                    blob=tracked[key],
                    bytes=len(raw),
                    extension=ext,
                    reason=binary_reason,
                )
                continue
            lines = source.splitlines()
            hits = dict(blob=tracked[key])
            for name, pattern in (("authority", AUTHORITY), ("castle", CASTLE), ("mutation", MUTATION)):
                hits[name] = [i for i, line in enumerate(lines, 1) if pattern.search(line)]
            hits["audit_insert"] = [i for i, line in enumerate(lines, 1)
                                    if "INSERT INTO ward_audit" in line]
            files[key] = hits
            if key == "api.rs":
                arms = dispatch(source)
    if set(files) | set(binary_files) != set(tracked):
        raise ValueError("Archive omitted tracked files. Inspect attributes or non-regular entries.")
    if arms is None:
        raise ValueError(f"Missing {ROOT}api.rs")
    files = dict(sorted(files.items()))
    binary_files = dict(sorted(binary_files.items()))
    binary_extensions = {}
    for row in binary_files.values():
        ext = row["extension"]
        binary_extensions[ext] = binary_extensions.get(ext, 0) + 1
    binary_extensions = dict(sorted(binary_extensions.items()))
    summary = {name: sum(bool(row[name]) for row in files.values())
               for name in ("authority", "castle", "mutation")}
    summary["audit_lines"] = sum(len(row["audit_insert"]) for row in files.values())
    summary["api_audit_lines"] = sum(len(row["audit_insert"]) for path, row in files.items()
                                     if path == "api.rs" or PurePosixPath(path).parent == PurePosixPath("api"))
    summary.update(
        files=len(files),
        binary_files=len(binary_files),
        binary_extensions=binary_extensions,
        headers=len(arms) - 1,
        default=1,
    )
    return dict(
        commit=commit,
        tree=tree,
        summary=summary,
        dispatch=arms,
        files=files,
        binary_files=binary_files,
    )


if __name__ == "__main__":
    print(json.dumps(census(*sys.argv[1:]), indent=2))
