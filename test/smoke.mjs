#!/usr/bin/env node
/**
 * Smoke test — exercises every MCP tool against a running DataForSEO MCP worker.
 *
 * Usage:
 *   MCP_URL=https://dataforseo-mcp.chad-590.workers.dev/mcp node test/smoke.mjs
 *   MCP_URL=http://localhost:8787/mcp node test/smoke.mjs
 *   node test/smoke.mjs --only lighthouse_audit,keyword_gap   # subset
 *   node test/smoke.mjs --fixed-only                          # only previously-broken 14
 *
 * Reports per-tool pass/fail. Non-zero exit on any failure.
 */

const MCP_URL = process.env.MCP_URL || 'https://dataforseo-mcp.chad-590.workers.dev/mcp';

const TEST_DOMAIN = 'jumpstart2recovery.com';
const TEST_URL    = 'https://www.jumpstart2recovery.com/';
const TEST_KEYWORDS = ['dbt therapy grand rapids', 'emdr therapy'];
const COMPETITOR_URL = 'https://healthforlifegr.com/';

// Every tool + a working arg set. Tools that take long (>60s async) are tagged.
const TOOLS = [
  // keyword
  { name: 'keyword_ideas', args: { keywords: TEST_KEYWORDS.slice(0, 1), limit: 3 } },
  { name: 'keyword_volume_local', args: { keywords: TEST_KEYWORDS, location_code: 2840 } },
  { name: 'keyword_overview', args: { keywords: TEST_KEYWORDS } },
  { name: 'keyword_suggestions', args: { keyword: 'dbt therapy', limit: 3 } },
  { name: 'related_keywords', args: { keyword: 'dbt therapy', limit: 3 } },
  { name: 'bulk_keyword_difficulty', args: { keywords: TEST_KEYWORDS } },
  { name: 'search_intent', args: { keywords: TEST_KEYWORDS } },
  { name: 'keywords_for_site_labs', args: { target: TEST_DOMAIN, limit: 3 } },
  { name: 'keywords_for_site_ads', args: { target: TEST_DOMAIN } },
  { name: 'top_searches_by_location', args: { location_code: 2840, limit: 3 }, fixed: true, notes: 'validates country-only codes' },
  { name: 'clickstream_volume', args: { keywords: TEST_KEYWORDS } },
  { name: 'google_trends', args: { keywords: ['dbt therapy'] } },
  { name: 'ads_traffic_estimate', args: { keywords: TEST_KEYWORDS, bid: 10 } },

  // competitor
  { name: 'domain_rank_overview', args: { target: TEST_DOMAIN } },
  { name: 'ranked_keywords', args: { target: TEST_DOMAIN, limit: 5 } },
  { name: 'competitors_domain', args: { target: TEST_DOMAIN, limit: 3 } },
  { name: 'keyword_gap', args: { target1: TEST_DOMAIN, target2: 'healthforlifegr.com', limit: 5 }, fixed: true, notes: 'uses /domain_intersection' },
  { name: 'domain_pages', args: { target: TEST_DOMAIN, limit: 5 } },
  { name: 'historical_rank_overview', args: { target: TEST_DOMAIN } },
  { name: 'bulk_traffic_estimate', args: { targets: [TEST_DOMAIN, 'healthforlifegr.com'] } },
  { name: 'categories_for_domain', args: { target: TEST_DOMAIN } },
  { name: 'tech_stack', args: { target: TEST_DOMAIN }, fixed: true, notes: '→ /domain_technologies endpoint' },
  { name: 'domains_by_technology', args: { technologies: ['WordPress'], limit: 3 }, fixed: true, notes: 'technologies as array' },
  { name: 'whois', args: { target: TEST_DOMAIN } },
  { name: 'page_intersection', args: { targets: [TEST_URL, COMPETITOR_URL], limit: 3 }, fixed: true, notes: 'targets array → object' },

  // serp
  { name: 'serp_organic', args: { keyword: 'dbt therapy grand rapids', depth: 5 } },
  { name: 'serp_maps', args: { keyword: 'dbt therapy grand rapids' } },
  { name: 'serp_news', args: { keyword: 'mental health news' } },
  { name: 'serp_shopping', args: { keyword: 'running shoes' } },
  { name: 'historical_serp', args: { keyword: 'dbt therapy', location_code: 2840 }, fixed: true, notes: 'location_code accepted' },

  // onpage
  { name: 'lighthouse_audit', args: { url: TEST_URL, device: 'desktop' }, fixed: true, notes: 'best_practices underscore', slow: true },
  { name: 'page_screenshot', args: { url: 'https://example.com/' }, fixed: true, notes: 'structured error handling' },
  { name: 'content_parsing', args: { url: TEST_URL, enable_javascript: true }, fixed: true, notes: 'enable_javascript for Wix/SPA' },
  { name: 'page_waterfall', args: { url: 'https://example.com/' }, fixed: true, notes: 'onpage task_post → poll → waterfall', slow: true },
  { name: 'content_analysis', args: { keyword: 'dbt therapy', limit: 3 } },
  // onpage_audit is skipped in smoke (always returns processing, ~60s)

  // gbp
  { name: 'gbp_info', args: { keyword: 'JumpStart 2 Recovery Grand Rapids', location_code: 2840 } },
  { name: 'gbp_questions_answers', args: { keyword: 'JumpStart 2 Recovery Grand Rapids', location_code: 2840 } },
  // gbp_reviews skipped (always returns processing, ~40s)

  // ai
  { name: 'llm_mentions_search', args: { keyword: 'dbt therapy', limit: 3 }, fixed: true, notes: 'target: [{keyword}]' },
  { name: 'llm_top_pages', args: { keyword: 'dbt therapy', limit: 3 }, fixed: true, notes: 'target: [{keyword}]' },
  { name: 'llm_top_domains', args: { keyword: 'dbt therapy', limit: 3 }, fixed: true, notes: 'target: [{keyword}]' },
  { name: 'ai_keyword_volume', args: { keywords: TEST_KEYWORDS } },
  { name: 'chatgpt_response', args: { user_prompt: 'best dbt therapy grand rapids', model_name: 'gpt-4o-mini' }, fixed: true, notes: 'user_prompt + model_name' }
];

async function callTool(name, args) {
  const res = await fetch(MCP_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      jsonrpc: '2.0', id: Date.now(), method: 'tools/call',
      params: { name, arguments: args }
    })
  });
  const text = await res.text();
  let data;
  try { data = JSON.parse(text); } catch { return { ok: false, error: `Non-JSON response: ${text.slice(0, 200)}` }; }
  if (data.error) return { ok: false, error: `${data.error.code}: ${data.error.message}` };
  const content = data.result?.content?.[0]?.text;
  if (!content) return { ok: false, error: 'No content in result' };
  // Try to detect DataForSEO task-level error leaked as the response body
  if (typeof content === 'string' && /DataForSEO (error|task error) \d+/.test(content)) {
    return { ok: false, error: content.slice(0, 200) };
  }
  return { ok: true, preview: content.slice(0, 120).replace(/\s+/g, ' ') };
}

function parseFlags() {
  const out = { only: null, fixedOnly: false };
  for (const a of process.argv.slice(2)) {
    if (a === '--fixed-only') out.fixedOnly = true;
    else if (a.startsWith('--only=')) out.only = a.slice('--only='.length).split(',');
    else if (a === '--only') {/* handled below */}
  }
  const i = process.argv.indexOf('--only');
  if (i !== -1 && process.argv[i + 1]) out.only = process.argv[i + 1].split(',');
  return out;
}

(async () => {
  const flags = parseFlags();
  let list = TOOLS;
  if (flags.fixedOnly) list = list.filter(t => t.fixed);
  if (flags.only) list = list.filter(t => flags.only.includes(t.name));

  console.log(`Smoke-testing ${list.length} tool(s) against ${MCP_URL}\n`);
  const results = [];
  for (const t of list) {
    process.stdout.write(`${t.fixed ? '★ ' : '  '}${t.name.padEnd(28)} ... `);
    const start = Date.now();
    try {
      const r = await callTool(t.name, t.args);
      const dur = ((Date.now() - start) / 1000).toFixed(1);
      if (r.ok) {
        console.log(`PASS (${dur}s)`);
        results.push({ name: t.name, ok: true, dur, fixed: !!t.fixed });
      } else {
        console.log(`FAIL (${dur}s) — ${r.error}`);
        results.push({ name: t.name, ok: false, dur, error: r.error, fixed: !!t.fixed });
      }
    } catch (e) {
      const dur = ((Date.now() - start) / 1000).toFixed(1);
      console.log(`ERROR (${dur}s) — ${e.message}`);
      results.push({ name: t.name, ok: false, dur, error: e.message, fixed: !!t.fixed });
    }
  }

  const pass = results.filter(r => r.ok).length;
  const fail = results.filter(r => !r.ok).length;
  const fixedPass = results.filter(r => r.ok && r.fixed).length;
  const fixedFail = results.filter(r => !r.ok && r.fixed).length;
  console.log(`\n─── SUMMARY ───`);
  console.log(`Total: ${pass} pass / ${fail} fail out of ${results.length}`);
  console.log(`Fixed endpoints (★): ${fixedPass} pass / ${fixedFail} fail`);
  if (fail > 0) {
    console.log(`\nFailures:`);
    for (const r of results.filter(x => !x.ok)) console.log(`  - ${r.name}: ${r.error}`);
    process.exit(1);
  }
  process.exit(0);
})();
