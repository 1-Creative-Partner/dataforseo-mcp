/**
 * Tool schemas — AI / GEO endpoints.
 */

export const AI_TOOLS = [
  {
    name: 'llm_mentions_search',
    description: 'Search for brand/keyword mentions across LLM responses. Pass `keyword` or `target_domain`; we wrap into DataForSEO\'s target: [{keyword|domain}] shape.',
    inputSchema: {
      type: 'object',
      properties: {
        keyword: { type: 'string', description: 'Keyword to search for' },
        target_domain: { type: 'string', description: 'Optional domain to search mentions for (use instead of keyword)' },
        location_code: { type: 'number', default: 2840 },
        language_code: { type: 'string', default: 'en' },
        limit: { type: 'number', default: 20 }
      }
    }
  },
  {
    name: 'llm_top_pages',
    description: 'Top pages cited by LLMs for a topic. Pass `keyword`; we wrap it.',
    inputSchema: {
      type: 'object',
      properties: {
        keyword: { type: 'string', description: 'Topic or keyword' },
        location_code: { type: 'number', default: 2840 },
        language_code: { type: 'string', default: 'en' },
        limit: { type: 'number', default: 20 }
      },
      required: ['keyword']
    }
  },
  {
    name: 'llm_top_domains',
    description: 'Top domains cited by LLMs for a topic. Pass `keyword`; we wrap it.',
    inputSchema: {
      type: 'object',
      properties: {
        keyword: { type: 'string', description: 'Topic or keyword' },
        location_code: { type: 'number', default: 2840 },
        language_code: { type: 'string', default: 'en' },
        limit: { type: 'number', default: 20 }
      },
      required: ['keyword']
    }
  },
  {
    name: 'ai_keyword_volume',
    description: 'AI-powered keyword search volume.',
    inputSchema: {
      type: 'object',
      properties: {
        keywords: { type: 'array', items: { type: 'string' } },
        location_code: { type: 'number', default: 2840 },
        language_code: { type: 'string', default: 'en' }
      },
      required: ['keywords']
    }
  },
  {
    name: 'chatgpt_response',
    description: 'Get ChatGPT/LLM responses to queries for GEO analysis. Requires `user_prompt` and optional `model_name`.',
    inputSchema: {
      type: 'object',
      properties: {
        user_prompt: { type: 'string', description: 'Prompt to send to ChatGPT/LLM' },
        model_name: { type: 'string', description: 'gpt-4o-mini | gpt-4o | gpt-4-turbo', default: 'gpt-4o-mini' },
        location_code: { type: 'number', default: 2840 },
        language_code: { type: 'string', default: 'en' }
      },
      required: ['user_prompt']
    }
  }
];
