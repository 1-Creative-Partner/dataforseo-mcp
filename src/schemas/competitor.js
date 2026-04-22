/**
 * Tool schemas — competitor / domain endpoints.
 */

export const COMPETITOR_TOOLS = [
  {
    name: 'domain_rank_overview',
    description: 'Get domain authority and ranking overview from DataForSEO Labs.',
    inputSchema: {
      type: 'object',
      properties: {
        target: { type: 'string', description: 'Target domain' },
        location_code: { type: 'number', default: 2840 },
        language_code: { type: 'string', default: 'en' }
      },
      required: ['target']
    }
  },
  {
    name: 'ranked_keywords',
    description: 'Get all keywords a domain currently ranks for in Google organic search.',
    inputSchema: {
      type: 'object',
      properties: {
        target: { type: 'string', description: 'Target domain' },
        location_code: { type: 'number', default: 2840 },
        language_code: { type: 'string', default: 'en' },
        limit: { type: 'number', default: 100 }
      },
      required: ['target']
    }
  },
  {
    name: 'competitors_domain',
    description: 'Get organic search competitors for a domain.',
    inputSchema: {
      type: 'object',
      properties: {
        target: { type: 'string', description: 'Target domain' },
        location_code: { type: 'number', default: 2840 },
        language_code: { type: 'string', default: 'en' },
        limit: { type: 'number', default: 10 }
      },
      required: ['target']
    }
  },
  {
    name: 'keyword_gap',
    description: 'Find keyword gaps between two domains via the domain_intersection endpoint.',
    inputSchema: {
      type: 'object',
      properties: {
        target1: { type: 'string', description: 'First domain (yours)' },
        target2: { type: 'string', description: 'Second domain (competitor)' },
        location_code: { type: 'number', default: 2840 },
        language_code: { type: 'string', default: 'en' },
        intersections: { type: 'boolean', description: 'true = only intersections; false = all gap keywords', default: false },
        limit: { type: 'number', default: 50 }
      },
      required: ['target1', 'target2']
    }
  },
  {
    name: 'domain_pages',
    description: 'Get top pages for a domain by backlink count.',
    inputSchema: {
      type: 'object',
      properties: {
        target: { type: 'string', description: 'Target domain' },
        limit: { type: 'number', default: 50 }
      },
      required: ['target']
    }
  },
  {
    name: 'historical_rank_overview',
    description: 'Get historical domain ranking data over time.',
    inputSchema: {
      type: 'object',
      properties: {
        target: { type: 'string', description: 'Target domain' },
        location_code: { type: 'number', default: 2840 },
        language_code: { type: 'string', default: 'en' }
      },
      required: ['target']
    }
  },
  {
    name: 'bulk_traffic_estimate',
    description: 'Estimate organic traffic for multiple domains in bulk.',
    inputSchema: {
      type: 'object',
      properties: {
        targets: { type: 'array', items: { type: 'string' }, description: 'List of domains' },
        location_code: { type: 'number', default: 2840 },
        language_code: { type: 'string', default: 'en' }
      },
      required: ['targets']
    }
  },
  {
    name: 'categories_for_domain',
    description: 'Get IAB content categories for a domain.',
    inputSchema: {
      type: 'object',
      properties: {
        target: { type: 'string', description: 'Target domain' },
        location_code: { type: 'number', default: 2840 },
        language_code: { type: 'string', default: 'en' }
      },
      required: ['target']
    }
  },
  {
    name: 'tech_stack',
    description: 'Get the technology stack used by a domain. Calls /domain_analytics/technologies/domain_technologies/live.',
    inputSchema: {
      type: 'object',
      properties: {
        target: { type: 'string', description: 'Target domain (no protocol)' }
      },
      required: ['target']
    }
  },
  {
    name: 'domains_by_technology',
    description: 'Find domains using a specific technology. Pass technologies as an ARRAY.',
    inputSchema: {
      type: 'object',
      properties: {
        technologies: { type: 'array', items: { type: 'string' }, description: 'Technologies (e.g., ["WordPress"])' },
        limit: { type: 'number', default: 20 }
      },
      required: ['technologies']
    }
  },
  {
    name: 'whois',
    description: 'Get WHOIS data for a domain.',
    inputSchema: {
      type: 'object',
      properties: {
        target: { type: 'string', description: 'Target domain' }
      },
      required: ['target']
    }
  },
  {
    name: 'page_intersection',
    description: 'Find pages linking to multiple domains. We accept an array and build the {"1": url, "2": url} object DataForSEO expects.',
    inputSchema: {
      type: 'object',
      properties: {
        targets: { type: 'array', items: { type: 'string' }, description: '2-5 URLs/domains' },
        limit: { type: 'number', default: 20 }
      },
      required: ['targets']
    }
  }
];
