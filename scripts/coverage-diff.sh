#!/usr/bin/env bash
# coverage-diff.sh — Compare current coverage against stored baseline.
# Usage: ./scripts/coverage-diff.sh <backend-json> <frontend-json>
#
# Reads current coverage from the JSON files produced by pytest-cov and
# vitest, then compares against .coverage-baseline/ files if they exist.
# Exits 0 always (informational only).

set -euo pipefail

BASELINE_DIR=".coverage-baseline"
BACKEND_JSON="${1:?Usage: coverage-diff.sh <backend.json> <frontend-summary.json>}"
FRONTEND_JSON="${2:?Usage: coverage-diff.sh <backend.json> <frontend-summary.json>}"

# Extract a float from JSON using python (available everywhere we run this).
_json_float() {
  python3 -c "import json,sys; d=json.load(open('$1')); print($2)"
}

_fmt_delta() {
  # $1 = current, $2 = baseline. Prints "+1.2%" or "-0.5%" or "±0.0%".
  python3 -c "
cur, base = $1, $2
delta = cur - base
if delta > 0:
    print(f'  ↑ +{delta:.2f}% from baseline')
elif delta < 0:
    print(f'  ↓ {delta:.2f}% from baseline')
else:
    print(f'  ± 0.00% from baseline')
"
}

echo ""
echo "═══════════════════════════════════════"
echo "  Coverage Summary"
echo "═══════════════════════════════════════"

# --- Backend ---
be_cur=$(_json_float "$BACKEND_JSON" "d['totals']['percent_covered']")
echo ""
printf "  Backend:  %s%%\n" "$(python3 -c "print(f'{$be_cur:.2f}')")"
if [ -f "$BASELINE_DIR/backend.json" ]; then
  be_base=$(_json_float "$BASELINE_DIR/backend.json" "d['totals']['percent_covered']")
  _fmt_delta "$be_cur" "$be_base"
else
  echo "  (no baseline — run 'make coverage-baseline' to set one)"
fi

# --- Frontend ---
fe_cur=$(_json_float "$FRONTEND_JSON" "d['total']['lines']['pct']")
echo ""
printf "  Frontend: %s%% (lines)\n" "$(python3 -c "print(f'{$fe_cur:.2f}')")"
if [ -f "$BASELINE_DIR/frontend.json" ]; then
  fe_base=$(_json_float "$BASELINE_DIR/frontend.json" "d['total']['lines']['pct']")
  _fmt_delta "$fe_cur" "$fe_base"
else
  echo "  (no baseline — run 'make coverage-baseline' to set one)"
fi

echo ""
echo "═══════════════════════════════════════"
echo ""
