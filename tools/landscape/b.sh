cd "$(dirname "$0")/../.."
o=$(node build.mjs --out dev-t.html 2>&1); echo "$o" | tail -2 | cut -c1-200; echo "$o" | grep -q "96 scripts" && ! echo "$o" | grep -qi skipped || exit 1
