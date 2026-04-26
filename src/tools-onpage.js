/**
 * On-page / Audit tool handlers.
 * Extracted 2026-04-22 from src/index.js.
 *
 * Fixes applied:
 *   - lighthouse_audit: best-practices → best_practices (underscore)
 *   - content_parsing: enable_javascript default true (fixes Wix/SPA 500s)
 *   - page_screenshot: cleaner error path + parses task-level errors
 *   - page_waterfall: now runs onpage task_post → poll → waterfall POST
 */

import { callAndHandle, makeHandle, DFSEO_BASE, dfseoFetch } from './dfseo-client.js';

export async function handleOnpageTool(name, args, login, password, env) {
  switch (name) {
    case 'onpage_audit': {
      const auth = btoa(`${login}:${password}`);
      const postRes = await fetch(`${DFSEO_BASE}/v3/on_page/task_post`, {
        method: 'POST',
        headers: { 'Authorization': `Basic ${auth}`, 'Content-Type': 'application/json' },
        body: JSON.stringify([{
          target: args.target,
          max_crawl_pages: args.max_crawl_pages ?? 10
        }])
      });
      if (!postRes.ok) throw new Error(`OnPage task_post failed: ${postRes.status}`);
      const postData = await postRes.json();
      const taskId = postData?.tasks?.[0]?.id;
      if (!taskId) throw new Error('OnPage: no task ID returned');

      let attempts = 0;
      while (attempts < 12) {
        await new Promise(r => setTimeout(r, 5000));
        const summaryRes = await fetch(`${DFSEO_BASE}/v3/on_page/summary/${taskId}`, {
          method: 'GET',
          headers: { 'Authorization': `Basic ${auth}` }
        });
        if (summaryRes.ok) {
          const summaryData = await summaryRes.json();
          const taskResult = summaryData?.tasks?.[0];
          if (taskResult?.status_code === 20000 && taskResult?.result) {
            return await makeHandle({
              env, toolName: name, path: 'v3/on_page/summary/' + taskId,
              method: 'GET', result: taskResult.result, errorMsg: null,
              httpStatus: 200, latencyMs: 0
            });
          }
        }
        attempts++;
      }
      return { task_id: taskId, status: 'processing', message: 'Audit is still processing. Check back with the task ID.' };
    }

    case 'lighthouse_audit': {
      // FIX: DataForSEO renamed 'best-practices' to 'best_practices'.
      // Old value triggers: 40501 Invalid Field: 'categories:best-practices'.
      // Verified against live API 2026-04-22.
      return await callAndHandle(login, password, env, name,
        'v3/on_page/lighthouse/live/json',
        [{
          url: args.url,
          categories: ['performance', 'seo', 'accessibility', 'best_practices'],
          device: args.device ?? 'desktop'
        }]
      );
    }

    case 'page_screenshot': {
      // DataForSEO screenshot endpoint returns inline (CDN URL) in a single
      // POST. It has no /live suffix. Occasional transient 50000 Internal
      // error — return a structured error instead of an opaque exception.
      const auth = btoa(`${login}:${password}`);
      const res = await fetch(`${DFSEO_BASE}/v3/on_page/page_screenshot`, {
        method: 'POST',
        headers: { 'Authorization': `Basic ${auth}`, 'Content-Type': 'application/json' },
        body: JSON.stringify([{
          url: args.url,
          full_page_screenshot: args.full_page ?? false
        }])
      });
      if (!res.ok) throw new Error(`page_screenshot HTTP ${res.status}`);
      const data = await res.json();
      const task = data?.tasks?.[0];
      if (!task) throw new Error('page_screenshot: no task in response');
      if (task.status_code !== 20000) {
        // Task-level failure (e.g. 50000 Internal error for unreachable site)
        return {
          error: true,
          status_code: task.status_code,
          status_message: task.status_message,
          task_id: task.id,
          note: 'DataForSEO could not capture the screenshot. Try again after a few seconds or verify the URL is publicly reachable.'
        };
      }
      const items = task.result?.[0]?.items ?? [];
      const mapped = items.map(item => ({
        url: item.url,
        image: item.image || null // CDN URL returned by DataForSEO
      }));
      return { items: mapped };
    }

    case 'content_parsing': {
      // FIX: On JS-rendered sites (Wix, Squarespace, React SPAs), the default
      // HTML parse returns mostly empty content. enable_javascript=true forces
      // a JS render before parsing. We default it to true.
      const body = {
        url: args.url,
        enable_javascript: args.enable_javascript !== false
      };
      return await callAndHandle(login, password, env, name,
        'v3/on_page/content_parsing/live',
        [body]
      );
    }

    case 'page_waterfall': {
      // FIX: /v3/on_page/waterfall is NOT a live endpoint — it requires an
      // existing onpage crawl task. Implemented two-step flow:
      //   1) task_post with load_resources=true, max_crawl_pages=1
      //   2) poll until parsed, then POST /waterfall with {id, url}
      const auth = btoa(`${login}:${password}`);

      // 1. Post crawl task
      const postRes = await fetch(`${DFSEO_BASE}/v3/on_page/task_post`, {
        method: 'POST',
        headers: { 'Authorization': `Basic ${auth}`, 'Content-Type': 'application/json' },
        body: JSON.stringify([{
          target: args.url,
          max_crawl_pages: 1,
          load_resources: true,
          enable_javascript: false
        }])
      });
      if (!postRes.ok) throw new Error(`page_waterfall task_post failed: ${postRes.status}`);
      const postData = await postRes.json();
      const taskId = postData?.tasks?.[0]?.id;
      if (!taskId) throw new Error('page_waterfall: no task ID returned');

      // 2. Wait for crawl to finish (max 60s)
      let parsed = false;
      for (let i = 0; i < 12; i++) {
        await new Promise(r => setTimeout(r, 5000));
        const sRes = await fetch(`${DFSEO_BASE}/v3/on_page/summary/${taskId}`, {
          headers: { 'Authorization': `Basic ${auth}` }
        });
        if (sRes.ok) {
          const sData = await sRes.json();
          const crawlProgress = sData?.tasks?.[0]?.result?.[0]?.crawl_progress;
          if (crawlProgress === 'finished') { parsed = true; break; }
        }
      }
      if (!parsed) {
        return { task_id: taskId, status: 'crawl_still_running', message: 'Crawl did not finish within 60s. Retry shortly with the task_id.' };
      }

      // 3. Fetch waterfall
      const wfRes = await fetch(`${DFSEO_BASE}/v3/on_page/waterfall`, {
        method: 'POST',
        headers: { 'Authorization': `Basic ${auth}`, 'Content-Type': 'application/json' },
        body: JSON.stringify([{ id: taskId, url: args.url }])
      });
      if (!wfRes.ok) throw new Error(`page_waterfall POST failed: ${wfRes.status}`);
      const wfData = await wfRes.json();
      const result = wfData?.tasks?.[0]?.result ?? [];
      return await makeHandle({
        env, toolName: name, path: 'v3/on_page/waterfall',
        method: 'POST', result, errorMsg: null, httpStatus: 200, latencyMs: 0
      });
    }

    case 'content_analysis': {
      return await callAndHandle(login, password, env, name,
        'v3/content_analysis/search/live',
        [{
          keyword: args.keyword,
          limit: args.limit ?? 20
        }]
      );
    }

    default:
      return null;
  }
}
