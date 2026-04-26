/**
 * Meta tool handlers — generic dispatch + paginated retrieval.
 * Added 2026-04-26 (PR-0). Milestone #21 / Issue #477.
 *
 * Combined with the api_endpoint registry (559 DataForSEO endpoints), the
 * dfseo_call_any tool makes EVERY DFSEO endpoint reachable from MCP — not
 * just the 44 we wrote dedicated handlers for.
 *
 * dfseo_query_pull serves agents that need depth beyond the inline handle —
 * paginates rows from api_call_data via the Supabase REST API.
 */

import { callAndHandle } from './dfseo-client.js';

// In-memory cache: validated endpoint paths. TTL 5 min.
const ENDPOINT_CACHE = new Map();
const CACHE_TTL_MS = 5 * 60 * 1000;

async function isValidEndpoint(env, path) {
  const cached = ENDPOINT_CACHE.get(path);
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) {
    return cached.valid;
  }
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE) {
    // No registry available — accept anything (Worker still gets the handle pattern).
    return true;
  }
  const url = `${env.SUPABASE_URL}/rest/v1/api_endpoint?path=eq.${encodeURIComponent('/' + path.replace(/^\/?v3\//, ''))}&source_id=eq.${env.DFSEO_SOURCE_ID}&select=id&limit=1`;
  const res = await fetch(url, {
    headers: {
      'apikey': env.SUPABASE_SERVICE_ROLE,
      'Authorization': `Bearer ${env.SUPABASE_SERVICE_ROLE}`
    }
  });
  if (!res.ok) {
    ENDPOINT_CACHE.set(path, { valid: false, at: Date.now() });
    return false;
  }
  const rows = await res.json();
  const valid = Array.isArray(rows) && rows.length > 0;
  ENDPOINT_CACHE.set(path, { valid, at: Date.now() });
  return valid;
}

export async function handleMetaTool(name, args, login, password, env) {
  switch (name) {
    case 'dfseo_call_any': {
      const rawPath = (args.endpoint_path || '').trim();
      if (!rawPath) throw new Error('dfseo_call_any: endpoint_path is required');
      // Normalize: ensure 'v3/...' (strip leading slash, ensure /v3 prefix)
      let path = rawPath.replace(/^\/+/, '');
      if (!path.startsWith('v3/')) path = 'v3/' + path.replace(/^v3?\//, '');

      // Validate against registry
      const valid = await isValidEndpoint(env, path);
      if (!valid) {
        throw new Error(`dfseo_call_any: path not found in api_endpoint registry: /${path}. Run: SELECT path FROM api_endpoint WHERE path ILIKE '%${path.split('/').pop()}%' to find similar paths.`);
      }

      // DataForSEO endpoints accept arrays of task bodies. Wrap if not already.
      const params = args.params;
      const body = Array.isArray(params) ? params : [params];

      return await callAndHandle(login, password, env, name, path, body);
    }

    case 'dfseo_query_pull': {
      if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE) {
        throw new Error('dfseo_query_pull requires SUPABASE_URL and SUPABASE_SERVICE_ROLE env');
      }
      const callLogId = args.call_log_id;
      if (!callLogId) throw new Error('dfseo_query_pull: call_log_id is required');
      const limit = Math.min(args.limit ?? 50, 500);
      const offset = args.offset ?? 0;

      let url = `${env.SUPABASE_URL}/rest/v1/api_call_data`
        + `?call_log_id=eq.${encodeURIComponent(callLogId)}`
        + `&select=row_index,data,natural_key,effective_from`
        + `&order=row_index.asc`
        + `&limit=${limit}&offset=${offset}`;

      // Optional JSONB containment filter: data @> {jsonb_filter}
      if (args.jsonb_filter && typeof args.jsonb_filter === 'object') {
        url += `&data=cs.${encodeURIComponent(JSON.stringify(args.jsonb_filter))}`;
      }

      const res = await fetch(url, {
        headers: {
          'apikey': env.SUPABASE_SERVICE_ROLE,
          'Authorization': `Bearer ${env.SUPABASE_SERVICE_ROLE}`,
          'Prefer': 'count=exact',
          'Range-Unit': 'items'
        }
      });
      if (!res.ok) {
        const t = await res.text();
        throw new Error(`dfseo_query_pull: api_call_data fetch ${res.status}: ${t.slice(0, 200)}`);
      }
      const rows = await res.json();
      const contentRange = res.headers.get('content-range') || '';
      const total = parseInt(contentRange.split('/')[1], 10) || rows.length;

      return {
        ok: true,
        call_log_id: callLogId,
        offset,
        limit,
        returned: rows.length,
        total,
        rows
      };
    }

    default:
      return null;
  }
}
