/**
 * AI / GEO tool handlers.
 * Extracted 2026-04-22 from src/index.js.
 *
 * Fixes applied:
 *   - llm_mentions_search: keyword (string) → target: [{keyword | domain}]
 *   - llm_top_pages: keyword (string) → target: [{keyword}]
 *   - llm_top_domains: keyword (string) → target: [{keyword}]
 *   - chatgpt_response: query → user_prompt + default model_name
 */

import { callAndHandle } from './dfseo-client.js';

function buildLlmTarget(args) {
  // DataForSEO requires: target: [{keyword: "..."} | {domain: "..."}]
  // Exactly one of keyword or domain per target item.
  if (args.target_domain) {
    return [{ domain: args.target_domain }];
  }
  if (args.keyword) {
    return [{ keyword: args.keyword }];
  }
  throw new Error('LLM mention endpoints require either `keyword` or `target_domain` arg.');
}

export async function handleAiTool(name, args, login, password, env) {
  switch (name) {
    case 'llm_mentions_search': {
      return await callAndHandle(login, password, env, name,
        'v3/ai_optimization/llm_mentions/search/live',
        [{
          target: buildLlmTarget(args),
          location_code: args.location_code ?? 2840,
          language_code: args.language_code ?? 'en',
          limit: args.limit ?? 20
        }]
      );
    }

    case 'llm_top_pages': {
      return await callAndHandle(login, password, env, name,
        'v3/ai_optimization/llm_mentions/top_pages/live',
        [{
          target: buildLlmTarget(args),
          location_code: args.location_code ?? 2840,
          language_code: args.language_code ?? 'en',
          limit: args.limit ?? 20
        }]
      );
    }

    case 'llm_top_domains': {
      return await callAndHandle(login, password, env, name,
        'v3/ai_optimization/llm_mentions/top_domains/live',
        [{
          target: buildLlmTarget(args),
          location_code: args.location_code ?? 2840,
          language_code: args.language_code ?? 'en',
          limit: args.limit ?? 20
        }]
      );
    }

    case 'ai_keyword_volume': {
      return await callAndHandle(login, password, env, name,
        'v3/ai_optimization/ai_keyword_data/keywords_search_volume/live',
        [{
          keywords: args.keywords,
          location_code: args.location_code ?? 2840,
          language_code: args.language_code ?? 'en'
        }]
      );
    }

    case 'chatgpt_response': {
      // FIX: DataForSEO accepts `user_prompt` (not `query`) and requires
      // `model_name` for this endpoint. Verified against live API 2026-04-22.
      return await callAndHandle(login, password, env, name,
        'v3/ai_optimization/chat_gpt/llm_responses/live',
        [{
          user_prompt: args.user_prompt,
          model_name: args.model_name ?? 'gpt-4o-mini',
          location_code: args.location_code ?? 2840,
          language_code: args.language_code ?? 'en'
        }]
      );
    }

    default:
      return null;
  }
}
