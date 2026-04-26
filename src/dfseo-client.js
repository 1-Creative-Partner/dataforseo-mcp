/**
 * DataForSEO API client + payload helpers.
 * Extracted 2026-04-22 from src/index.js during Class A fix split.
 *
 * 2026-04-26 PR-0: replaced safeTruncate() with makeHandle() Storage-staging
 * pattern. Every MCP tool response now writes the full payload to Supabase
 * Storage (api-raw bucket) and returns a small handle (<5 KB). Agents that
 * need depth call the new dfseo_query_pull tool. See callAndHandle() below.
 *
 * Milestone #21 / Issue #477.
 */

export const DFSEO_BASE = 'https://api.dataforseo.com';

export async function dfseoRequest(login, password, path, body) {
  const auth = btoa(`${login}:${password}`);
  const res = await fetch(`${DFSEO_BASE}/${path}`, {
    method: 'POST',
    headers: {
      'Authorization': `Basic ${auth}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(body)
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`DataForSEO ${path} → ${res.status}: ${errText.slice(0, 200)}`);
  }
  const data = await res.json();
  if (data?.status_code && data.status_code !== 20000) {
    throw new Error(`DataForSEO error ${data.status_code}: ${data.status_message}`);
  }
  const task = data?.tasks?.[0];
  if (!task) throw new Error('DataForSEO: no tasks in response');
  if (task.status_code !== 20000 && task.status_code !== 20100) {
    throw new Error(`DataForSEO task error ${task.status_code}: ${task.status_message}`);
  }
  return task.result || [];
}

export async function dfseoFetch(login, password, path, method = 'GET', body) {
  const auth = btoa(`${login}:${password}`);
  const init = {
    method,
    headers: { 'Authorization': `Basic ${auth}`, 'Content-Type': 'application/json' }
  };
  if (body !== undefined) init.body = JSON.stringify(body);
  return fetch(`${DFSEO_BASE}/${path}`, init);
}

// ---- Handle pattern (PR-0) ----------------------------------------------

const INLINE_THRESHOLD_BYTES = 4096;

/**
 * Combined: call DataForSEO + persist + return small handle.
 * Replaces the prior `dfseoRequest() + safeTruncate()` pattern.
 *
 * - Always writes raw response to Supabase Storage (api-raw bucket).
 * - INSERTs one api_call_log row + N api_call_data rows.
 * - Returns inline_data when serialized JSON < INLINE_THRESHOLD_BYTES,
 *   storage_path + query_hint otherwise.
 */
export async function callAndHandle(login, password, env, toolName, path, body) {
  const startedAt = Date.now();
  let result = null;
  let errorMsg = null;
  let httpStatus = 200;
  try {
    result = await dfseoRequest(login, password, path, body);
  } catch (e) {
    errorMsg = e.message || String(e);
    httpStatus = 500;
  }
  const latencyMs = Date.now() - startedAt;
  return makeHandle({ env, toolName, path, method: 'POST', result, errorMsg, httpStatus, latencyMs });
}

/**
 * Build a small handle for the MCP response, persist raw + parsed rows.
 * Best-effort persistence: if env is missing or persistence fails, we still
 * return a usable handle (with a warning) — never block the MCP response.
 */
export async function makeHandle({ env, toolName, path, method, result, errorMsg, httpStatus, latencyMs }) {
  const safeResult = Array.isArray(result) ? result : (result == null ? [] : [result]);
  const rowCount = safeResult.length;
  const top5 = safeResult.slice(0, 5);
  const serialized = JSON.stringify(safeResult);
  const sizeBytes = serialized.length;

  // Best-effort persistence
  let storagePath = null;
  let callLogId = null;
  let persistError = null;
  if (env && env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE) {
    try {
      const persisted = await persistResult({ env, toolName, path, method, result: safeResult, errorMsg, httpStatus, latencyMs, sizeBytes });
      storagePath = persisted.storagePath;
      callLogId = persisted.callLogId;
    } catch (e) {
      persistError = e.message || String(e);
    }
  }

  if (errorMsg) {
    return {
      ok: false,
      tool: toolName,
      path,
      error: errorMsg,
      latency_ms: latencyMs,
      storage_path: storagePath,
      call_log_id: callLogId,
      persist_error: persistError,
      query_hint: callLogId ? `Use dfseo_query_pull with call_log_id="${callLogId}" to retrieve persisted error context.` : null
    };
  }

  if (sizeBytes < INLINE_THRESHOLD_BYTES) {
    return {
      ok: true,
      tool: toolName,
      path,
      row_count: rowCount,
      latency_ms: latencyMs,
      storage_path: storagePath,
      call_log_id: callLogId,
      persist_error: persistError,
      inline_data: safeResult
    };
  }

  return {
    ok: true,
    tool: toolName,
    path,
    row_count: rowCount,
    size_bytes: sizeBytes,
    latency_ms: latencyMs,
    storage_path: storagePath,
    call_log_id: callLogId,
    persist_error: persistError,
    top_5_summary: top5,
    query_hint: callLogId
      ? `Use dfseo_query_pull with call_log_id="${callLogId}" (or task_id from a task_post handle) and limit/offset/jsonb_filter to page through ${rowCount} rows.`
      : 'Persistence unavailable; raw payload not stored. Re-run with SUPABASE_* env configured.'
  };
}

async function persistResult({ env, toolName, path, method, result, errorMsg, httpStatus, latencyMs, sizeBytes }) {
  const supabaseUrl = env.SUPABASE_URL;
  const serviceRole = env.SUPABASE_SERVICE_ROLE;
  const sourceId = env.DFSEO_SOURCE_ID;
  if (!sourceId) throw new Error('DFSEO_SOURCE_ID env var required');

  const ts = new Date().toISOString().replace(/[:.]/g, '-');
  const storagePath = `dataforseo/${toolName}/${ts}.json.gz`;

  // Gzip the payload
  const fullPayload = JSON.stringify({ tool: toolName, path, http_status: httpStatus, error: errorMsg, result, latency_ms: latencyMs });
  const gzipped = await gzipText(fullPayload);

  // Upload to Supabase Storage
  const uploadRes = await fetch(`${supabaseUrl}/storage/v1/object/api-raw/${storagePath}`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${serviceRole}`,
      'Content-Type': 'application/gzip',
      'x-upsert': 'false'
    },
    body: gzipped
  });
  if (!uploadRes.ok) {
    const t = await uploadRes.text();
    throw new Error(`Storage upload ${uploadRes.status}: ${t.slice(0, 200)}`);
  }

  // INSERT api_call_log row
  const logBody = [{
    source_id: sourceId,
    endpoint_path: '/' + path.replace(/^v3\//, ''),
    http_method: method,
    http_status: httpStatus,
    raw_storage_path: storagePath,
    response_size_bytes: sizeBytes,
    latency_ms: latencyMs,
    contains_potential_pii: true   // DFSEO responses may include user keywords / domains; conservative default
  }];
  const logRes = await fetch(`${supabaseUrl}/rest/v1/api_call_log`, {
    method: 'POST',
    headers: {
      'apikey': serviceRole,
      'Authorization': `Bearer ${serviceRole}`,
      'Content-Type': 'application/json',
      'Prefer': 'return=representation'
    },
    body: JSON.stringify(logBody)
  });
  if (!logRes.ok) {
    const t = await logRes.text();
    throw new Error(`api_call_log insert ${logRes.status}: ${t.slice(0, 200)}`);
  }
  const [logRow] = await logRes.json();
  const callLogId = logRow.id;

  // INSERT api_call_data rows in batches of 200 (safe under 1MB body cap)
  if (Array.isArray(result) && result.length > 0) {
    const BATCH = 200;
    for (let i = 0; i < result.length; i += BATCH) {
      const batch = result.slice(i, i + BATCH).map((row, j) => ({
        call_log_id: callLogId,
        source_id: sourceId,
        row_index: i + j,
        data: row
      }));
      const dataRes = await fetch(`${supabaseUrl}/rest/v1/api_call_data`, {
        method: 'POST',
        headers: {
          'apikey': serviceRole,
          'Authorization': `Bearer ${serviceRole}`,
          'Content-Type': 'application/json',
          'Prefer': 'return=minimal'
        },
        body: JSON.stringify(batch)
      });
      if (!dataRes.ok) {
        const t = await dataRes.text();
        throw new Error(`api_call_data batch insert ${dataRes.status}: ${t.slice(0, 200)}`);
      }
    }
  }

  return { storagePath, callLogId };
}

async function gzipText(text) {
  // Cloudflare Workers expose CompressionStream globally
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'));
  return new Response(stream).arrayBuffer();
}

// Legacy: kept for any caller that hasn't migrated yet. New handlers should
// use callAndHandle. safeTruncate falls through to a small {_truncated} object
// when used without env — never crashes.
export function safeTruncate(obj, maxChars = 8000) {
  const str = JSON.stringify(obj);
  if (str.length <= maxChars) return obj;
  return { _truncated: true, _chars: str.length, _preview: str.slice(0, maxChars) };
}
