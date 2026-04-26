/**
 * Google Business Profile tool handlers.
 * Extracted 2026-04-22 from src/index.js.
 */

import { callAndHandle, makeHandle, DFSEO_BASE } from './dfseo-client.js';

export async function handleGbpTool(name, args, login, password, env) {
  switch (name) {
    case 'gbp_info': {
      return await callAndHandle(login, password, env, name,
        'v3/business_data/google/my_business_info/live',
        [{
          keyword: args.keyword,
          location_code: args.location_code ?? 1025197,
          language_code: args.language_code ?? 'en'
        }]
      );
    }

    case 'gbp_reviews': {
      const auth = btoa(`${login}:${password}`);
      const postRes = await fetch(`${DFSEO_BASE}/v3/business_data/google/reviews/task_post`, {
        method: 'POST',
        headers: { 'Authorization': `Basic ${auth}`, 'Content-Type': 'application/json' },
        body: JSON.stringify([{
          keyword: args.keyword,
          location_code: args.location_code ?? 1025197,
          language_code: args.language_code ?? 'en',
          depth: args.depth ?? 10
        }])
      });
      if (!postRes.ok) throw new Error(`GBP reviews task_post failed: ${postRes.status}`);
      const postData = await postRes.json();
      const taskId = postData?.tasks?.[0]?.id;
      if (!taskId) throw new Error('GBP reviews: no task ID returned');

      let attempts = 0;
      while (attempts < 8) {
        await new Promise(r => setTimeout(r, 5000));
        const getRes = await fetch(`${DFSEO_BASE}/v3/business_data/google/reviews/task_get/${taskId}`, {
          method: 'GET',
          headers: { 'Authorization': `Basic ${auth}` }
        });
        if (getRes.ok) {
          const getData = await getRes.json();
          const taskResult = getData?.tasks?.[0];
          if (taskResult?.status_code === 20000 && taskResult?.result) {
            return await makeHandle({
              env, toolName: name, path: 'v3/business_data/google/reviews/task_get/' + taskId,
              method: 'GET', result: taskResult.result, errorMsg: null,
              httpStatus: 200, latencyMs: 0
            });
          }
        }
        attempts++;
      }
      return { task_id: taskId, status: 'processing', message: 'Reviews are still loading. Check back with the task ID.' };
    }

    case 'gbp_questions_answers': {
      return await callAndHandle(login, password, env, name,
        'v3/business_data/google/questions_and_answers/live',
        [{
          keyword: args.keyword,
          location_code: args.location_code ?? 1025197,
          language_code: args.language_code ?? 'en'
        }]
      );
    }

    default:
      return null;
  }
}
