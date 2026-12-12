#!/usr/bin/env python3
"""
Builds structured JSON data chunks for the Android & DSA Interview Prep Studio
from the sangilimurugan492/DSA-Learning repository (all branches inspected,
24_weeks_plan as unified superset + branch lineage metadata).
"""

import argparse
import json
import os
import re
import subprocess
from pathlib import Path

DEFAULT_SOURCE = "/Users/power/.gemini/antigravity/brain/57ff5543-8d6b-44cb-bfa2-1c4162be6e1a/scratch/dsa-ref"
DEFAULT_GIT_DIR = "/Users/power/.gemini/antigravity/brain/57ff5543-8d6b-44cb-bfa2-1c4162be6e1a/scratch/DSA-Learning.git"
DEFAULT_OUT = Path(__file__).resolve().parent.parent / "data"

TOPIC_TRACKS = [
    ("android_questions", "Android", "📱", "Core, Lifecycle, Architecture, Jetpack & Scenarios"),
    ("jetpack_compose_questions", "Jetpack Compose", "🎨", "Composables, State, Modifiers, Animations & Internals"),
    ("kotlin_questions", "Kotlin", "🟣", "Language, Null Safety, Coroutines, Flows & Idioms"),
    ("java_questions", "Java", "☕", "OOP, Collections, Streams, Concurrency & JVM/GC"),
    ("system_design", "System Design", "🏗️", "Mobile System Design, Playbooks & Case Studies"),
    ("flutter_questions", "Flutter & Dart", "💙", "Widgets, State Management, Internals & Channels"),
    ("kmp_questions", "Kotlin Multiplatform", "🔀", "expect/actual, Shared Architecture & Compose Multiplatform"),
    ("design_patterns", "Design Patterns", "🧩", "Creational, Structural, Behavioral & Architectural"),
    ("solid", "SOLID Principles", "🧱", "SRP, OCP, LSP, ISP & DIP with Mobile Examples"),
    ("testing_questions", "Testing & TDD", "🧪", "Unit Tests, Mockito, Espresso & Compose Testing"),
    ("cicd_questions", "CI/CD", "🚀", "GitHub Actions, Jenkins & Release Pipelines"),
    ("security_questions", "App Security", "🔐", "Keystore, Encryption, SSL Pinning & Biometrics"),
    ("firebase_questions", "Firebase", "🔥", "Auth, Firestore, FCM, Crashlytics & App Check"),
    ("webrtc_questions", "WebRTC", "📡", "ICE/STUN/TURN, Signaling & Android WebRTC"),
    ("github_questions", "Git & GitHub", "🌿", "Branching, Workflows, PRs & Actions"),
    ("behavioral_questions", "Behavioral & STAR", "🎤", "STAR Stories, Leadership & Critical Incident Reports"),
]

DSA_CATEGORY_META = {
    "array": ("Array Patterns", "📊"),
    "stack": ("Stack & Monotonic Stack", "📚"),
    "linked_list": ("Linked List", "🔗"),
    "double_linked_list": ("Doubly Linked List & Cache", "⛓️"),
    "BackTracking": ("Backtracking", "🌳"),
    "dp": ("Dynamic Programming", "🧮"),
    "tree": ("Trees & BST", "🌲"),
    "heap": ("Heap / Priority Queue", "⛰️"),
    "graph": ("Graphs", "🕸️"),
    "trie": ("Trie (Prefix Tree)", "🔤"),
    "simulation": ("Simulation", "⚙️"),
    "sorting": ("Sorting", "↕️"),
    "recursion": ("Recursion", "🔄"),
    "interview_problems": ("Interview Problems", "🎯"),
    "theory": ("DSA Theory & Guides", "📖"),
}

PATTERN_LABELS = {
    "linear_scan": "Linear Scan",
    "prefix_sum": "Prefix Sum",
    "kadane_algorithm": "Kadane's Algorithm",
    "two_pointer": "Two Pointer",
    "two_pointer_inplace": "Two Pointer (In-Place)",
    "sliding_window": "Sliding Window",
    "binary_search": "Binary Search",
    "hashset_lookup": "HashSet Lookup",
    "complement_search": "Complement Search",
    "set_operations": "Set Operations",
    "frequency_count": "Frequency Count",
    "bit_manipulation": "Bit Manipulation",
    "greedy": "Greedy",
    "voting_floyd": "Voting & Floyd's",
    "matrix": "Matrix",
    "string_parsing": "String Parsing",
    "one_d": "1D DP",
    "two_d": "2D DP",
    "subsequence": "Subsequence DP",
    "binary_tree": "Binary Tree",
    "bst": "Binary Search Tree",
    "traversal": "Tree Traversals",
    "bfs_dfs": "BFS & DFS",
    "shortest_path": "Shortest Path",
    "topological_sort": "Topological Sort",
    "union_find": "Union-Find (DSU)",
    "core": "Core",
}


def read_text(path: Path) -> str:
    return path.read_text(encoding="utf-8", errors="replace")


def camel_to_title(name: str) -> str:
    name = re.sub(r"([a-z])([A-Z])", r"\1 \2", name)
    name = re.sub(r"([A-Z]+)([A-Z][a-z])", r"\1 \2", name)
    name = name.replace("_", " ").replace("-", " ")
    return re.sub(r"\s+", " ", name).strip()


def extract_headings(md: str) -> list[dict]:
    headings = []
    in_code = False
    for line in md.splitlines():
        s = line.strip()
        if s.startswith("```"):
            in_code = not in_code
            continue
        if in_code:
            continue
        m = re.match(r"^(#{1,3})\s+(.+)$", s)
        if m:
            level = len(m.group(1))
            text = re.sub(r"[`*_]", "", m.group(2)).strip()
            headings.append({"level": level, "text": text})
    return headings


def count_questions(md: str) -> int:
    q = 0
    in_code = False
    for line in md.splitlines():
        s = line.strip()
        if s.startswith("```"):
            in_code = not in_code
            continue
        if in_code:
            continue
        if re.match(r"^##\s+(Q\d+|Scenario\s+\d+|Step\s+\d+|Question\s+\d+)\b", s, re.I):
            q += 1
        elif re.match(r"^###\s+Q\d+\b", s, re.I):
            q += 1
    return q


def extract_dsa_metadata(md: str, kt: str, stem: str) -> dict:
    title = camel_to_title(stem)
    if md:
        m = re.search(r"^#\s+(.+)$", md, re.M)
        if m:
            raw_title = m.group(1).strip()
            raw_title = re.sub(r"\s*[—–-]\s*Detailed Explanation\s*$", "", raw_title, flags=re.I)
            title = raw_title

    combined = (md or "") + "\n" + (kt or "")[:2000]
    lc_num = None
    lc_url = None
    m_url = re.search(r"https?://leetcode\.com/problems/[a-z0-9\-]+/?", combined)
    if m_url:
        lc_url = m_url.group(0)
    m_lc = re.search(r"LeetCode\s*#?\s*(\d+)", combined, re.I)
    if m_lc:
        lc_num = int(m_lc.group(1))

    faang = None
    m_star = re.search(r"(⭐+)", combined)
    if m_star:
        faang = len(m_star.group(1))

    time_c = None
    space_c = None
    if md:
        m_t = re.search(r"\*\*Time(?:\s+Complexity)?\*\*\s*\|\s*([^|\n]+)", md, re.I)
        if m_t:
            time_c = m_t.group(1).strip().strip("`")
        m_s = re.search(r"\*\*Space(?:\s+Complexity)?\*\*\s*\|\s*([^|\n]+)", md, re.I)
        if m_s:
            space_c = m_s.group(1).strip().strip("`")
    if not time_c and kt:
        m_t = re.search(r"Time(?:\s+Complexity)?:\s*([^\n*]+)", kt, re.I)
        if m_t:
            time_c = m_t.group(1).strip()
    if not space_c and kt:
        m_s = re.search(r"Space(?:\s+Complexity)?:\s*([^\n*]+)", kt, re.I)
        if m_s:
            space_c = m_s.group(1).strip()

    return {
        "title": title,
        "lc": lc_num,
        "lcUrl": lc_url,
        "faang": faang,
        "time": time_c,
        "space": space_c,
    }


def synthesize_md_from_kt(kt: str, title: str) -> str:
    """For the ~32 .kt files without a paired .md, build readable markdown from KDoc."""
    docs = re.findall(r"/\*\*(.*?)\*/", kt, flags=re.S)
    cleaned_blocks = []
    for d in docs[:3]:
        lines = []
        for raw in d.splitlines():
            line = re.sub(r"^\s*\*\s?", "", raw).strip()
            lines.append(line)
        text = "\n".join(lines).strip()
        if text:
            cleaned_blocks.append(text)
    body = "\n\n---\n\n".join(cleaned_blocks) if cleaned_blocks else "See the Kotlin implementation tab for full annotated code and complexity breakdown."
    return f"# {title}\n\n> *Annotated directly from Kotlin source file.*\n\n{body}\n"


def parse_week_hints(source_root: Path) -> tuple[dict, dict]:
    """
    Parse DSA/PatternWise_Prep/weeks/Week01.md..Week12.md for progressive <details> hints
    mapped by solution path (e.g. DSA/array/two_pointer/ValidPalindrom.kt) and by LC number.
    """
    hints_by_path = {}
    hints_by_lc = {}
    weeks_dir = source_root / "DSA" / "PatternWise_Prep" / "weeks"
    if not weeks_dir.exists():
        return hints_by_path, hints_by_lc

    for wf in sorted(weeks_dir.glob("Week*.md")):
        wk_num = int(re.search(r"(\d+)", wf.stem).group(1))
        text = read_text(wf)
        sections = re.split(r"(?=^###\s+\d+\.)", text, flags=re.M)
        for sec in sections:
            m_head = re.match(r"^###\s+(\d+)\.\s+(.+?)(?:\s+—\s+(🟢|🟡|🔴))?\s*$", sec.splitlines()[0].strip())
            if not m_head:
                continue
            sec_num = int(m_head.group(1))
            prob_title = m_head.group(2).strip()
            diff_emoji = m_head.group(3)
            diff = {"🟢": "Easy", "🟡": "Medium", "🔴": "Hard"}.get(diff_emoji)

            m_lc = re.search(r"LeetCode\s*#?(\d+)", sec, re.I)
            lc = int(m_lc.group(1)) if m_lc else None

            m_sol = re.search(r"`(DSA/[^`]+\.(?:kt|java))`", sec)
            sol_path = m_sol.group(1) if m_sol else None

            m_prob = re.search(r"\*\*Problem:\*\*\s*(.+)", sec)
            summary = m_prob.group(1).strip() if m_prob else ""

            details = re.findall(
                r"<details>\s*<summary>(.*?)</summary>\s*(.*?)\s*</details>",
                sec,
                flags=re.S,
            )
            hint_list = [{"label": lbl.strip(), "body": body.strip()} for lbl, body in details]

            m_starter = re.search(r"```kotlin\n(.*?)```", sec, flags=re.S)
            starter = m_starter.group(1).strip() if m_starter else ""

            entry = {
                "week12": wk_num,
                "section": sec_num,
                "title": prob_title,
                "difficulty": diff,
                "lc": lc,
                "summary": summary,
                "hints": hint_list,
                "starter": starter,
            }
            if sol_path:
                hints_by_path[sol_path] = entry
            if lc:
                hints_by_lc[lc] = entry
    return hints_by_path, hints_by_lc


def parse_master_plan_24w(source_root: Path) -> dict:
    """Parse DSA/PatternWise_Prep/MASTER_PLAN_24W.md for 24-week DSA roadmap & difficulty map."""
    path = source_root / "DSA" / "PatternWise_Prep" / "MASTER_PLAN_24W.md"
    if not path.exists():
        return {"weeks": [], "lcDiff": {}, "lcWeeks24": {}}
    text = read_text(path)

    roadmap_rows = {}
    for line in text.splitlines():
        m = re.match(r"^\|\s*\*\*(\d+)\*\*\s*\|\s*([^|]+)\|\s*([^|]+)\|\s*(\d+)\s*\|", line)
        if m:
            wk = int(m.group(1))
            roadmap_rows[wk] = {
                "week": wk,
                "dates": m.group(2).strip(),
                "focus": m.group(3).strip(),
                "count": int(m.group(4).strip()),
            }

    lc_diff = {}
    lc_weeks = {}
    week_blocks = re.split(r"(?=^###\s+Week\s+\d+)", text, flags=re.M)
    weeks_detail = []
    for blk in week_blocks:
        m_w = re.match(r"^###\s+Week\s+(\d+)\s+[—–-]\s+(.+)", blk.splitlines()[0].strip())
        if not m_w:
            continue
        wk = int(m_w.group(1))
        title = m_w.group(2).strip()
        problems = []
        for line in blk.splitlines():
            pm = re.match(r"^\|\s*(\d+)\s*\|\s*([^|]+)\|\s*([^|]+)\|\s*(🟢|🟡|🔴)\s*\|\s*([^|]+)\|", line)
            if pm:
                idx = int(pm.group(1))
                pname = pm.group(2).strip()
                lc_raw = pm.group(3).strip()
                lc = int(lc_raw) if lc_raw.isdigit() else None
                diff = {"🟢": "Easy", "🟡": "Medium", "🔴": "Hard"}.get(pm.group(4))
                sec = pm.group(5).strip()
                problems.append({
                    "num": idx,
                    "title": pname,
                    "lc": lc,
                    "difficulty": diff,
                    "section": sec,
                })
                if lc:
                    lc_diff[lc] = diff
                    lc_weeks.setdefault(lc, []).append(wk)
        m_day = re.search(r"\*\*Day plan:\*\*\s*(.+)", blk)
        day_plan = m_day.group(1).strip() if m_day else ""

        w24_file = source_root / "DSA" / "PatternWise_Prep" / "weeks24" / f"Week{wk:02d}.md"
        w24_md = read_text(w24_file) if w24_file.exists() else ""
        p24_file = source_root / "DSA" / "PatternWise_Prep" / "practice24" / f"Week{wk:02d}_Practice.md"
        p24_md = read_text(p24_file) if p24_file.exists() else ""
        t24_file = source_root / "DSA" / "PatternWise_Prep" / "testrunner24" / f"W24Week{wk:02d}Tests.kt"
        t24_kt = read_text(t24_file) if t24_file.exists() else ""

        meta = roadmap_rows.get(wk, {})
        weeks_detail.append({
            "week": wk,
            "title": title,
            "dates": meta.get("dates", ""),
            "focus": meta.get("focus", title),
            "dayPlan": day_plan,
            "problems": problems,
            "weekMd": w24_md,
            "practiceMd": p24_md,
            "testKt": t24_kt,
        })

    return {"weeks": weeks_detail, "lcDiff": lc_diff, "lcWeeks24": lc_weeks, "overviewMd": text}


def parse_master_plan_12w(source_root: Path) -> dict:
    """Parse 12-week DSA plan, weeks/, practice/, mocktest/, testrunner/."""
    mp = source_root / "DSA" / "PatternWise_Prep" / "MASTER_PLAN.md"
    overview_md = read_text(mp) if mp.exists() else ""
    weeks = []
    for wk in range(1, 13):
        wf = source_root / "DSA" / "PatternWise_Prep" / "weeks" / f"Week{wk:02d}.md"
        pf = source_root / "DSA" / "PatternWise_Prep" / "practice" / f"Week{wk:02d}_Practice.md"
        mf = source_root / "DSA" / "PatternWise_Prep" / "mocktest" / f"Week{wk:02d}Mock.kt"
        tf = source_root / "DSA" / "PatternWise_Prep" / "testrunner" / f"Week{wk:02d}Tests.kt"

        w_md = read_text(wf) if wf.exists() else ""
        title = f"Week {wk}"
        if w_md:
            m = re.match(r"^#\s+(?:📅\s*)?(.+)", w_md.splitlines()[0].strip())
            if m:
                title = m.group(1).strip()
        weeks.append({
            "week": wk,
            "title": title,
            "weekMd": w_md,
            "practiceMd": read_text(pf) if pf.exists() else "",
            "mockKt": read_text(mf) if mf.exists() else "",
            "testKt": read_text(tf) if tf.exists() else "",
        })
    return {"overviewMd": overview_md, "weeks": weeks}


def parse_topic_plans(source_root: Path) -> dict:
    """Parse Topic_Wise_Prep (24W), Daily_Topic_Prep (12W), interview_schedule, Daily_Interview_Prep."""
    tw_24_root = source_root / "Topic_Wise_Prep"
    tw_24_master = read_text(tw_24_root / "MASTER_PLAN_24W.md") if (tw_24_root / "MASTER_PLAN_24W.md").exists() else ""
    tw_24_daily = []
    for f in sorted((tw_24_root / "daily").glob("Week*.md")):
        md = read_text(f)
        m = re.match(r"^#\s+(.+)", md.splitlines()[0].strip()) if md else None
        tw_24_daily.append({
            "id": f.stem,
            "title": m.group(1).strip() if m else f.stem,
            "md": md,
        })
    tw_24_phases = []
    for f in sorted((tw_24_root / "weekly").glob("Phase*.md")):
        md = read_text(f)
        m = re.match(r"^#\s+(.+)", md.splitlines()[0].strip()) if md else None
        tw_24_phases.append({
            "id": f.stem,
            "title": m.group(1).strip() if m else f.stem,
            "md": md,
        })

    dt_12_root = source_root / "Daily_Topic_Prep"
    dt_12_master = read_text(dt_12_root / "MASTER_PLAN.md") if (dt_12_root / "MASTER_PLAN.md").exists() else ""
    dt_12_weeks = []
    for f in sorted((dt_12_root / "weeks").glob("Week*.md")):
        md = read_text(f)
        m = re.match(r"^#\s+(.+)", md.splitlines()[0].strip()) if md else None
        dt_12_weeks.append({
            "id": f.stem,
            "title": m.group(1).strip() if m else f.stem,
            "md": md,
        })

    sched_root = source_root / "interview_schedule"
    sched_docs = []
    for f in sorted(sched_root.rglob("*.md")):
        rel = f.relative_to(sched_root).as_posix()
        md = read_text(f)
        m = re.match(r"^#\s+(.+)", md.splitlines()[0].strip()) if md else None
        sched_docs.append({
            "id": rel[:-3],
            "path": rel,
            "title": m.group(1).strip() if m else f.stem,
            "md": md,
        })

    prompts = []
    for f in sorted((source_root / "Daily_Interview_Prep").glob("*.md")):
        md = read_text(f)
        m = re.match(r"^#\s+(.+)", md.splitlines()[0].strip()) if md else None
        prompts.append({
            "id": f.stem,
            "title": m.group(1).strip() if m else f.stem,
            "md": md,
        })

    return {
        "topic24": {
            "overviewMd": tw_24_master,
            "daily": tw_24_daily,
            "phases": tw_24_phases,
        },
        "topic12": {
            "overviewMd": dt_12_master,
            "weeks": dt_12_weeks,
        },
        "interviewSchedule": sched_docs,
        "dailyPrompts": prompts,
    }


def collect_branch_lineage(git_dir: str) -> list[dict]:
    if not Path(git_dir).exists():
        return []
    out = subprocess.check_output(
        ["git", "--git-dir", git_dir, "for-each-ref", "--sort=-committerdate",
         "--format=%(refname:short)|%(committerdate:short)|%(subject)", "refs/heads/"],
        text=True,
    )
    branches = []
    for line in out.splitlines():
        name, date, subject = line.split("|", 2)
        files = subprocess.check_output(
            ["git", "--git-dir", git_dir, "ls-tree", "-r", "--name-only", name],
            text=True,
        ).splitlines()
        src_count = sum(
            1 for f in files
            if not f.startswith(".idea/") and not f.startswith("out/") and not f.endswith(".class")
        )
        branches.append({
            "name": name,
            "date": date,
            "subject": subject,
            "sourceFiles": src_count,
        })
    return branches


def build(source_dir: Path, git_dir: str, out_dir: Path):
    out_dir.mkdir(parents=True, exist_ok=True)
    (out_dir / "dsa").mkdir(parents=True, exist_ok=True)
    (out_dir / "topics").mkdir(parents=True, exist_ok=True)

    hints_by_path, hints_by_lc = parse_week_hints(source_dir)
    plan24 = parse_master_plan_24w(source_dir)
    plan12 = parse_master_plan_12w(source_dir)
    topic_plans = parse_topic_plans(source_dir)

    # Also harvest difficulty from PatternWiseProblems.md by filename
    file_diff_map = {}
    pwp = source_dir / "DSA" / "PatternWiseProblems.md"
    if pwp.exists():
        for line in read_text(pwp).splitlines():
            m = re.search(r"`([A-Za-z0-9_]+\.(?:kt|java))`.*?(🟢|🟡|🔴)", line)
            if m:
                file_diff_map[m.group(1)] = {"🟢": "Easy", "🟡": "Medium", "🔴": "Hard"}[m.group(2)]

    # 1. Process DSA Problems & Theory
    dsa_root = source_dir / "DSA"
    dsa_groups = {}  # category -> list of items
    search_index = []
    dsa_lookup_by_path = {}
    dsa_lookup_by_lc = {}

    # Walk DSA/ excluding PatternWise_Prep
    # Group by (category, stem)
    paired = {}
    theory_docs = []
    standalone_md = {"README.md", "PatternWiseProblems.md", "Revision_Notes.md", "study.md",
                     "Week1-2_Practice_Tracker.md", "Week3-4_Practice_Tracker.md", "Week5-6_Practice_Tracker.md"}

    for f in sorted(dsa_root.rglob("*")):
        if not f.is_file():
            continue
        rel = f.relative_to(dsa_root).as_posix()
        if rel.startswith("PatternWise_Prep/"):
            continue
        if rel.startswith("theory/") or rel in standalone_md or rel.endswith("Cheatsheet.md"):
            if f.suffix == ".md":
                theory_docs.append((rel, f))
            continue
        if f.suffix not in (".kt", ".md", ".java"):
            continue

        base = rel.rsplit(".", 1)[0]
        rec = paired.setdefault(base, {"rel_base": base, "kt": None, "md": None, "kt_path": None})
        if f.suffix in (".kt", ".java"):
            rec["kt"] = read_text(f)
            rec["kt_path"] = "DSA/" + rel
            rec["lang"] = "java" if f.suffix == ".java" else "kotlin"
        elif f.suffix == ".md":
            rec["md"] = read_text(f)

    total_dsa_problems = 0
    for base, rec in sorted(paired.items()):
        parts = base.split("/")
        category = parts[0]
        if category == "array" and len(parts) >= 3:
            pattern = parts[1]
        elif len(parts) >= 3 and parts[1] in PATTERN_LABELS:
            pattern = parts[1]
        else:
            pattern = "core"

        stem = parts[-1]
        md_raw = rec["md"]
        kt_raw = rec["kt"] or ""
        meta = extract_dsa_metadata(md_raw, kt_raw, stem)
        if not md_raw:
            md_raw = synthesize_md_from_kt(kt_raw, meta["title"])

        kt_path = rec["kt_path"] or f"DSA/{base}.kt"
        hint_entry = hints_by_path.get(kt_path) or (hints_by_lc.get(meta["lc"]) if meta["lc"] else None)

        diff = (
            (hint_entry["difficulty"] if hint_entry else None)
            or (plan24["lcDiff"].get(meta["lc"]) if meta["lc"] else None)
            or file_diff_map.get(Path(kt_path).name)
            or "Medium"
        )
        weeks24 = plan24["lcWeeks24"].get(meta["lc"], []) if meta["lc"] else []
        weeks12 = [hint_entry["week12"]] if hint_entry else []

        item_id = f"dsa/{base}"
        problem_obj = {
            "id": item_id,
            "kind": "dsa",
            "title": meta["title"],
            "category": category,
            "categoryLabel": DSA_CATEGORY_META.get(category, (camel_to_title(category), "📁"))[0],
            "pattern": pattern,
            "patternLabel": PATTERN_LABELS.get(pattern, camel_to_title(pattern)),
            "lc": meta["lc"],
            "lcUrl": meta["lcUrl"],
            "difficulty": diff,
            "faang": meta["faang"],
            "time": meta["time"],
            "space": meta["space"],
            "lang": rec.get("lang", "kotlin"),
            "sourcePath": kt_path,
            "md": md_raw,
            "kt": kt_raw,
            "hints": hint_entry["hints"] if hint_entry else [],
            "starter": hint_entry["starter"] if hint_entry else "",
            "hintSummary": hint_entry["summary"] if hint_entry else "",
            "weeks24": weeks24,
            "weeks12": weeks12,
        }
        dsa_groups.setdefault(category, []).append(problem_obj)
        dsa_lookup_by_path[kt_path] = {"id": item_id, "category": category, "title": meta["title"]}
        if meta["lc"]:
            dsa_lookup_by_lc[meta["lc"]] = {"id": item_id, "category": category, "title": meta["title"]}
        total_dsa_problems += 1

        search_index.append({
            "id": item_id,
            "chunk": f"dsa/{category}",
            "kind": "dsa",
            "title": meta["title"],
            "sub": f"{problem_obj['categoryLabel']} · {problem_obj['patternLabel']}",
            "diff": diff,
            "lc": meta["lc"],
            "tags": [category, pattern, problem_obj["patternLabel"], diff] + ([f"LC {meta['lc']}", f"#{meta['lc']}"] if meta["lc"] else []),
        })

    # Add DSA Theory Docs into dsa/theory.json
    theory_items = []
    for rel, f in theory_docs:
        md = read_text(f)
        headings = extract_headings(md)
        title = headings[0]["text"] if headings else camel_to_title(f.stem)
        item_id = f"dsa-theory/{rel[:-3]}"
        theory_items.append({
            "id": item_id,
            "kind": "theory",
            "title": title,
            "category": "theory",
            "categoryLabel": "DSA Theory & Guides",
            "pattern": "theory",
            "patternLabel": "Theory & Reference",
            "sourcePath": f"DSA/{rel}",
            "md": md,
            "headings": headings,
            "lines": len(md.splitlines()),
        })
        search_index.append({
            "id": item_id,
            "chunk": "dsa/theory",
            "kind": "theory",
            "title": title,
            "sub": "DSA Theory & Reference",
            "tags": [h["text"] for h in headings[:8]],
        })
    dsa_groups["theory"] = theory_items

    # Write DSA chunks + collect lightweight manifest index
    dsa_manifest = []
    for cat, items in sorted(dsa_groups.items()):
        chunk_file = out_dir / "dsa" / f"{cat}.json"
        chunk_file.write_text(json.dumps({"category": cat, "items": items}, ensure_ascii=False), encoding="utf-8")
        label, icon = DSA_CATEGORY_META.get(cat, (camel_to_title(cat), "📁"))
        light_items = []
        for it in items:
            light_items.append({
                "id": it["id"],
                "kind": it["kind"],
                "title": it["title"],
                "pattern": it["pattern"],
                "patternLabel": it["patternLabel"],
                "lc": it.get("lc"),
                "difficulty": it.get("difficulty"),
                "faang": it.get("faang"),
                "time": it.get("time"),
                "space": it.get("space"),
                "hasHints": bool(it.get("hints")),
                "hasCode": bool(it.get("kt")),
                "weeks24": it.get("weeks24", []),
                "weeks12": it.get("weeks12", []),
            })
        dsa_manifest.append({
            "category": cat,
            "label": label,
            "icon": icon,
            "count": len(items),
            "items": light_items,
        })

    # 2. Process Mobile & Engineering Topic Tracks
    topics_manifest = []
    total_topic_files = 0
    total_topic_questions = 0
    for folder, label, icon, desc in TOPIC_TRACKS:
        track_dir = source_dir / folder
        if not track_dir.exists():
            continue
        items = []
        light_items = []
        for f in sorted(track_dir.rglob("*.md")):
            rel = f.relative_to(track_dir).as_posix()
            subtrack = rel.split("/")[0] if "/" in rel else "overview"
            md = read_text(f)
            headings = extract_headings(md)
            title = headings[0]["text"] if headings else camel_to_title(f.stem)
            q_count = count_questions(md)
            total_topic_questions += q_count
            item_id = f"topic/{folder}/{rel[:-3]}"
            items.append({
                "id": item_id,
                "kind": "topic",
                "track": folder,
                "trackLabel": label,
                "subtrack": subtrack,
                "subtrackLabel": camel_to_title(subtrack),
                "title": title,
                "sourcePath": f"{folder}/{rel}",
                "lines": len(md.splitlines()),
                "questionCount": q_count,
                "headings": headings,
                "md": md,
            })
            light_items.append({
                "id": item_id,
                "title": title,
                "subtrack": subtrack,
                "subtrackLabel": camel_to_title(subtrack),
                "lines": len(md.splitlines()),
                "questionCount": q_count,
            })
            search_index.append({
                "id": item_id,
                "chunk": f"topics/{folder}",
                "kind": "topic",
                "title": title,
                "sub": f"{label} · {camel_to_title(subtrack)}",
                "tags": [label, subtrack] + [h["text"] for h in headings[:10]],
            })
            total_topic_files += 1

        (out_dir / "topics" / f"{folder}.json").write_text(
            json.dumps({"track": folder, "label": label, "items": items}, ensure_ascii=False),
            encoding="utf-8",
        )
        topics_manifest.append({
            "track": folder,
            "label": label,
            "icon": icon,
            "description": desc,
            "count": len(items),
            "questionCount": sum(x["questionCount"] for x in light_items),
            "items": light_items,
        })

    # 3. Plans, Mock Tests, Revision & Branch Lineage
    mock_log_path = source_dir / "DSA" / "PatternWise_Prep" / "Mock_Test_Log.md"
    mock_runner_path = source_dir / "DSA" / "PatternWise_Prep" / "mocktest" / "MockTestRunner.kt"
    revision_study_path = source_dir / "DSA" / "PatternWise_Prep" / "RevisionStudy.md"

    plans_payload = {
        "dsa24": plan24["weeks"],
        "dsa24OverviewMd": plan24["overviewMd"],
        "dsa12": plan12,
        "topic24": topic_plans["topic24"],
        "topic12": topic_plans["topic12"],
        "interviewSchedule": topic_plans["interviewSchedule"],
        "dailyPrompts": topic_plans["dailyPrompts"],
        "mockLogMd": read_text(mock_log_path) if mock_log_path.exists() else "",
        "mockRunnerKt": read_text(mock_runner_path) if mock_runner_path.exists() else "",
        "revisionStudyMd": read_text(revision_study_path) if revision_study_path.exists() else "",
        "dsaLookupByPath": dsa_lookup_by_path,
        "dsaLookupByLc": dsa_lookup_by_lc,
    }
    (out_dir / "plans.json").write_text(json.dumps(plans_payload, ensure_ascii=False), encoding="utf-8")

    branches = collect_branch_lineage(git_dir)
    manifest = {
        "repo": "https://github.com/sangilimurugan492/DSA-Learning",
        "stats": {
            "dsaProblems": total_dsa_problems,
            "dsaTheory": len(theory_items),
            "topicFiles": total_topic_files,
            "topicQuestions": total_topic_questions,
            "branches": len(branches),
            "weeks24": len(plan24["weeks"]),
            "weeks12": len(plan12["weeks"]),
        },
        "branches": branches,
        "dsaCategories": dsa_manifest,
        "topicTracks": topics_manifest,
        "dsaLookupByLc": dsa_lookup_by_lc,
        "dsaLookupByPath": dsa_lookup_by_path,
    }
    (out_dir / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False), encoding="utf-8")
    (out_dir / "search-index.json").write_text(json.dumps(search_index, ensure_ascii=False), encoding="utf-8")

    print(f"Built data in {out_dir}")
    print(f"  DSA problems: {total_dsa_problems}, Theory docs: {len(theory_items)}")
    print(f"  Topic tracks: {len(topics_manifest)}, Topic files: {total_topic_files}, Parsed Qs: {total_topic_questions}")
    print(f"  24W DSA weeks: {len(plan24['weeks'])}, 12W DSA weeks: {len(plan12['weeks'])}")
    print(f"  Search index entries: {len(search_index)}")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--source", default=DEFAULT_SOURCE)
    parser.add_argument("--git-dir", default=DEFAULT_GIT_DIR)
    parser.add_argument("--out", default=str(DEFAULT_OUT))
    args = parser.parse_args()
    build(Path(args.source), args.git_dir, Path(args.out))


if __name__ == "__main__":
    main()
