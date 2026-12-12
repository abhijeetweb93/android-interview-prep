# AndroidPrep Studio — DSA & Mobile Interview Prep Website

A full-featured, static-ready interview preparation studio compiled from **all 8 branches** of [`sangilimurugan492/DSA-Learning`](https://github.com/sangilimurugan492/DSA-Learning) (using `24_weeks_plan` as the unified superset alongside branch lineage tracking).

## Features
- **267 Kotlin DSA Problems + 19 DSA Theory Guides**: Pattern-wise browser, progressive `<details>` hints, side-by-side Brute Force → Optimal explanation & syntax-highlighted Kotlin code, personal notes, and status tracking (`🧠 Solo`, `💡 Hint`, `📖 Reviewed`, `🏆 Mastered`).
- **291 Mobile & Engineering Guides (1,192+ Q&As)**: Android, Jetpack Compose, Kotlin, Java, System Design & Mobile Interview Playbook, Flutter & Dart, Kotlin Multiplatform (KMP), Design Patterns, SOLID, Testing & TDD, CI/CD, App Security, Firebase, WebRTC, Git/GitHub, and Behavioral STAR stories.
- **Active Recall ("Skim-Known") Mode**: Collapse answers under question/scenario headings, answer aloud, reveal, and rate `🔵 Known` / `🟡 Fuzzy` / `❓ Unknown`.
- **24-Week Master Plan & 12-Week Fast Track**: Parallel DSA + Topic-Wise daily checklists persisted in `localStorage`, plus practice test cases and Kotlin TestRunners.
- **Timed Mock Arena & Spaced Revision Deck**: Built-in countdown timer (25m / 45m / 60m / 120m), Mock Test Log, Flashcard Deck for weak items, and Daily AI Coach Prompts.
- **Instant Global Search (`Cmd+K` / `/`)**: Search across all 577 indexed documents, LeetCode numbers, patterns, and topic headings.

## Run Locally
```bash
./start.sh
# or:
python3 -m http.server 8080
```
Then open `http://localhost:8080`.

## Rebuild Data from Repo
```bash
python3 scripts/build_data.py --source /path/to/DSA-Learning --git-dir /path/to/DSA-Learning/.git
```
