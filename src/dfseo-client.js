/**
 * DataForSEO API client + payload helpers.
 * Extracted 2026-04-22 from src/index.js during Class A fix split.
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

export function safeTruncate(obj, maxChars = 8000) {
  const str = JSON.stringify(obj);
  if (str.length <= maxChars) return obj;
  return { _truncated: true, _chars: str.length, _preview: str.slice(0, maxChars) };
}
