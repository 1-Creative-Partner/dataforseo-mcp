/**
 * DataForSEO MCP Server — Cloudflare Worker
 *
 * Endpoints:
 *   GET  /health   — health check
 *   POST /mcp      — MCP JSON-RPC (Claude tool calls)
 *
 * Version: 1.0.0 | 2026-03-11
 *
 * Secrets (set via wrangler secret put):
 *   DFSEO_LOGIN    = chad@creativepartnersolutions.com
 *   DFSEO_PASSWORD = 0ff5caff578cdbc9
 */

const DFSEO_BASE = 'https://api.dataforseo.com';

const CORS = {
  'Access-Control-Allow-Origin':  '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Content-Type': 'application/json'
};

// ── DATAFORSEO REQUEST HELPER ─────────────────────────────────────────────────

async function dfseoRequest(login, password, path, body) {
  const auth = btoa(`${login}:${password}`);
  const res = await fetch(`${DFSEO_BASE}/${path}`, {
    method: 'POST',
    headers: {
      'Authorization': `Basic ${auth}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(body)
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`DataForSEO ${path} → ${res.status}: ${errText.slice(0, 200)}`);
  }
  const data = await res.json();
  if (data?.status_code && data.status_code !== 20000) {
    throw new Error(`DataForSEO error ${data.status_code}: ${data.status_message}`);
  }
  const task = data?.tasks?.[0];
  if (!task) throw new Error('DataForSEO: no tasks in response');
  if (task.status_code !== 20000 && task.status_code !== 20100) {
    throw new Error(`DataForSEO task error ${task.status_code}: ${task.status_message}`);
  }
  return task.result || [];
}

// Truncate large results to avoid MCP client issues
function truncate(obj, maxChars = 8000) {
  const str = JSON.stringify(obj, null, 2);
  if (str.length <= maxChars) return obj;
  return {
    _truncated: true,
    _original_length: str.length,
    data: JSON.parse(str.slice(0, maxChars) + '...').catch ? str.slice(0, maxChars) : JSON.parse(str.slice(0, maxChars - 3) + '{}')
  };
}

function safeTruncate(obj, maxChars = 8000) {
  const str = JSON.stringify(obj);
  if (str.length <= maxChars) return obj;
  return { _truncated: true, _chars: str.length, _preview: str.slice(0, maxChars) };
}

// ── TOOLS DEFINITION ─────────────────────────────────────────────────────────

const TOOLS = [
  // ── KEYWORD RESEARCH ──────────────────────────────────────────────────────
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
    description: 'Classify search intent for keywords. Returns intent type (informational, navigational, commercial, transactional) with confidence scores.',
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
    description: 'Get keywords that a domain ranks for using DataForSEO Labs data. Returns organic keywords with position, volume, traffic share.',
    inputSchema: {
      type: 'object',
      properties: {
        target: { type: 'string', description: 'Target domain (e.g., example.com)' },
        location_code: { type: 'number', description: 'Location code (default: 2840 = US)', default: 2840 },
        language_code: { type: 'string', description: 'Language code (default: en)', default: 'en' },
        limit: { type: 'number', description: 'Max results (default: 100)', default: 100 }
      },
      required: ['target']
    }
  },
  {
    name: 'keywords_for_site_ads',
    description: 'Get Google Ads keyword suggestions for a website. Returns keywords relevant to the site with volume and CPC data.',
    inputSchema: {
      type: 'object',
      properties: {
        target: { type: 'string', description: 'Target domain (e.g., example.com)' },
        location_code: { type: 'number', description: 'Location code (default: 2840 = US)', default: 2840 },
        language_code: { type: 'string', description: 'Language code (default: en)', default: 'en' }
      },
      required: ['target']
    }
  },
  {
    name: 'top_searches_by_location',
    description: 'Get top Google searches for a specific location. Returns trending/top keywords by location.',
    inputSchema: {
      type: 'object',
      properties: {
        location_code: { type: 'number', description: 'Location code (e.g., 1025197 = Lansing MI, 2840 = US)' },
        language_code: { type: 'string', description: 'Language code (default: en)', default: 'en' },
        limit: { type: 'number', description: 'Max results (default: 50)', default: 50 }
      },
      required: ['location_code']
    }
  },
  {
    name: 'clickstream_volume',
    description: 'Get clickstream-based search volume data. More accurate than Google Ads data as it\'s based on real user behavior.',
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
    description: 'Get Google Trends data for keywords. Returns interest over time, regional interest, related topics and queries.',
    inputSchema: {
      type: 'object',
      properties: {
        keywords: { type: 'array', items: { type: 'string' }, description: 'Keywords to get trends for (max 5)' },
        location_code: { type: 'number', description: 'Location code (default: 2840 = US)', default: 2840 },
        language_code: { type: 'string', description: 'Language code (default: en)', default: 'en' },
        date_from: { type: 'string', description: 'Start date YYYY-MM-DD (default: 12 months ago)' },
        date_to: { type: 'string', description: 'End date YYYY-MM-DD (default: today)' }
      },
      required: ['keywords']
    }
  },
  {
    name: 'ads_traffic_estimate',
    description: 'Get Google Ads traffic estimates for keywords. Returns estimated clicks, impressions, CPC for bid amounts.',
    inputSchema: {
      type: 'object',
      properties: {
        keywords: { type: 'array', items: { type: 'string' }, description: 'Keywords to estimate traffic for' },
        location_code: { type: 'number', description: 'Location code (default: 2840 = US)', default: 2840 },
        language_code: { type: 'string', description: 'Language code (default: en)', default: 'en' },
        bid: { type: 'number', description: 'Max CPC bid in USD (default: 1.0)', default: 1.0 },
        match_type: { type: 'string', description: 'Match type: exact, phrase, broad (default: exact)', default: 'exact' }
      },
      required: ['keywords']
    }
  },

  // ── COMPETITOR / DOMAIN ────────────────────────────────────────────────────
  {
    name: 'domain_rank_overview',
    description: 'Get domain authority and ranking overview from DataForSEO Labs. Returns organic traffic estimate, keyword count, domain rank score.',
    inputSchema: {
      type: 'object',
      properties: {
        target: { type: 'string', description: 'Target domain (e.g., example.com)' },
        location_code: { type: 'number', description: 'Location code (default: 2840 = US)', default: 2840 },
        language_code: { type: 'string', description: 'Language code (default: en)', default: 'en' }
      },
      required: ['target']
    }
  },
  {
    name: 'ranked_keywords',
    description: 'Get all keywords a domain currently ranks for in Google organic search. Returns position, URL, volume, traffic share.',
    inputSchema: {
      type: 'object',
      properties: {
        target: { type: 'string', description: 'Target domain (e.g., example.com)' },
        location_code: { type: 'number', description: 'Location code (default: 2840 = US)', default: 2840 },
        language_code: { type: 'string', description: 'Language code (default: en)', default: 'en' },
        limit: { type: 'number', description: 'Max results (default: 100)', default: 100 }
      },
      required: ['target']
    }
  },
  {
    name: 'competitors_domain',
    description: 'Get organic search competitors for a domain. Returns competing domains with overlap score, common keywords, estimated traffic.',
    inputSchema: {
      type: 'object',
      properties: {
        target: { type: 'string', description: 'Target domain (e.g., example.com)' },
        location_code: { type: 'number', description: 'Location code (default: 2840 = US)', default: 2840 },
        language_code: { type: 'string', description: 'Language code (default: en)', default: 'en' },
        limit: { type: 'number', description: 'Max results (default: 10)', default: 10 }
      },
      required: ['target']
    }
  },
  {
    name: 'keyword_gap',
    description: 'Find keyword gaps between two domains. Returns keywords that one domain ranks for but the other does not.',
    inputSchema: {
      type: 'object',
      properties: {
        target1: { type: 'string', description: 'First domain (your domain)' },
        target2: { type: 'string', description: 'Second domain (competitor)' },
        location_code: { type: 'number', description: 'Location code (default: 2840 = US)', default: 2840 },
        language_code: { type: 'string', description: 'Language code (default: en)', default: 'en' },
        limit: { type: 'number', description: 'Max results (default: 50)', default: 50 }
      },
      required: ['target1', 'target2']
    }
  },
  {
    name: 'domain_pages',
    description: 'Get top pages for a domain by backlink count. Returns pages with most referring domains and backlinks.',
    inputSchema: {
      type: 'object',
      properties: {
        target: { type: 'string', description: 'Target domain (e.g., example.com)' },
        limit: { type: 'number', description: 'Max results (default: 50)', default: 50 }
      },
      required: ['target']
    }
  },
  {
    name: 'historical_rank_overview',
    description: 'Get historical domain ranking data over time. Returns how a domain\'s keyword count and traffic have changed over months.',
    inputSchema: {
      type: 'object',
      properties: {
        target: { type: 'string', description: 'Target domain (e.g., example.com)' },
        location_code: { type: 'number', description: 'Location code (default: 2840 = US)', default: 2840 },
        language_code: { type: 'string', description: 'Language code (default: en)', default: 'en' }
      },
      required: ['target']
    }
  },
  {
    name: 'bulk_traffic_estimate',
    description: 'Estimate organic traffic for multiple domains in bulk. Returns estimated monthly organic visits per domain.',
    inputSchema: {
      type: 'object',
      properties: {
        targets: { type: 'array', items: { type: 'string' }, description: 'List of domains to estimate traffic for' },
        location_code: { type: 'number', description: 'Location code (default: 2840 = US)', default: 2840 },
        language_code: { type: 'string', description: 'Language code (default: en)', default: 'en' }
      },
      required: ['targets']
    }
  },
  {
    name: 'categories_for_domain',
    description: 'Get IAB content categories for a domain. Returns the topic categories a domain covers based on its content.',
    inputSchema: {
      type: 'object',
      properties: {
        target: { type: 'string', description: 'Target domain (e.g., example.com)' },
        location_code: { type: 'number', description: 'Location code (default: 2840 = US)', default: 2840 },
        language_code: { type: 'string', description: 'Language code (default: en)', default: 'en' }
      },
      required: ['target']
    }
  },
  {
    name: 'tech_stack',
    description: 'Get the technology stack used by a domain. Returns CMS, analytics, CDN, frameworks, and other technologies detected.',
    inputSchema: {
      type: 'object',
      properties: {
        target: { type: 'string', description: 'Target domain (e.g., example.com)' }
      },
      required: ['target']
    }
  },
  {
    name: 'domains_by_technology',
    description: 'Find domains using a specific technology. Returns list of domains that use the specified technology (e.g., WordPress, Shopify).',
    inputSchema: {
      type: 'object',
      properties: {
        technology_name: { type: 'string', description: 'Technology name (e.g., WordPress, Shopify, HubSpot)' },
        limit: { type: 'number', description: 'Max results (default: 20)', default: 20 }
      },
      required: ['technology_name']
    }
  },
  {
    name: 'whois',
    description: 'Get WHOIS data for a domain. Returns registrar, registration date, expiry date, nameservers.',
    inputSchema: {
      type: 'object',
      properties: {
        target: { type: 'string', description: 'Target domain (e.g., example.com)' }
      },
      required: ['target']
    }
  },
  {
    name: 'page_intersection',
    description: 'Find pages that link to multiple domains simultaneously. Returns pages linking to all specified target domains.',
    inputSchema: {
      type: 'object',
      properties: {
        targets: { type: 'array', items: { type: 'string' }, description: 'List of domains to find intersection for (2-5 domains)' },
        limit: { type: 'number', description: 'Max results (default: 20)', default: 20 }
      },
      required: ['targets']
    }
  },

  // ── SERP ───────────────────────────────────────────────────────────────────
  {
    name: 'serp_organic',
    description: 'Get Google organic SERP results for a keyword. Returns top 10-100 organic results with title, URL, description, position.',
    inputSchema: {
      type: 'object',
      properties: {
        keyword: { type: 'string', description: 'Search query' },
        location_code: { type: 'number', description: 'Location code (default: 1025197 = Lansing MI)', default: 1025197 },
        language_code: { type: 'string', description: 'Language code (default: en)', default: 'en' },
        device: { type: 'string', description: 'Device: desktop or mobile (default: desktop)', default: 'desktop' },
        depth: { type: 'number', description: 'Number of results (default: 10)', default: 10 }
      },
      required: ['keyword']
    }
  },
  {
    name: 'serp_maps',
    description: 'Get Google Maps SERP results (local pack). Returns local business listings for a keyword and location.',
    inputSchema: {
      type: 'object',
      properties: {
        keyword: { type: 'string', description: 'Search query (e.g., "plumber near me")' },
        location_code: { type: 'number', description: 'Location code (default: 1025197 = Lansing MI)', default: 1025197 },
        language_code: { type: 'string', description: 'Language code (default: en)', default: 'en' }
      },
      required: ['keyword']
    }
  },
  {
    name: 'serp_news',
    description: 'Get Google News SERP results for a keyword. Returns news articles appearing in Google News for the query.',
    inputSchema: {
      type: 'object',
      properties: {
        keyword: { type: 'string', description: 'Search query' },
        location_code: { type: 'number', description: 'Location code (default: 2840 = US)', default: 2840 },
        language_code: { type: 'string', description: 'Language code (default: en)', default: 'en' },
        depth: { type: 'number', description: 'Number of results (default: 10)', default: 10 }
      },
      required: ['keyword']
    }
  },
  {
    name: 'serp_shopping',
    description: 'Get Google Shopping SERP results for a product keyword. Returns shopping listings with price, seller, rating.',
    inputSchema: {
      type: 'object',
      properties: {
        keyword: { type: 'string', description: 'Product search query' },
        location_code: { type: 'number', description: 'Location code (default: 2840 = US)', default: 2840 },
        language_code: { type: 'string', description: 'Language code (default: en)', default: 'en' }
      },
      required: ['keyword']
    }
  },
  {
    name: 'historical_serp',
    description: 'Get historical SERP data to see how rankings changed over time for a keyword.',
    inputSchema: {
      type: 'object',
      properties: {
        keyword: { type: 'string', description: 'Search query' },
        location_code: { type: 'number', description: 'Location code (default: 2840 = US)', default: 2840 },
        language_code: { type: 'string', description: 'Language code (default: en)', default: 'en' },
        date_from: { type: 'string', description: 'Start date YYYY-MM-DD' },
        date_to: { type: 'string', description: 'End date YYYY-MM-DD' }
      },
      required: ['keyword']
    }
  },

  // ── ON-PAGE / AUDIT ────────────────────────────────────────────────────────
  {
    name: 'onpage_audit',
    description: 'Run a full on-page SEO audit for a website. Returns crawl results with SEO issues, broken links, meta data, page speed issues. This is an async operation that may take 30-60 seconds.',
    inputSchema: {
      type: 'object',
      properties: {
        target: { type: 'string', description: 'Target URL or domain to audit (e.g., https://example.com)' },
        max_crawl_pages: { type: 'number', description: 'Max pages to crawl (default: 10)', default: 10 }
      },
      required: ['target']
    }
  },
  {
    name: 'lighthouse_audit',
    description: 'Run a Google Lighthouse audit for a URL. Returns performance, SEO, accessibility, best practices scores.',
    inputSchema: {
      type: 'object',
      properties: {
        url: { type: 'string', description: 'Full URL to audit (e.g., https://example.com)' },
        device: { type: 'string', description: 'Device: desktop or mobile (default: desktop)', default: 'desktop' }
      },
      required: ['url']
    }
  },
  {
    name: 'page_screenshot',
    description: 'Take a screenshot of a webpage. Returns base64-encoded screenshot image.',
    inputSchema: {
      type: 'object',
      properties: {
        url: { type: 'string', description: 'Full URL to screenshot (e.g., https://example.com)' },
        full_page: { type: 'boolean', description: 'Capture full page or viewport only (default: false)', default: false }
      },
      required: ['url']
    }
  },
  {
    name: 'content_parsing',
    description: 'Parse and extract structured content from a webpage. Returns title, meta, headings, body text, links, images.',
    inputSchema: {
      type: 'object',
      properties: {
        url: { type: 'string', description: 'Full URL to parse (e.g., https://example.com/page)' }
      },
      required: ['url']
    }
  },
  {
    name: 'page_waterfall',
    description: 'Get page load waterfall data for a URL. Returns resource loading timeline, page speed metrics, render-blocking resources.',
    inputSchema: {
      type: 'object',
      properties: {
        url: { type: 'string', description: 'Full URL to analyze (e.g., https://example.com)' }
      },
      required: ['url']
    }
  },
  {
    name: 'content_analysis',
    description: 'Analyze content across the web for a keyword/topic. Returns content trends, top-performing content examples, entity data.',
    inputSchema: {
      type: 'object',
      properties: {
        keyword: { type: 'string', description: 'Topic or keyword to analyze content for' },
        limit: { type: 'number', description: 'Max results (default: 20)', default: 20 }
      },
      required: ['keyword']
    }
  },

  // ── GBP (Google Business Profile) ──────────────────────────────────────────
  {
    name: 'gbp_info',
    description: 'Get Google Business Profile information for a business. Returns address, phone, hours, ratings, categories.',
    inputSchema: {
      type: 'object',
      properties: {
        keyword: { type: 'string', description: 'Business name and city (e.g., "Creative Partner Lansing MI")' },
        location_code: { type: 'number', description: 'Location code (default: 1025197 = Lansing MI)', default: 1025197 },
        language_code: { type: 'string', description: 'Language code (default: en)', default: 'en' }
      },
      required: ['keyword']
    }
  },
  {
    name: 'gbp_reviews',
    description: 'Get Google Business Profile reviews for a business. Returns recent reviews with rating, text, owner replies.',
    inputSchema: {
      type: 'object',
      properties: {
        keyword: { type: 'string', description: 'Business name and city (e.g., "Creative Partner Lansing MI")' },
        location_code: { type: 'number', description: 'Location code (default: 1025197 = Lansing MI)', default: 1025197 },
        language_code: { type: 'string', description: 'Language code (default: en)', default: 'en' },
        depth: { type: 'number', description: 'Number of reviews to fetch (default: 10)', default: 10 }
      },
      required: ['keyword']
    }
  },
  {
    name: 'gbp_questions_answers',
    description: 'Get Google Business Profile Q&A for a business. Returns customer questions and business answers.',
    inputSchema: {
      type: 'object',
      properties: {
        keyword: { type: 'string', description: 'Business name and city (e.g., "Creative Partner Lansing MI")' },
        location_code: { type: 'number', description: 'Location code (default: 1025197 = Lansing MI)', default: 1025197 },
        language_code: { type: 'string', description: 'Language code (default: en)', default: 'en' }
      },
      required: ['keyword']
    }
  },

  // ── AI / GEO ───────────────────────────────────────────────────────────────
  {
    name: 'llm_mentions_search',
    description: 'Search for brand/keyword mentions across LLM responses (ChatGPT, Gemini, Perplexity, etc). Returns where and how often a keyword appears in AI responses.',
    inputSchema: {
      type: 'object',
      properties: {
        keyword: { type: 'string', description: 'Brand or keyword to search for in LLM responses' },
        location_code: { type: 'number', description: 'Location code (default: 2840 = US)', default: 2840 },
        language_code: { type: 'string', description: 'Language code (default: en)', default: 'en' },
        limit: { type: 'number', description: 'Max results (default: 20)', default: 20 }
      },
      required: ['keyword']
    }
  },
  {
    name: 'llm_top_pages',
    description: 'Get top pages cited by LLMs for a keyword/topic. Returns URLs most frequently cited by AI models when answering queries about the topic.',
    inputSchema: {
      type: 'object',
      properties: {
        keyword: { type: 'string', description: 'Topic or keyword to find top cited pages for' },
        location_code: { type: 'number', description: 'Location code (default: 2840 = US)', default: 2840 },
        language_code: { type: 'string', description: 'Language code (default: en)', default: 'en' },
        limit: { type: 'number', description: 'Max results (default: 20)', default: 20 }
      },
      required: ['keyword']
    }
  },
  {
    name: 'llm_top_domains',
    description: 'Get top domains cited by LLMs for a keyword/topic. Returns domains most frequently cited by AI models for queries about the topic.',
    inputSchema: {
      type: 'object',
      properties: {
        keyword: { type: 'string', description: 'Topic or keyword to find top cited domains for' },
        location_code: { type: 'number', description: 'Location code (default: 2840 = US)', default: 2840 },
        language_code: { type: 'string', description: 'Language code (default: en)', default: 'en' },
        limit: { type: 'number', description: 'Max results (default: 20)', default: 20 }
      },
      required: ['keyword']
    }
  },
  {
    name: 'ai_keyword_volume',
    description: 'Get AI-powered keyword search volume data. Returns volume data enriched with AI insights about keyword trends and context.',
    inputSchema: {
      type: 'object',
      properties: {
        keywords: { type: 'array', items: { type: 'string' }, description: 'Keywords to get AI-powered volume for' },
        location_code: { type: 'number', description: 'Location code (default: 2840 = US)', default: 2840 },
        language_code: { type: 'string', description: 'Language code (default: en)', default: 'en' }
      },
      required: ['keywords']
    }
  },
  {
    name: 'chatgpt_response',
    description: 'Get ChatGPT/LLM responses to queries to analyze AI-generated content for GEO optimization. Returns how AI answers questions about a topic.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Question or query to send to ChatGPT/LLM' },
        location_code: { type: 'number', description: 'Location code (default: 2840 = US)', default: 2840 },
        language_code: { type: 'string', description: 'Language code (default: en)', default: 'en' }
      },
      required: ['query']
    }
  }
];

// ── TOOL EXECUTION ────────────────────────────────────────────────────────────

async function executeTool(name, args, env) {
  const login = env.DFSEO_LOGIN;
  const password = env.DFSEO_PASSWORD;

  if (!login || !password) {
    throw new Error('DFSEO_LOGIN and DFSEO_PASSWORD secrets are required');
  }

  switch (name) {

    // ── KEYWORD RESEARCH ────────────────────────────────────────────────────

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
      const result = await dfseoRequest(login, password,
        'v3/dataforseo_labs/google/top_searches/live',
        [{
          location_code: args.location_code,
          language_code: args.language_code ?? 'en',
          limit: args.limit ?? 50
        }]
      );
      return safeTruncate(result);
    }

    case 'clickstream_volume': {
      const result = await dfseoRequest(login, password,
        'v3/keywords_data/clickstream_data/search_volume/live',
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

    // ── COMPETITOR / DOMAIN ──────────────────────────────────────────────────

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
      // Uses page_intersection endpoint with two targets in "competitor" mode
      // DataForSEO Labs keyword gap is done via competitors_domain with intersect
      const result = await dfseoRequest(login, password,
        'v3/dataforseo_labs/google/page_intersection/live',
        [{
          targets: [{ url: args.target1, type: 'url' }, { url: args.target2, type: 'url' }],
          location_code: args.location_code ?? 2840,
          language_code: args.language_code ?? 'en',
          limit: args.limit ?? 50
        }]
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
      const result = await dfseoRequest(login, password,
        'v3/domain_analytics/technologies/aggregation_technologies/live',
        [{
          target: args.target
        }]
      );
      return safeTruncate(result);
    }

    case 'domains_by_technology': {
      const result = await dfseoRequest(login, password,
        'v3/domain_analytics/technologies/domains_by_technology/live',
        [{
          technology_name: args.technology_name,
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
      const targetList = args.targets.map(t => ({ url: t, type: 'url' }));
      const result = await dfseoRequest(login, password,
        'v3/backlinks/page_intersection/live',
        [{
          targets: targetList,
          limit: args.limit ?? 20
        }]
      );
      return safeTruncate(result);
    }

    // ── SERP ─────────────────────────────────────────────────────────────────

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

    // ── ON-PAGE / AUDIT ───────────────────────────────────────────────────────

    case 'onpage_audit': {
      // Post task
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

      // Poll for results (max 60 seconds)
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
            return safeTruncate(taskResult.result);
          }
        }
        attempts++;
      }
      return { task_id: taskId, status: 'processing', message: 'Audit is still processing. Check back with the task ID.' };
    }

    case 'lighthouse_audit': {
      const result = await dfseoRequest(login, password,
        'v3/on_page/lighthouse/live/json',
        [{
          url: args.url,
          categories: ['performance', 'seo', 'accessibility', 'best-practices'],
          device: args.device ?? 'desktop'
        }]
      );
      return safeTruncate(result);
    }

    case 'page_screenshot': {
      const result = await dfseoRequest(login, password,
        'v3/on_page/page_screenshot',
        [{
          url: args.url,
          full_page_screenshot: args.full_page ?? false
        }]
      );
      // Screenshot data can be very large — return metadata only
      if (result && result[0] && result[0].items) {
        const items = result[0].items.map(item => ({
          url: item.url,
          status_code: item.status_code,
          screenshot_url: item.screenshot_url || null,
          screenshot_mime_type: item.screenshot_mime_type || null,
          // Don't include base64 screenshot data — too large
          _note: 'Base64 screenshot data omitted to prevent size overflow. Use screenshot_url if available.'
        }));
        return { items };
      }
      return safeTruncate(result);
    }

    case 'content_parsing': {
      const result = await dfseoRequest(login, password,
        'v3/on_page/content_parsing/live',
        [{
          url: args.url
        }]
      );
      return safeTruncate(result);
    }

    case 'page_waterfall': {
      const result = await dfseoRequest(login, password,
        'v3/on_page/waterfall',
        [{
          url: args.url
        }]
      );
      return safeTruncate(result);
    }

    case 'content_analysis': {
      const result = await dfseoRequest(login, password,
        'v3/content_analysis/search/live',
        [{
          keyword: args.keyword,
          limit: args.limit ?? 20
        }]
      );
      return safeTruncate(result);
    }

    // ── GBP ───────────────────────────────────────────────────────────────────

    case 'gbp_info': {
      const result = await dfseoRequest(login, password,
        'v3/business_data/google/my_business_info/live',
        [{
          keyword: args.keyword,
          location_code: args.location_code ?? 1025197,
          language_code: args.language_code ?? 'en'
        }]
      );
      return safeTruncate(result);
    }

    case 'gbp_reviews': {
      // Async endpoint — post task, poll for results
      const auth = btoa(`${login}:${password}`);
      const postRes = await fetch(`${DFSEO_BASE}/v3/business_data/google/reviews/task_post`, {
        method: 'POST',
        headers: { 'Authorization': `Basic ${auth}`, 'Content-Type': 'application/json' },
        body: JSON.stringify([{
          keyword: args.keyword,
          location_code: args.location_code ?? 1025197,
          language_code: args.language_code ?? 'en',
          depth: args.depth ?? 10
        }])
      });
      if (!postRes.ok) throw new Error(`GBP reviews task_post failed: ${postRes.status}`);
      const postData = await postRes.json();
      const taskId = postData?.tasks?.[0]?.id;
      if (!taskId) throw new Error('GBP reviews: no task ID returned');

      // Poll for results
      let attempts = 0;
      while (attempts < 8) {
        await new Promise(r => setTimeout(r, 5000));
        const getRes = await fetch(`${DFSEO_BASE}/v3/business_data/google/reviews/task_get/${taskId}`, {
          method: 'GET',
          headers: { 'Authorization': `Basic ${auth}` }
        });
        if (getRes.ok) {
          const getData = await getRes.json();
          const taskResult = getData?.tasks?.[0];
          if (taskResult?.status_code === 20000 && taskResult?.result) {
            return safeTruncate(taskResult.result);
          }
        }
        attempts++;
      }
      return { task_id: taskId, status: 'processing', message: 'Reviews are still loading. Check back with the task ID.' };
    }

    case 'gbp_questions_answers': {
      const result = await dfseoRequest(login, password,
        'v3/business_data/google/questions_and_answers/live',
        [{
          keyword: args.keyword,
          location_code: args.location_code ?? 1025197,
          language_code: args.language_code ?? 'en'
        }]
      );
      return safeTruncate(result);
    }

    // ── AI / GEO ─────────────────────────────────────────────────────────────

    case 'llm_mentions_search': {
      const result = await dfseoRequest(login, password,
        'v3/ai_optimization/llm_mentions/search/live',
        [{
          keyword: args.keyword,
          location_code: args.location_code ?? 2840,
          language_code: args.language_code ?? 'en',
          limit: args.limit ?? 20
        }]
      );
      return safeTruncate(result);
    }

    case 'llm_top_pages': {
      const result = await dfseoRequest(login, password,
        'v3/ai_optimization/llm_mentions/top_pages/live',
        [{
          keyword: args.keyword,
          location_code: args.location_code ?? 2840,
          language_code: args.language_code ?? 'en',
          limit: args.limit ?? 20
        }]
      );
      return safeTruncate(result);
    }

    case 'llm_top_domains': {
      const result = await dfseoRequest(login, password,
        'v3/ai_optimization/llm_mentions/top_domains/live',
        [{
          keyword: args.keyword,
          location_code: args.location_code ?? 2840,
          language_code: args.language_code ?? 'en',
          limit: args.limit ?? 20
        }]
      );
      return safeTruncate(result);
    }

    case 'ai_keyword_volume': {
      const result = await dfseoRequest(login, password,
        'v3/ai_optimization/ai_keyword_data/keywords_search_volume/live',
        [{
          keywords: args.keywords,
          location_code: args.location_code ?? 2840,
          language_code: args.language_code ?? 'en'
        }]
      );
      return safeTruncate(result);
    }

    case 'chatgpt_response': {
      const result = await dfseoRequest(login, password,
        'v3/ai_optimization/chat_gpt/llm_responses/live',
        [{
          query: args.query,
          location_code: args.location_code ?? 2840,
          language_code: args.language_code ?? 'en'
        }]
      );
      return safeTruncate(result);
    }

    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}

// ── MCP JSON-RPC HANDLER ─────────────────────────────────────────────────────

async function handleMCP(req, env) {
  let body;
  try {
    body = await req.json();
  } catch {
    return new Response(
      JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }),
      { status: 400, headers: CORS }
    );
  }

  const { jsonrpc, id, method, params } = body;

  if (jsonrpc !== '2.0') {
    return new Response(
      JSON.stringify({ jsonrpc: '2.0', id, error: { code: -32600, message: 'Invalid Request' } }),
      { status: 400, headers: CORS }
    );
  }

  try {
    let result;

    if (method === 'initialize') {
      result = {
        protocolVersion: '2024-11-05',
        capabilities: { tools: {} },
        serverInfo: { name: 'dataforseo-mcp', version: '1.0.0' }
      };
    }
    else if (method === 'tools/list') {
      result = {
        tools: TOOLS.map(t => ({
          name: t.name,
          description: t.description,
          inputSchema: t.inputSchema
        }))
      };
    }
    else if (method === 'tools/call') {
      const toolName = params?.name;
      const toolArgs = params?.arguments ?? {};

      if (!toolName) {
        return new Response(
          JSON.stringify({ jsonrpc: '2.0', id, error: { code: -32602, message: 'Missing tool name' } }),
          { status: 400, headers: CORS }
        );
      }

      const tool = TOOLS.find(t => t.name === toolName);
      if (!tool) {
        return new Response(
          JSON.stringify({ jsonrpc: '2.0', id, error: { code: -32601, message: `Tool not found: ${toolName}` } }),
          { status: 404, headers: CORS }
        );
      }

      const toolResult = await executeTool(toolName, toolArgs, env);
      result = {
        content: [{
          type: 'text',
          text: typeof toolResult === 'string' ? toolResult : JSON.stringify(toolResult, null, 2)
        }]
      };
    }
    else if (method === 'notifications/initialized') {
      // No-op — client sends this after initialize
      return new Response(null, { status: 204, headers: CORS });
    }
    else {
      return new Response(
        JSON.stringify({ jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${method}` } }),
        { status: 404, headers: CORS }
      );
    }

    return new Response(
      JSON.stringify({ jsonrpc: '2.0', id, result }),
      { status: 200, headers: CORS }
    );

  } catch (err) {
    console.error(`MCP error [${method}]:`, err.message);
    return new Response(
      JSON.stringify({
        jsonrpc: '2.0',
        id,
        error: { code: -32000, message: err.message }
      }),
      { status: 500, headers: CORS }
    );
  }
}

// ── MAIN FETCH HANDLER ────────────────────────────────────────────────────────

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const method = req.method;

    // CORS preflight
    if (method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS });
    }

    // Health check
    if (url.pathname === '/health' && method === 'GET') {
      return new Response(
        JSON.stringify({
          status: 'ok',
          service: 'dataforseo-mcp',
          version: '1.0.0',
          tools: TOOLS.length,
          timestamp: new Date().toISOString()
        }),
        { status: 200, headers: CORS }
      );
    }

    // MCP JSON-RPC endpoint
    if (url.pathname === '/mcp' && method === 'POST') {
      return handleMCP(req, env);
    }

    // 404
    return new Response(
      JSON.stringify({ error: 'Not found', paths: ['/health', '/mcp'] }),
      { status: 404, headers: CORS }
    );
  }
};
