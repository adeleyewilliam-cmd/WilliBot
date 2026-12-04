"""
WilliBot Project Intelligence - read-only local project explorer.

Mount this router in server.py:
    from project_intelligence import router as project_intelligence_router
    app.include_router(project_intelligence_router)

The selected workspace path is stored in .willibot-project.json beside server.py.
No source files are modified by this module.
"""
from __future__ import annotations

import ast
import json
import os
import re
from pathlib import Path
from typing import Any

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, Field

router = APIRouter(prefix="/api/project", tags=["Project Intelligence"])

BASE_DIR = Path(__file__).resolve().parent
WORKSPACE_CONFIG = BASE_DIR / ".willibot-project.json"

MAX_FILES = 10_000
MAX_FILE_BYTES = 512_000
MAX_TOTAL_BYTES = 50 * 1024 * 1024
DEFAULT_SEARCH_LIMIT = 20

ALLOWED_EXTENSIONS = {
    ".py", ".pyi", ".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs",
    ".css", ".scss", ".html", ".htm", ".json", ".toml", ".yaml",
    ".yml", ".md", ".mdx", ".sql", ".sh", ".ps1", ".bat", ".cmd",
    ".ini", ".cfg", ".conf", ".txt", ".xml", ".svg",
}

IGNORED_DIRS = {
    ".git", ".hg", ".svn", ".venv", "venv", "env", "__pycache__",
    "node_modules", ".idea", ".vscode", ".pytest_cache", ".mypy_cache",
    ".ruff_cache", ".next", ".nuxt", ".turbo", "dist", "build",
    "coverage", ".coverage", "site-packages", "target", "vendor",
}

SENSITIVE_NAMES = {
    ".env", ".env.local", ".env.development", ".env.production",
    "id_rsa", "id_ed25519", "credentials", "secrets", "secret",
    "secrets.json", "credentials.json", "service-account.json",
}

SENSITIVE_SUFFIXES = {
    ".db", ".sqlite", ".sqlite3", ".pem", ".p12", ".pfx", ".key",
    ".keystore", ".jks", ".log", ".zip", ".7z", ".rar", ".exe",
    ".dll", ".so", ".dylib", ".bin", ".pyc",
}

SECRET_PATTERNS = [
    re.compile(r"(?i)(api[_-]?key|secret|password|token)\s*[:=]\s*['\"][^'\"]{8,}['\"]"),
    re.compile(r"\bsk-[A-Za-z0-9_-]{20,}\b"),
    re.compile(r"\bgh[pousr]_[A-Za-z0-9]{20,}\b"),
]

class SelectWorkspaceRequest(BaseModel):
    path: str = Field(min_length=3, max_length=2048)

def _load_workspace() -> Path | None:
    try:
        data = json.loads(WORKSPACE_CONFIG.read_text(encoding="utf-8"))
        raw = data.get("workspace")
        if not isinstance(raw, str) or not raw.strip():
            return None
        candidate = Path(raw).expanduser().resolve(strict=True)
        return candidate if candidate.is_dir() else None
    except (OSError, ValueError, TypeError, RuntimeError, json.JSONDecodeError):
        return None

def _is_protected_root(path: Path) -> bool:
    p = str(path).replace("\\", "/").rstrip("/").lower()
    home = str(Path.home().resolve()).replace("\\", "/").rstrip("/").lower()
    protected = {
        "/", "c:", "c:", "/etc", "/usr", "/var", "/proc", "/sys", "/dev",
        "/windows", "/program files", "/program files (x86)",
        f"{home}/appdata",
    }
    if p in protected or p == home:
        return True
    if re.fullmatch(r"[a-z]:", p):
        return True
    if p.startswith("/windows/") or p.startswith("/system/"):
        return True
    if p.startswith("c:/windows/") or p.startswith("c:/program files"):
        return True
    return False

def _require_workspace() -> Path:
    root = _load_workspace()
    if root is None:
        raise HTTPException(status_code=409, detail="No valid project workspace is selected.")
    return root

def _is_ignored_file(path: Path) -> bool:
    name = path.name.lower()
    if name in SENSITIVE_NAMES or name.startswith(".env"):
        return True
    if path.suffix.lower() in SENSITIVE_SUFFIXES:
        return True
    if name.endswith((".lock", ".map")):
        return True
    if name in {"package-lock.json", "pnpm-lock.yaml", "yarn.lock", "poetry.lock"}:
        return True
    return path.suffix.lower() not in ALLOWED_EXTENSIONS

def _contains_secret_pattern(path: Path) -> bool:
    """Return True when a small text file appears to contain a literal credential."""
    try:
        if path.stat().st_size > MAX_FILE_BYTES:
            return False
        content = path.read_text(encoding="utf-8")
    except (OSError, UnicodeError):
        return False
    return any(pattern.search(content) for pattern in SECRET_PATTERNS)


def _walk_files(root: Path):
    total_bytes = 0
    count = 0
    for current, dirs, files in os.walk(root, topdown=True, followlinks=False):
        current_path = Path(current)
        dirs[:] = [
            d for d in dirs
            if d.lower() not in IGNORED_DIRS
            and not (current_path / d).is_symlink()
        ]
        for filename in files:
            path = current_path / filename
            if path.is_symlink() or _is_ignored_file(path):
                continue
            if _contains_secret_pattern(path):
                continue
            try:
                size = path.stat().st_size
            except OSError:
                continue
            if size > MAX_FILE_BYTES:
                continue
            if total_bytes + size > MAX_TOTAL_BYTES or count >= MAX_FILES:
                return
            total_bytes += size
            count += 1
            yield path, size

def _safe_file(root: Path, relative_path: str) -> Path:
    if not relative_path or "\x00" in relative_path:
        raise HTTPException(status_code=400, detail="A valid relative file path is required.")
    requested = Path(relative_path)
    if requested.is_absolute() or any(part == ".." for part in requested.parts):
        raise HTTPException(status_code=403, detail="Only paths inside the selected workspace are allowed.")
    try:
        candidate = (root / requested).resolve(strict=True)
    except (OSError, RuntimeError):
        raise HTTPException(status_code=404, detail="File not found.")
    try:
        candidate.relative_to(root)
    except ValueError:
        raise HTTPException(status_code=403, detail="The requested path is outside the selected workspace.")
    if not candidate.is_file() or _is_ignored_file(candidate):
        raise HTTPException(status_code=404, detail="File not found or file type is excluded.")
    if candidate.stat().st_size > MAX_FILE_BYTES:
        raise HTTPException(status_code=413, detail="File exceeds the 512 KB inspection limit.")
    return candidate

def _read_text(path: Path) -> str | None:
    try:
        return path.read_text(encoding="utf-8")
    except UnicodeDecodeError:
        try:
            return path.read_text(encoding="utf-8-sig")
        except (OSError, UnicodeError):
            return None
    except OSError:
        return None

def _python_symbols(source: str) -> list[dict[str, Any]]:
    try:
        tree = ast.parse(source)
    except SyntaxError:
        return []
    symbols = []
    for node in ast.walk(tree):
        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)):
            symbols.append({
                "name": node.name,
                "kind": "class" if isinstance(node, ast.ClassDef) else "function",
                "line": node.lineno,
                "end_line": getattr(node, "end_lineno", node.lineno),
            })
    return sorted(symbols, key=lambda item: item["line"])

def _symbols(path: Path, source: str) -> list[dict[str, Any]]:
    if path.suffix.lower() == ".py":
        return _python_symbols(source)
    patterns = [
        (r"^\s*(?:export\s+)?(?:default\s+)?class\s+([A-Za-z_$][\w$]*)", "class"),
        (r"^\s*(?:export\s+)?(?:async\s+)?function\s+([A-Za-z_$][\w$]*)", "function"),
        (r"^\s*(?:export\s+)?(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?(?:\([^)]*\)|[A-Za-z_$][\w$]*)\s*=>", "function"),
        (r"^\s*@(?:app|router)\.(?:get|post|put|patch|delete)\s*\(", "route"),
    ]
    found = []
    for number, line in enumerate(source.splitlines(), 1):
        for pattern, kind in patterns:
            match = re.search(pattern, line)
            if match:
                name = match.group(1) if match.lastindex else "API route"
                found.append({"name": name, "kind": kind, "line": number})
                break
    return found

def _scan(root: Path) -> list[dict[str, Any]]:
    results = []
    for path, size in _walk_files(root):
        relative = path.relative_to(root).as_posix()
        source = _read_text(path)
        if source is None:
            continue
        results.append({
            "path": relative,
            "size_bytes": size,
            "lines": len(source.splitlines()),
            "symbols": _symbols(path, source),
        })
    return results

@router.get("/status")
def project_status():
    root = _load_workspace()
    if root is None:
        return {"selected": False, "workspace": None, "message": "Select a project folder to begin."}
    return {
        "selected": True,
        "workspace": str(root),
        "message": "Workspace selected. Scan it to build the project index.",
    }

@router.post("/select")
def select_project_workspace(request: SelectWorkspaceRequest):
    raw = request.path.strip().strip('"')
    try:
        candidate = Path(raw).expanduser().resolve(strict=True)
    except (OSError, RuntimeError):
        raise HTTPException(status_code=400, detail="That folder does not exist or cannot be accessed.")
    if not candidate.is_dir():
        raise HTTPException(status_code=400, detail="Select a folder, not a file.")
    if _is_protected_root(candidate):
        raise HTTPException(status_code=403, detail="For safety, select a project folder rather than a system or home root.")
    try:
        WORKSPACE_CONFIG.write_text(
            json.dumps({"workspace": str(candidate)}, indent=2),
            encoding="utf-8",
        )
    except OSError as exc:
        raise HTTPException(status_code=500, detail=f"Could not save workspace selection: {exc}")
    return {"selected": True, "workspace": str(candidate)}

@router.get("/tree")
def project_tree():
    root = _require_workspace()
    files = _scan(root)
    return {
        "workspace": str(root),
        "file_count": len(files),
        "files": [
            {"path": item["path"], "size_bytes": item["size_bytes"], "lines": item["lines"], "symbol_count": len(item["symbols"])}
            for item in files
        ],
        "limits": {"max_files": MAX_FILES, "max_file_bytes": MAX_FILE_BYTES, "max_total_bytes": MAX_TOTAL_BYTES},
        "excluded": ["environment files and likely secrets", "database and binary files", "virtual environments", "node_modules", ".git", "build and cache folders"],
    }

@router.get("/search")
def search_project(
    q: str = Query(min_length=2, max_length=200),
    limit: int = Query(default=DEFAULT_SEARCH_LIMIT, ge=1, le=50),
):
    root = _require_workspace()
    terms = [term.lower() for term in re.findall(r"[A-Za-z0-9_./-]+", q) if len(term) > 1]
    if not terms:
        raise HTTPException(status_code=400, detail="Enter at least two searchable characters.")
    matches = []
    for path, _size in _walk_files(root):
        source = _read_text(path)
        if source is None:
            continue
        lines = source.splitlines()
        lowered_path = path.relative_to(root).as_posix().lower()
        score = sum(lowered_path.count(term) * 3 for term in terms)
        hits = []
        for index, line in enumerate(lines):
            lower = line.lower()
            line_score = sum(lower.count(term) for term in terms)
            if line_score:
                score += line_score
                hits.append({"line": index + 1, "text": line.strip()[:260]})
        if score:
            matches.append({
                "path": path.relative_to(root).as_posix(),
                "score": score,
                "hits": hits[:8],
                "symbols": _symbols(path, source)[:80],
            })
    matches.sort(key=lambda item: item["score"], reverse=True)
    return {"query": q, "results": matches[:limit], "result_count": len(matches)}

@router.get("/file")
def read_project_file(path: str = Query(min_length=1, max_length=2048)):
    root = _require_workspace()
    candidate = _safe_file(root, path)
    source = _read_text(candidate)
    if source is None:
        raise HTTPException(status_code=415, detail="File is not readable as UTF-8 text.")
    lines = source.splitlines()
    return {
        "path": candidate.relative_to(root).as_posix(),
        "line_count": len(lines),
        "content": source,
        "numbered_lines": [{"line": index + 1, "text": line} for index, line in enumerate(lines)],
        "symbols": _symbols(candidate, source),
    }


# Structure-aware retrieval V2

def retrieve_project_context(query: str, max_files: int = 8,
                             max_chars: int = 24000) -> str | None:
    """Rank source blocks, prioritise exact endpoints and follow local calls."""
    root = _load_workspace()
    if root is None or not query.strip():
        return None
    max_files = max(1, min(max_files, 20))
    max_chars = max(1000, min(max_chars, 60000))
    q = query.lower()
    stop = set('the and for with that this what when where which how does from into your you are was were have can could would should please explain show tell find about my our actual exact relevant each every identify provide want code source file line lines number numbers implementation function functions inspect trace complete using only'.split())
    terms = set(re.findall(r'[a-z_][a-z0-9_]{2,}', q)) - stop
    terms |= {part for term in terms for part in term.split('_') if len(part) >= 3 and part not in stop}
    patterns = [re.compile(r'(?<![a-z0-9])' + re.escape(t) + r'(?![a-z0-9])') for t in sorted(terms)[:80]]
    routes = set(re.findall(r'/[a-zA-Z0-9_./{}-]+', query))
    blocks = []
    for path, _size in _walk_files(root):
        source = _read_text(path)
        if source is None:
            continue
        rel = path.relative_to(root).as_posix()
        lines = source.splitlines()
        explicit = bool(re.search(r'(?<![\w.-])' + re.escape(path.name.lower()) + r'(?![\w.-])', q))
        backup = bool(re.search(r'backup|\.bak$|\.old$', path.name.lower()))
        def add(start, end, name, kind, calls=(), decorators=()):
            if end < start:
                return
            body = '\n'.join(lines[start-1:end])
            lower = body.lower()
            score = sum(3 + min(len(p.findall(lower)), 4)*2 for p in patterns if p.search(lower))
            score += sum(12 for p in patterns if p.search(name.lower()))
            exact = kind != 'text' and kind != 'module' and bool(re.search(r'\b'+re.escape(name.lower())+r'\b', q))
            endpoint = any(route.lower() in d.lower() for route in routes for d in decorators)
            score += 100*exact + 180*endpoint
            if score:
                score += 30*explicit + 8*(kind in ('function','class','endpoint'))
            if backup and not explicit:
                score *= .2
            blocks.append(dict(path=rel, start=start, end=end, name=name, kind=kind, calls=set(calls), score=score, lines=lines, explicit=explicit, endpoint=endpoint))
        def windows(start, end, kind='text'):
            for pos in range(start, end+1, 48):
                add(pos, min(pos+59, end), 'source_block', kind)
                if pos+59 >= end:
                    break
        if path.suffix.lower() == '.py':
            try:
                tree = ast.parse(source)
            except (SyntaxError, ValueError, RecursionError):
                windows(1,len(lines)); continue
            cursor = 1
            for node in tree.body:
                if not isinstance(node,(ast.FunctionDef,ast.AsyncFunctionDef,ast.ClassDef)):
                    continue
                start = min([node.lineno]+[d.lineno for d in node.decorator_list])
                end = node.end_lineno or node.lineno
                windows(cursor,start-1,'module')
                decorators = [ast.get_source_segment(source,d) or '' for d in node.decorator_list]
                calls = {n.func.id for n in ast.walk(node) if isinstance(n,ast.Call) and isinstance(n.func,ast.Name)}
                kind = 'class' if isinstance(node,ast.ClassDef) else 'function'
                if any(re.search(r'\.(get|post|put|patch|delete|websocket|head|options)\s*\(',d) for d in decorators):
                    kind = 'endpoint'
                add(start,end,node.name,kind,calls,decorators)
                cursor = end+1
            windows(cursor,len(lines),'module')
        else:
            windows(1,len(lines))
    ranked = sorted((b for b in blocks if b['score'] >= 8),key=lambda b:(b['endpoint'],b['score']),reverse=True)
    if not ranked:
        return None
    # Prefer direct definitions in the caller's module; skip ambiguous cross-file matches.
    index = {}
    for b in blocks:
        if b['kind'] in ('function','class','endpoint'):
            index.setdefault(b['name'],[]).append(b)
    related = []
    for primary in ranked[:4]:
        for name in sorted(primary['calls']):
            candidates = index.get(name,[])
            local = [b for b in candidates if b['path']==primary['path']]
            if local:
                candidates = local
            if len(candidates)==1 and candidates[0] is not primary:
                related.append(candidates[0])
    # Reserve priority for the best matching implementation and its dependencies.
    ordered = ranked[:1] + related + ranked[1:]
    sections, selected, seen = [], set(), set()
    sep = '\n\n--- PROJECT SOURCE BLOCK ---\n\n'
    used = 0
    for b in ordered:
        key = (b['path'],b['start'],b['end'])
        if key in seen or (b['path'] not in selected and len(selected)>=max_files):
            continue
        seen.add(key)
        remaining = max_chars-used-(len(sep) if sections else 0)
        if remaining < 300:
            break
        header = f"FILE: {b['path']}\nSYMBOL: {b['name']}\nTYPE: {b['kind']}\n"
        body = []
        size = len(header)+100
        for n in range(b['start'],b['end']+1):
            line = f"{n}: {b['lines'][n-1]}"
            if size+len(line)+1 > remaining:
                break
            body.append(line); size += len(line)+1
        if not body:
            continue
        end = b['start']+len(body)-1
        section = header+f"LINES: {b['start']}-{end}\nSOURCE:\n"+'\n'.join(body)
        if end < b['end']:
            section += '\n[EXCERPT TRUNCATED: remaining lines omitted]'
        if len(section)>remaining:
            continue
        used += len(section)+(len(sep) if sections else 0)
        sections.append(section); selected.add(b['path'])
    if not sections:
        return None
    print(f'[WilliBot Project Intelligence V2] Retrieved {len(sections)} source blocks from {len(selected)} files ({used} characters).')
    return sep.join(sections)
