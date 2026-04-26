/**
 * SERP tool handlers.
 * Extracted 2026-04-22 from src/index.js.
 */

import { callAndHandle, makeHandle, DFSEO_BASE } from './dfseo-client.js';

export async function handleSerpTool(name, args, login, password, env) {
  switch (name) {
    case 'serp_organic': {
      return await callAndHandle(login, password, env, name,
        'v3/serp/google/organic/live/advanced',
        [{
          keyword: args.keyword,
          location_code: args.location_code ?? 1025197,
          language_code: args.language_code ?? 'en',
          device: args.device ?? 'desktop',
          depth: args.depth ?? 10
        }]
      );
    }

    case 'serp_maps': {
      return await callAndHandle(login, password, env, name,
        'v3/serp/google/maps/live/advanced',
        [{
          keyword: args.keyword,
          location_code: args.location_code ?? 1025197,
          language_code: args.language_code ?? 'en'
        }]
      );
    }

    case 'serp_news': {
      return await callAndHandle(login, password, env, name,
        'v3/serp/google/news/live/advanced',
        [{
          keyword: args.keyword,
          location_code: args.location_code ?? 2840,
          language_code: args.language_code ?? 'en',
          depth: args.depth ?? 10
        }]
      );
    }

    case 'serp_shopping': {
      // FIX 2026-04-22 (bonus): DataForSEO removed /serp/google/shopping/live/advanced.
      // The current surface is /merchant/google/products/* and is async-only
      // (task_post → task_get pattern). Verified: direct POSTs to live-paths
      // return 40402 Invalid Path; /merchant/google/products/task_post works.
      const auth = btoa(`${login}:${password}`);
      const postRes = await fetch(`${DFSEO_BASE}/v3/merchant/google/products/task_post`, {
        method: 'POST',
        headers: { 'Authorization': `Basic ${auth}`, 'Content-Type': 'application/json' },
        body: JSON.stringify([{
          keyword: args.keyword,
          location_code: args.location_code ?? 2840,
          language_code: args.language_code ?? 'en'
        }])
      });
      if (!postRes.ok) throw new Error(`serp_shopping task_post failed: ${postRes.status}`);
      const postData = await postRes.json();
      const taskId = postData?.tasks?.[0]?.id;
      if (!taskId) throw new Error('serp_shopping: no task ID returned');

      // Poll up to 60s
      for (let i = 0; i < 12; i++) {
        await new Promise(r => setTimeout(r, 5000));
        const getRes = await fetch(`${DFSEO_BASE}/v3/merchant/google/products/task_get/advanced/${taskId}`, {
          headers: { 'Authorization': `Basic ${auth}` }
        });
        if (getRes.ok) {
          const getData = await getRes.json();
          const task = getData?.tasks?.[0];
          if (task?.status_code === 20000 && task?.result) {
            return await makeHandle({
              env, toolName: name, path: 'v3/merchant/google/products/task_get/advanced/' + taskId,
              method: 'GET', result: task.result, errorMsg: null,
              httpStatus: 200, latencyMs: 0
            });
          }
        }
      }
      return { task_id: taskId, status: 'processing', message: 'Shopping results still loading. Retry with the task ID.' };
    }

    case 'historical_serp': {
      // Endpoint accepts location_code (confirmed 2026-04-22 against live API).
      // Earlier audit report claimed it rejects location_code — report was wrong.
      const body = {
        keyword: args.keyword,
        location_code: args.location_code ?? 2840,
        language_code: args.language_code ?? 'en'
      };
      if (args.date_from) body.date_from = args.date_from;
      if (args.date_to) body.date_to = args.date_to;
      return await callAndHandle(login, password, env, name,
        'v3/dataforseo_labs/google/historical_serps/live',
        [body]
      );
    }

    default:
      return null;
  }
}
