/**
 * Hookdeck → Cloudflare Worker postback handler — PR-2 milestone #21
 *
 * Receives Hookdeck-forwarded DataForSEO postbacks. Steps:
 *   1. Verify Hookdeck signing secret (x-hookdeck-signature)
 *   2. Stream gzipped body to api-raw Storage at dataforseo/postback/{ts}.json.gz
 *   3. INSERT api_postback row (dedup on hookdeck_event_id)
 *   4. Resolve the matching api_call_task by external_task_id (DFSEO task.id)
 *   5. UPDATE api_call_task.status='postback_received' + raw_storage_path
 *   6. Fire Inngest event cp/api/postback.received
 *   7. Return 200 fast (Hookdeck retries on 5xx)
 *
 * Hookdeck signing secret env: HOOKDECK_SIGNING_SECRET (set via wrangler secret).
 * If absent, signature verification is skipped (logs a warning) — useful during
 * Chad's initial setup before he provisions the secret. PR-2 follow-up will make
 * this strict.
 */

const POSTBACK_BUCKET = 'api-raw';

export async function handlePostback(req, env) {
  const startedAt = Date.now();
  let bodyText;
  try {
    bodyText = await req.text();
  } catch (err) {
    return jsonResponse(400, { error: 'failed to read body', detail: err.message });
  }

  const eventId =
    req.headers.get('x-hookdeck-eventid') ||
    req.headers.get('x-hookdeck-id') ||
    `local-${crypto.randomUUID()}`;

  // Step 1 — verify Hookdeck signing secret (best-effort, skip if not set)
  const signatureValid = await verifyHookdeckSignature(req, bodyText, env);

  // Step 2 — stream gzipped body to Storage
  const ts = new Date().toISOString().replace(/[:.]/g, '-');
  const storagePath = `dataforseo/postback/${ts}-${eventId.slice(0, 8)}.json.gz`;
  let storageOk = false;
  try {
    storageOk = await uploadToStorage(env, storagePath, bodyText);
  } catch (err) {
    console.error('[postback] storage upload failed', err.message);
  }

  // Step 3 — parse the body to extract DFSEO task ID + tag
  let parsed = null;
  let dfseoTaskId = null;
  let tag = null;
  try {
    parsed = JSON.parse(bodyText);
    // DFSEO postback shape: { id, status_code, status_message, time, cost, tasks: [{ id, status_code, ... data: { tag } }] }
    dfseoTaskId = parsed?.tasks?.[0]?.id || parsed?.id || null;
    tag = parsed?.tasks?.[0]?.data?.tag || null;
  } catch (err) {
    console.warn('[postback] body not JSON', err.message);
  }

  // Step 4 — resolve api_call_task by external_task_id (best-effort)
  let taskId = null;
  if (dfseoTaskId) {
    taskId = await resolveTaskId(env, dfseoTaskId);
  }

  // Step 5 — INSERT api_postback (idempotent on hookdeck_event_id)
  const sourceId = env.DFSEO_SOURCE_ID;
  await insertPostback(env, {
    hookdeck_event_id: eventId,
    source_id: sourceId,
    external_task_id: dfseoTaskId,
    task_id: taskId,
    raw_storage_path: storagePath,
    signature_verified: signatureValid,
    http_status: 200,
    payload_size_bytes: bodyText.length,
  });

  // Step 6 — UPDATE api_call_task → postback_received
  if (taskId) {
    await updateTaskPostbackReceived(env, taskId, storagePath);
  }

  // Step 7 — fire Inngest event (best-effort)
  let inngestEventId = null;
  if (env.INNGEST_EVENT_KEY) {
    inngestEventId = await fireInngestPostbackReceived(env, {
      call_log_id: null, // will be resolved by parse-and-load via task_id
      task_id: taskId,
      source_slug: 'dataforseo',
      endpoint_path: parsed?.tasks?.[0]?.path || '',
      raw_storage_path: storagePath,
      external_task_id: dfseoTaskId,
      tag,
    });
  }

  return jsonResponse(200, {
    ok: true,
    hookdeck_event_id: eventId,
    storage_path: storagePath,
    storage_ok: storageOk,
    signature_valid: signatureValid,
    task_id: taskId,
    inngest_event_id: inngestEventId,
    latency_ms: Date.now() - startedAt,
  });
}

async function verifyHookdeckSignature(req, body, env) {
  const secret = env.HOOKDECK_SIGNING_SECRET;
  if (!secret) {
    console.warn('[postback] HOOKDECK_SIGNING_SECRET not set — signature verification skipped');
    return false;
  }
  const sigHeader = req.headers.get('x-hookdeck-signature');
  if (!sigHeader) return false;
  try {
    const enc = new TextEncoder();
    const key = await crypto.subtle.importKey(
      'raw',
      enc.encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign'],
    );
    const sigBytes = await crypto.subtle.sign('HMAC', key, enc.encode(body));
    const computed = btoa(String.fromCharCode(...new Uint8Array(sigBytes)));
    return computed === sigHeader || sigHeader.includes(computed);
  } catch (err) {
    console.error('[postback] signature verify failed', err.message);
    return false;
  }
}

async function uploadToStorage(env, path, bodyText) {
  const stream = await gzipString(bodyText);
  const url = `${env.SUPABASE_URL}/storage/v1/object/${POSTBACK_BUCKET}/${path}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE}`,
      'Content-Type': 'application/json',
      'Content-Encoding': 'gzip',
      'x-upsert': 'false',
    },
    body: stream,
  });
  if (!res.ok) {
    const t = await res.text().catch(() => 'no body');
    throw new Error(`storage upload ${res.status}: ${t.slice(0, 200)}`);
  }
  return true;
}

async function gzipString(str) {
  const enc = new TextEncoder().encode(str);
  const cs = new CompressionStream('gzip');
  const writer = cs.writable.getWriter();
  writer.write(enc);
  writer.close();
  return new Response(cs.readable).arrayBuffer();
}

async function resolveTaskId(env, dfseoTaskId) {
  const url = `${env.SUPABASE_URL}/rest/v1/api_call_task?external_task_id=eq.${encodeURIComponent(dfseoTaskId)}&select=id&limit=1`;
  const res = await fetch(url, {
    headers: {
      apikey: env.SUPABASE_SERVICE_ROLE,
      Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE}`,
      Accept: 'application/json',
    },
  });
  if (!res.ok) return null;
  const rows = await res.json().catch(() => []);
  return rows?.[0]?.id || null;
}

async function insertPostback(env, row) {
  const url = `${env.SUPABASE_URL}/rest/v1/api_postback`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      apikey: env.SUPABASE_SERVICE_ROLE,
      Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE}`,
      'Content-Type': 'application/json',
      Prefer: 'return=minimal,resolution=ignore-duplicates',
    },
    body: JSON.stringify(row),
  });
  if (!res.ok && res.status !== 409) {
    const t = await res.text().catch(() => 'no body');
    console.warn(`[postback] api_postback insert ${res.status}: ${t.slice(0, 200)}`);
  }
}

async function updateTaskPostbackReceived(env, taskId, storagePath) {
  const url = `${env.SUPABASE_URL}/rest/v1/api_call_task?id=eq.${encodeURIComponent(taskId)}`;
  const res = await fetch(url, {
    method: 'PATCH',
    headers: {
      apikey: env.SUPABASE_SERVICE_ROLE,
      Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE}`,
      'Content-Type': 'application/json',
      Prefer: 'return=minimal',
    },
    body: JSON.stringify({
      status: 'postback_received',
      raw_storage_path: storagePath,
      postback_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }),
  });
  if (!res.ok) {
    const t = await res.text().catch(() => 'no body');
    console.warn(`[postback] api_call_task update ${res.status}: ${t.slice(0, 200)}`);
  }
}

async function fireInngestPostbackReceived(env, data) {
  const url = `https://inn.gs/e/${env.INNGEST_EVENT_KEY}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'cp/api/postback.received', data }),
  });
  if (!res.ok) {
    const t = await res.text().catch(() => 'no body');
    console.warn(`[postback] inngest ${res.status}: ${t.slice(0, 200)}`);
    return null;
  }
  const json = await res.json().catch(() => ({}));
  return json?.ids?.[0] || null;
}

function jsonResponse(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
    },
  });
}
