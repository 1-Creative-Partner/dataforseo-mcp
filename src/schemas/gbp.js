/**
 * Tool schemas — Google Business Profile endpoints.
 */

export const GBP_TOOLS = [
  {
    name: 'gbp_info',
    description: 'Google Business Profile information for a business.',
    inputSchema: {
      type: 'object',
      properties: {
        keyword: { type: 'string', description: 'Business name and city' },
        location_code: { type: 'number', default: 1025197 },
        language_code: { type: 'string', default: 'en' }
      },
      required: ['keyword']
    }
  },
  {
    name: 'gbp_reviews',
    description: 'Google Business Profile reviews (async).',
    inputSchema: {
      type: 'object',
      properties: {
        keyword: { type: 'string' },
        location_code: { type: 'number', default: 1025197 },
        language_code: { type: 'string', default: 'en' },
        depth: { type: 'number', default: 10 }
      },
      required: ['keyword']
    }
  },
  {
    name: 'gbp_questions_answers',
    description: 'Google Business Profile Q&A.',
    inputSchema: {
      type: 'object',
      properties: {
        keyword: { type: 'string' },
        location_code: { type: 'number', default: 1025197 },
        language_code: { type: 'string', default: 'en' }
      },
      required: ['keyword']
    }
  }
];
