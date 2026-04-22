/**
 * Tool schemas — SERP endpoints.
 */

export const SERP_TOOLS = [
  {
    name: 'serp_organic',
    description: 'Google organic SERP results for a keyword.',
    inputSchema: {
      type: 'object',
      properties: {
        keyword: { type: 'string', description: 'Search query' },
        location_code: { type: 'number', default: 1025197 },
        language_code: { type: 'string', default: 'en' },
        device: { type: 'string', default: 'desktop' },
        depth: { type: 'number', default: 10 }
      },
      required: ['keyword']
    }
  },
  {
    name: 'serp_maps',
    description: 'Google Maps SERP (local pack).',
    inputSchema: {
      type: 'object',
      properties: {
        keyword: { type: 'string' },
        location_code: { type: 'number', default: 1025197 },
        language_code: { type: 'string', default: 'en' }
      },
      required: ['keyword']
    }
  },
  {
    name: 'serp_news',
    description: 'Google News SERP.',
    inputSchema: {
      type: 'object',
      properties: {
        keyword: { type: 'string' },
        location_code: { type: 'number', default: 2840 },
        language_code: { type: 'string', default: 'en' },
        depth: { type: 'number', default: 10 }
      },
      required: ['keyword']
    }
  },
  {
    name: 'serp_shopping',
    description: 'Google Shopping results (merchant products). Async — DataForSEO moved this to /merchant/google/products/task_post; MCP handles the task_post → poll → task_get flow internally. May take 30-60s.',
    inputSchema: {
      type: 'object',
      properties: {
        keyword: { type: 'string' },
        location_code: { type: 'number', default: 2840 },
        language_code: { type: 'string', default: 'en' }
      },
      required: ['keyword']
    }
  },
  {
    name: 'historical_serp',
    description: 'Historical SERP data for a keyword. Accepts location_code (country).',
    inputSchema: {
      type: 'object',
      properties: {
        keyword: { type: 'string' },
        location_code: { type: 'number', default: 2840 },
        language_code: { type: 'string', default: 'en' },
        date_from: { type: 'string' },
        date_to: { type: 'string' }
      },
      required: ['keyword']
    }
  }
];
