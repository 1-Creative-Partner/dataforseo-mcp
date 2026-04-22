/**
 * Keyword-research tool handlers.
 * Extracted 2026-04-22 from src/index.js.
 */

import { dfseoRequest, safeTruncate } from './dfseo-client.js';

export async function handleKeywordTool(name, args, login, password) {
  switch (name) {
    case 'keyword_ideas': {
      const result = await dfseoRequest(login, password,
        'v3/dataforseo_labs/google/keyword_ideas/live',
        [{
          keywords: args.keywords,
          location_code: args.location_code ?? 2840,
          language_code: args.language_code ?? 'en',
          limit: args.limit ?? 50
        }]
      );
      return safeTruncate(result);
    }

    case 'keyword_volume_local': {
      const result = await dfseoRequest(login, password,
        'v3/keywords_data/google_ads/search_volume/live',
        [{
          keywords: args.keywords,
          location_code: args.location_code ?? 2840,
          language_code: args.language_code ?? 'en'
        }]
      );
      return safeTruncate(result);
    }

    case 'keyword_overview': {
      const result = await dfseoRequest(login, password,
        'v3/dataforseo_labs/google/keyword_overview/live',
        [{
          keywords: args.keywords,
          location_code: args.location_code ?? 2840,
          language_code: args.language_code ?? 'en'
        }]
      );
      return safeTruncate(result);
    }

    case 'keyword_suggestions': {
      const result = await dfseoRequest(login, password,
        'v3/dataforseo_labs/google/keyword_suggestions/live',
        [{
          keyword: args.keyword,
          location_code: args.location_code ?? 2840,
          language_code: args.language_code ?? 'en',
          limit: args.limit ?? 50
        }]
      );
      return safeTruncate(result);
    }

    case 'related_keywords': {
      const result = await dfseoRequest(login, password,
        'v3/dataforseo_labs/google/related_keywords/live',
        [{
          keyword: args.keyword,
          location_code: args.location_code ?? 2840,
          language_code: args.language_code ?? 'en',
          limit: args.limit ?? 50
        }]
      );
      return safeTruncate(result);
    }

    case 'bulk_keyword_difficulty': {
      const result = await dfseoRequest(login, password,
        'v3/dataforseo_labs/google/bulk_keyword_difficulty/live',
        [{
          keywords: args.keywords,
          location_code: args.location_code ?? 2840,
          language_code: args.language_code ?? 'en'
        }]
      );
      return safeTruncate(result);
    }

    case 'search_intent': {
      const result = await dfseoRequest(login, password,
        'v3/dataforseo_labs/google/search_intent/live',
        [{
          keywords: args.keywords,
          location_code: args.location_code ?? 2840,
          language_code: args.language_code ?? 'en'
        }]
      );
      return safeTruncate(result);
    }

    case 'keywords_for_site_labs': {
      const result = await dfseoRequest(login, password,
        'v3/dataforseo_labs/google/keywords_for_site/live',
        [{
          target: args.target,
          location_code: args.location_code ?? 2840,
          language_code: args.language_code ?? 'en',
          limit: args.limit ?? 100
        }]
      );
      return safeTruncate(result);
    }

    case 'keywords_for_site_ads': {
      const result = await dfseoRequest(login, password,
        'v3/keywords_data/google_ads/keywords_for_site/live',
        [{
          target: args.target,
          location_code: args.location_code ?? 2840,
          language_code: args.language_code ?? 'en'
        }]
      );
      return safeTruncate(result);
    }

    case 'top_searches_by_location': {
      // DataForSEO only accepts COUNTRY-level codes here (2840=US, 2826=UK).
      // City/regional codes (e.g. 1014044 Grand Rapids) return 40501.
      // Validate at request time for a clearer error than the upstream.
      const code = args.location_code;
      if (code !== undefined && code !== null && code < 2000) {
        throw new Error(
          `top_searches_by_location requires a COUNTRY-level location_code (e.g. 2840=US, 2826=UK). Received ${code}, which is likely a city code. DataForSEO rejects city/regional codes for this endpoint.`
        );
      }
      const result = await dfseoRequest(login, password,
        'v3/dataforseo_labs/google/top_searches/live',
        [{
          location_code: code ?? 2840,
          language_code: args.language_code ?? 'en',
          limit: args.limit ?? 50
        }]
      );
      return safeTruncate(result);
    }

    case 'clickstream_volume': {
      // FIX 2026-04-22 (bonus): DataForSEO renamed the path. The old
      // /clickstream_data/search_volume/live returns 40402 Invalid Path.
      // Correct path is /clickstream_data/dataforseo_search_volume/live.
      // Verified against live API.
      const result = await dfseoRequest(login, password,
        'v3/keywords_data/clickstream_data/dataforseo_search_volume/live',
        [{
          keywords: args.keywords,
          location_code: args.location_code ?? 2840,
          language_code: args.language_code ?? 'en'
        }]
      );
      return safeTruncate(result);
    }

    case 'google_trends': {
      const body = {
        keywords: args.keywords,
        location_code: args.location_code ?? 2840,
        language_code: args.language_code ?? 'en'
      };
      if (args.date_from) body.date_from = args.date_from;
      if (args.date_to) body.date_to = args.date_to;
      const result = await dfseoRequest(login, password,
        'v3/keywords_data/google_trends/explore/live',
        [body]
      );
      return safeTruncate(result);
    }

    case 'ads_traffic_estimate': {
      const result = await dfseoRequest(login, password,
        'v3/keywords_data/google_ads/ad_traffic_by_keywords/live',
        [{
          keywords: args.keywords,
          location_code: args.location_code ?? 2840,
          language_code: args.language_code ?? 'en',
          bid: args.bid ?? 1.0,
          match: args.match_type ?? 'exact'
        }]
      );
      return safeTruncate(result);
    }

    default:
      return null; // not handled here
  }
}
