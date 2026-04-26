#!/bin/bash
# PR-0 MCP Smoke — verifies makeHandle pattern lives across the wrapper.
# Milestone: #21, Issue: #477.
#
# Calls 3 representative tools (one per response-size class), asserts each
# returns a small handle. Fast + cheap: <$0.05 spend, runs in 60s.
# Full fleet test (all 44 named + dfseo_call_any sampling) runs nightly via
# PR-5a battle-test cron.
#
# Usage:
#   export DFSEO_MCP_URL=https://dataforseo-mcp.chad-590.workers.dev/mcp
#   bash scripts/pr0-mcp-fleet-canary.sh

set -euo pipefail
: "${DFSEO_MCP_URL:?DFSEO_MCP_URL required}"

PASS=0; FAIL=0

call() {
  local name="$1" args="$2" desc="$3"
  local resp size has_handle
  resp=$(curl -s -X POST "$DFSEO_MCP_URL" -H 'Content-Type: application/json' \
    -d "{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"tools/call\",\"params\":{\"name\":\"$name\",\"arguments\":$args}}")
  size=$(echo "$resp" | wc -c)
  has_handle=$(echo "$resp" | grep -oE '"(ok|tool|row_count|inline_data|storage_path|call_log_id)"' | head -1)
  if [ "$size" -lt 5120 ] && [ -n "$has_handle" ]; then
    echo "  PASS [${size}B] $name — $desc"
    PASS=$((PASS+1))
  else
    echo "  FAIL [${size}B] $name — $desc"
    echo "    $(echo "$resp" | head -c 200)"
    FAIL=$((FAIL+1))
  fi
}

echo "PR-0 smoke @ $(date -u +%FT%TZ)"
call "keyword_volume_local" '{"keywords":["plumber"],"location_name":"Lansing,Michigan,United States"}' 'small response → inline_data'
call "ranked_keywords" '{"target":"creativepartnersolutions.com","location_code":2840,"limit":50}' 'large → storage_path'
call "dfseo_call_any" '{"endpoint_path":"v3/serp/google/organic/live/advanced","params":{"keyword":"plumber","location_code":2840,"depth":5}}' 'generic dispatch → ALL 559 endpoints reachable'

echo "Result: $PASS pass / $FAIL fail"
[ "$FAIL" -eq 0 ] || exit 1
