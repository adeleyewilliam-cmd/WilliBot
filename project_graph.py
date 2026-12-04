"""Read-only static cross-module evidence for explicitly named Python files."""
from __future__ import annotations
import ast
import re
from pathlib import Path
import project_intelligence as pi

SEP = '\n\n--- PROJECT SOURCE BLOCK ---\n\n'

def graph_context(query: str, budget: int = 8000) -> str | None:
    names = list(dict.fromkeys(re.findall(r'[\w./-]+\.py\b', query)))
    if not 2 <= len(names) <= 8:
        return None
    root = pi._load_workspace()
    if root is None:
        return None
    files = {}
    for name in names:
        try:
            p = pi._safe_file(root, name)
            if any(x.lower() in pi.IGNORED_DIRS for x in p.relative_to(root).parts[:-1]) or pi._contains_secret_pattern(p):
                continue
            source = pi._read_text(p)
            if source is not None:
                files[p.relative_to(root).as_posix()] = (source.splitlines(), ast.parse(source))
        except Exception:
            continue
    if len(files) != len(names):
        return None
    modules = {str(Path(p).with_suffix('')).replace('/', '.'): p for p in files}
    spans = {p: [] for p in files}
    def add(p, node, label, context=0):
        lines = files[p][0]
        a = max(1, node.lineno-context)
        b = min(len(lines), (node.end_lineno or node.lineno)+context)
        item = (a,b,label)
        if item not in spans[p]: spans[p].append(item)
    edges = []
    for p, (_, tree) in files.items():
        aliases = {}
        for n in ast.walk(tree):
            if isinstance(n, ast.ImportFrom) and n.level == 0 and n.module in modules:
                target = modules[n.module]
                for alias in n.names:
                    aliases[alias.asname or alias.name] = (target, alias.name)
                add(p,n,'import')
            elif isinstance(n, ast.Import):
                for alias in n.names:
                    if alias.name in modules:
                        aliases[alias.asname or alias.name] = (modules[alias.name], None)
                        add(p,n,'import')
        for n in ast.walk(tree):
            if not isinstance(n, ast.Call): continue
            f = n.func
            target = aliases.get(f.id) if isinstance(f,ast.Name) else None
            if isinstance(f,ast.Attribute) and isinstance(f.value,ast.Name):
                base = aliases.get(f.value.id)
                if base and base[1] is None: target = (base[0], f.attr)
            if not target or not target[1]: continue
            dest, symbol = target
            defs = [d for d in files[dest][1].body if isinstance(d,(ast.FunctionDef,ast.AsyncFunctionDef,ast.ClassDef)) and d.name == symbol]
            if len(defs)!=1: continue
            add(p,n,'static call candidate',3)
            add(dest,defs[0],f'definition {symbol}')
            edges.append((p,n.lineno,dest,symbol))
    if not edges: return None
    # Fair per-file budgets prevent a long caller from crowding out the callee.
    sections=[]
    quota=budget//len(files)
    for p,(lines,_) in files.items():
        used=0
        for a,b,label in sorted(spans[p], key=lambda x: (0 if x[2] == "import" else 1 if x[2] == "static call candidate" else 2, x[1]-x[0])):
            header=f'FILE: {p}\nSYMBOL: {label}\nSOURCE:\n'
            body=[]
            for i in range(a,b+1):
                line=f'{i}: {lines[i-1]}'
                if used+len(SEP)+len(header)+sum(len(x)+1 for x in body)+len(line)+1>quota: break
                body.append(line)
            if body and (len(body) == b-a+1 or not label.startswith("definition ")):
                section=header+'\n'.join(body)
                sections.append(section); used+=len(section)+len(SEP)
        if not used: return None
    result=SEP.join(sections)
    print(f'[WilliBot V3.5] Graph: {len(files)} files, {len(edges)} static call candidates, {len(result)} characters; no planner',flush=True)
    return result
