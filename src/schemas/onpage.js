/**
 * Tool schemas — On-page / audit endpoints.
 */

export const ONPAGE_TOOLS = [
  {
    name: 'onpage_audit',
    description: 'Run a full on-page SEO audit. Async — may take 30-60s.',
    inputSchema: {
      type: 'object',
      properties: {
        target: { type: 'string', description: 'Target URL or domain' },
        max_crawl_pages: { type: 'number', default: 10 }
      },
      required: ['target']
    }
  },
  {
    name: 'lighthouse_audit',
    description: 'Lighthouse audit: performance, seo, accessibility, best_practices.',
    inputSchema: {
      type: 'object',
      properties: {
        url: { type: 'string', description: 'Full URL' },
        device: { type: 'string', description: 'desktop | mobile', default: 'desktop' }
      },
      required: ['url']
    }
  },
  {
    name: 'page_screenshot',
    description: 'Take a screenshot of a webpage. Returns a CDN URL.',
    inputSchema: {
      type: 'object',
      properties: {
        url: { type: 'string', description: 'Full URL' },
        full_page: { type: 'boolean', default: false }
      },
      required: ['url']
    }
  },
  {
    name: 'content_parsing',
    description: 'Parse structured content from a webpage. Supports JS-rendered (Wix/SPA) pages via enable_javascript (default true).',
    inputSchema: {
      type: 'object',
      properties: {
        url: { type: 'string', description: 'Full URL' },
        enable_javascript: { type: 'boolean', description: 'Render JS before parsing. Default: true.', default: true }
      },
      required: ['url']
    }
  },
  {
    name: 'page_waterfall',
    description: 'Page load waterfall. Internally: onpage task_post → poll → waterfall POST. May take 30-60s.',
    inputSchema: {
      type: 'object',
      properties: {
        url: { type: 'string', description: 'Full URL' }
      },
      required: ['url']
    }
  },
  {
    name: 'content_analysis',
    description: 'Analyze content across the web for a keyword/topic.',
    inputSchema: {
      type: 'object',
      properties: {
        keyword: { type: 'string' },
        limit: { type: 'number', default: 20 }
      },
      required: ['keyword']
    }
  }
];
