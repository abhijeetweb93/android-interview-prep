#!/usr/bin/env bash
set -euo pipefail
PORT="${1:-8080}"
echo "Serving AndroidPrep Studio at http://localhost:${PORT}"
exec python3 -m http.server "${PORT}"
