/**
 * Tool schemas — keyword research endpoints.
 */

export const KEYWORD_TOOLS = [
  {
    name: 'keyword_ideas',
    description: 'Get keyword ideas and related keywords from Google Ads. Returns search volume, CPC, competition data for related keywords.',
    inputSchema: {
      type: 'object',
      properties: {
        keywords: { type: 'array', items: { type: 'string' }, description: 'Seed keywords to generate ideas from' },
        location_code: { type: 'number', description: 'Location code (default: 2840 = US)', default: 2840 },
        language_code: { type: 'string', description: 'Language code (default: en)', default: 'en' },
        limit: { type: 'number', description: 'Max results (default: 50)', default: 50 }
      },
      required: ['keywords']
    }
  },
  {
    name: 'keyword_volume_local',
    description: 'Get Google Ads search volume data for specific keywords. Returns monthly search volume, CPC, competition score.',
    inputSchema: {
      type: 'object',
      properties: {
        keywords: { type: 'array', items: { type: 'string' }, description: 'Keywords to get volume for' },
        location_code: { type: 'number', description: 'Location code (default: 2840 = US)', default: 2840 },
        language_code: { type: 'string', description: 'Language code (default: en)', default: 'en' }
      },
      required: ['keywords']
    }
  },
  {
    name: 'keyword_overview',
    description: 'Get comprehensive keyword overview from DataForSEO Labs. Returns search volume trends, keyword difficulty, SERP features, intent.',
    inputSchema: {
      type: 'object',
      properties: {
        keywords: { type: 'array', items: { type: 'string' }, description: 'Keywords to get overview for' },
        location_code: { type: 'number', description: 'Location code (default: 2840 = US)', default: 2840 },
        language_code: { type: 'string', description: 'Language code (default: en)', default: 'en' }
      },
      required: ['keywords']
    }
  },
  {
    name: 'keyword_suggestions',
    description: 'Get keyword suggestions from DataForSEO Labs for a seed keyword. Returns related keywords with volume and difficulty.',
    inputSchema: {
      type: 'object',
      properties: {
        keyword: { type: 'string', description: 'Seed keyword' },
        location_code: { type: 'number', description: 'Location code (default: 2840 = US)', default: 2840 },
        language_code: { type: 'string', description: 'Language code (default: en)', default: 'en' },
        limit: { type: 'number', description: 'Max results (default: 50)', default: 50 }
      },
      required: ['keyword']
    }
  },
  {
    name: 'related_keywords',
    description: 'Get related keywords from DataForSEO Labs. Returns keywords related to the seed with volume, difficulty, intent data.',
    inputSchema: {
      type: 'object',
      properties: {
        keyword: { type: 'string', description: 'Seed keyword' },
        location_code: { type: 'number', description: 'Location code (default: 2840 = US)', default: 2840 },
        language_code: { type: 'string', description: 'Language code (default: en)', default: 'en' },
        limit: { type: 'number', description: 'Max results (default: 50)', default: 50 }
      },
      required: ['keyword']
    }
  },
  {
    name: 'bulk_keyword_difficulty',
    description: 'Get keyword difficulty scores for multiple keywords in bulk. Returns difficulty score 0-100 for each keyword.',
    inputSchema: {
      type: 'object',
      properties: {
        keywords: { type: 'array', items: { type: 'string' }, description: 'Keywords to get difficulty for' },
        location_code: { type: 'number', description: 'Location code (default: 2840 = US)', default: 2840 },
        language_code: { type: 'string', description: 'Language code (default: en)', default: 'en' }
      },
      required: ['keywords']
    }
  },
  {
    name: 'search_intent',
    description: 'Classify search intent for keywords. Returns intent type with confidence scores.',
    inputSchema: {
      type: 'object',
      properties: {
        keywords: { type: 'array', items: { type: 'string' }, description: 'Keywords to classify intent for' },
        location_code: { type: 'number', description: 'Location code (default: 2840 = US)', default: 2840 },
        language_code: { type: 'string', description: 'Language code (default: en)', default: 'en' }
      },
      required: ['keywords']
    }
  },
  {
    name: 'keywords_for_site_labs',
    description: 'Get keywords a domain ranks for using DataForSEO Labs data. Returns organic keywords with position, volume, traffic share.',
    inputSchema: {
      type: 'object',
      properties: {
        target: { type: 'string', description: 'Target domain' },
        location_code: { type: 'number', description: 'Location code (default: 2840 = US)', default: 2840 },
        language_code: { type: 'string', description: 'Language code (default: en)', default: 'en' },
        limit: { type: 'number', description: 'Max results (default: 100)', default: 100 }
      },
      required: ['target']
    }
  },
  {
    name: 'keywords_for_site_ads',
    description: 'Get Google Ads keyword suggestions for a website.',
    inputSchema: {
      type: 'object',
      properties: {
        target: { type: 'string', description: 'Target domain' },
        location_code: { type: 'number', description: 'Location code (default: 2840 = US)', default: 2840 },
        language_code: { type: 'string', description: 'Language code (default: en)', default: 'en' }
      },
      required: ['target']
    }
  },
  {
    name: 'top_searches_by_location',
    description: 'Get top Google searches for a country. IMPORTANT: location_code must be a COUNTRY-level code (2840=US, 2826=UK). City codes are rejected (40501) by DataForSEO for this endpoint.',
    inputSchema: {
      type: 'object',
      properties: {
        location_code: { type: 'number', description: 'COUNTRY code only (2840=US, 2826=UK, 2124=Canada).', default: 2840 },
        language_code: { type: 'string', description: 'Language code (default: en)', default: 'en' },
        limit: { type: 'number', description: 'Max results (default: 50)', default: 50 }
      },
      required: ['location_code']
    }
  },
  {
    name: 'clickstream_volume',
    description: 'Get clickstream-based search volume data. More accurate than Google Ads data.',
    inputSchema: {
      type: 'object',
      properties: {
        keywords: { type: 'array', items: { type: 'string' }, description: 'Keywords to get clickstream volume for' },
        location_code: { type: 'number', description: 'Location code (default: 2840 = US)', default: 2840 },
        language_code: { type: 'string', description: 'Language code (default: en)', default: 'en' }
      },
      required: ['keywords']
    }
  },
  {
    name: 'google_trends',
    description: 'Get Google Trends data for keywords.',
    inputSchema: {
      type: 'object',
      properties: {
        keywords: { type: 'array', items: { type: 'string' }, description: 'Keywords (max 5)' },
        location_code: { type: 'number', description: 'Location code (default: 2840 = US)', default: 2840 },
        language_code: { type: 'string', description: 'Language code (default: en)', default: 'en' },
        date_from: { type: 'string', description: 'YYYY-MM-DD' },
        date_to: { type: 'string', description: 'YYYY-MM-DD' }
      },
      required: ['keywords']
    }
  },
  {
    name: 'ads_traffic_estimate',
    description: 'Get Google Ads traffic estimates for keywords.',
    inputSchema: {
      type: 'object',
      properties: {
        keywords: { type: 'array', items: { type: 'string' }, description: 'Keywords' },
        location_code: { type: 'number', description: 'Location code (default: 2840 = US)', default: 2840 },
        language_code: { type: 'string', description: 'Language code (default: en)', default: 'en' },
        bid: { type: 'number', description: 'Max CPC in USD', default: 1.0 },
        match_type: { type: 'string', description: 'exact | phrase | broad', default: 'exact' }
      },
      required: ['keywords']
    }
  }
];
