/**
 * Competitor / Domain tool handlers.
 * Extracted 2026-04-22 from src/index.js.
 *
 * Fixes applied:
 *   - keyword_gap → /domain_intersection/live with target1/target2 strings
 *   - tech_stack → /domain_analytics/technologies/domain_technologies/live
 *   - domains_by_technology → technologies: [...] array
 *   - page_intersection → targets object {"1": url, "2": url, ...}
 */

import { dfseoRequest, safeTruncate } from './dfseo-client.js';

export async function handleCompetitorTool(name, args, login, password) {
  switch (name) {
    case 'domain_rank_overview': {
      const result = await dfseoRequest(login, password,
        'v3/dataforseo_labs/google/domain_rank_overview/live',
        [{
          target: args.target,
          location_code: args.location_code ?? 2840,
          language_code: args.language_code ?? 'en'
        }]
      );
      return safeTruncate(result);
    }

    case 'ranked_keywords': {
      const result = await dfseoRequest(login, password,
        'v3/dataforseo_labs/google/ranked_keywords/live',
        [{
          target: args.target,
          location_code: args.location_code ?? 2840,
          language_code: args.language_code ?? 'en',
          limit: args.limit ?? 100
        }]
      );
      return safeTruncate(result);
    }

    case 'competitors_domain': {
      const result = await dfseoRequest(login, password,
        'v3/dataforseo_labs/google/competitors_domain/live',
        [{
          target: args.target,
          location_code: args.location_code ?? 2840,
          language_code: args.language_code ?? 'en',
          limit: args.limit ?? 10
        }]
      );
      return safeTruncate(result);
    }

    case 'keyword_gap': {
      // FIX: Previously used /page_intersection endpoint with wrong targets shape.
      // DataForSEO Labs keyword-gap is /domain_intersection with plain target1/target2 strings.
      // Verified against live API 2026-04-22.
      const body = {
        target1: args.target1,
        target2: args.target2,
        location_code: args.location_code ?? 2840,
        language_code: args.language_code ?? 'en',
        intersections: args.intersections ?? false,
        limit: args.limit ?? 50
      };
      const result = await dfseoRequest(login, password,
        'v3/dataforseo_labs/google/domain_intersection/live',
        [body]
      );
      return safeTruncate(result);
    }

    case 'domain_pages': {
      const result = await dfseoRequest(login, password,
        'v3/backlinks/domain_pages/live',
        [{
          target: args.target,
          limit: args.limit ?? 50
        }]
      );
      return safeTruncate(result);
    }

    case 'historical_rank_overview': {
      const result = await dfseoRequest(login, password,
        'v3/dataforseo_labs/google/historical_rank_overview/live',
        [{
          target: args.target,
          location_code: args.location_code ?? 2840,
          language_code: args.language_code ?? 'en'
        }]
      );
      return safeTruncate(result);
    }

    case 'bulk_traffic_estimate': {
      const result = await dfseoRequest(login, password,
        'v3/dataforseo_labs/google/bulk_traffic_estimation/live',
        [{
          targets: args.targets,
          location_code: args.location_code ?? 2840,
          language_code: args.language_code ?? 'en'
        }]
      );
      return safeTruncate(result);
    }

    case 'categories_for_domain': {
      const result = await dfseoRequest(login, password,
        'v3/dataforseo_labs/google/categories_for_domain/live',
        [{
          target: args.target,
          location_code: args.location_code ?? 2840,
          language_code: args.language_code ?? 'en'
        }]
      );
      return safeTruncate(result);
    }

    case 'tech_stack': {
      // FIX: Previously called /aggregation_technologies/live which returns 40503
      // (that endpoint is for bulk queries with different schema). The single-
      // domain endpoint is /domain_technologies/live. Verified 2026-04-22.
      const result = await dfseoRequest(login, password,
        'v3/domain_analytics/technologies/domain_technologies/live',
        [{
          target: args.target
        }]
      );
      return safeTruncate(result);
    }

    case 'domains_by_technology': {
      // FIX: Previously sent `technology_name` (singular string). DataForSEO
      // requires `technologies` (array) — at least one of keywords/groups/
      // categories/technologies/technology_paths must be set.
      const result = await dfseoRequest(login, password,
        'v3/domain_analytics/technologies/domains_by_technology/live',
        [{
          technologies: args.technologies,
          limit: args.limit ?? 20
        }]
      );
      return safeTruncate(result);
    }

    case 'whois': {
      const result = await dfseoRequest(login, password,
        'v3/domain_analytics/whois/overview/live',
        [{
          target: args.target
        }]
      );
      return safeTruncate(result);
    }

    case 'page_intersection': {
      // FIX: DataForSEO expects targets as an OBJECT keyed by positional index,
      // NOT an array of objects. E.g. {"1": "url1", "2": "url2"}. Verified 2026-04-22.
      // We accept an array at the MCP layer for ergonomics and build the object.
      if (!Array.isArray(args.targets) || args.targets.length < 2) {
        throw new Error('page_intersection requires `targets` array with at least 2 URLs.');
      }
      const targetsObj = {};
      args.targets.slice(0, 5).forEach((url, i) => {
        targetsObj[String(i + 1)] = url;
      });
      const result = await dfseoRequest(login, password,
        'v3/backlinks/page_intersection/live',
        [{
          targets: targetsObj,
          limit: args.limit ?? 20
        }]
      );
      return safeTruncate(result);
    }

    default:
      return null;
  }
}
