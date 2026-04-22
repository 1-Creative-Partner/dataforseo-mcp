/**
 * SERP tool handlers.
 * Extracted 2026-04-22 from src/index.js.
 */

import { dfseoRequest, safeTruncate } from './dfseo-client.js';

export async function handleSerpTool(name, args, login, password) {
  switch (name) {
    case 'serp_organic': {
      const result = await dfseoRequest(login, password,
        'v3/serp/google/organic/live/advanced',
        [{
          keyword: args.keyword,
          location_code: args.location_code ?? 1025197,
          language_code: args.language_code ?? 'en',
          device: args.device ?? 'desktop',
          depth: args.depth ?? 10
        }]
      );
      return safeTruncate(result);
    }

    case 'serp_maps': {
      const result = await dfseoRequest(login, password,
        'v3/serp/google/maps/live/advanced',
        [{
          keyword: args.keyword,
          location_code: args.location_code ?? 1025197,
          language_code: args.language_code ?? 'en'
        }]
      );
      return safeTruncate(result);
    }

    case 'serp_news': {
      const result = await dfseoRequest(login, password,
        'v3/serp/google/news/live/advanced',
        [{
          keyword: args.keyword,
          location_code: args.location_code ?? 2840,
          language_code: args.language_code ?? 'en',
          depth: args.depth ?? 10
        }]
      );
      return safeTruncate(result);
    }

    case 'serp_shopping': {
      const result = await dfseoRequest(login, password,
        'v3/serp/google/shopping/live/advanced',
        [{
          keyword: args.keyword,
          location_code: args.location_code ?? 2840,
          language_code: args.language_code ?? 'en'
        }]
      );
      return safeTruncate(result);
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
      const result = await dfseoRequest(login, password,
        'v3/dataforseo_labs/google/historical_serps/live',
        [body]
      );
      return safeTruncate(result);
    }

    default:
      return null;
  }
}
