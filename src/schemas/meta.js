/**
 * Tool schemas — meta tools (PR-0).
 *
 * dfseo_call_any  — generic dispatcher; calls ANY DataForSEO endpoint by path.
 *                   Combined with the api_endpoint registry (559 rows), this
 *                   makes every DataForSEO endpoint accessible from MCP, not
 *                   just the 44 we wrote dedicated handlers for.
 *
 * dfseo_query_pull — paginated retrieval from api_call_data when an agent
 *                    needs depth beyond the inline_data or top_5_summary in a
 *                    handle.
 *
 * Milestone #21 / Issue #477.
 */

export const META_TOOLS = [
  {
    name: 'dfseo_call_any',
    description: 'Generic DataForSEO endpoint dispatcher. Pass any /v3/... path that exists in the api_endpoint registry. Returns the same handle shape as the named tools (inline_data when small, storage_path + query_hint when large). Use this for any of the ~515 endpoints not yet wrapped as a dedicated MCP tool. Discover available paths via: SELECT path, method, description FROM api_endpoint WHERE source_id = (SELECT id FROM api_source WHERE source_slug=\'dataforseo\').',
    inputSchema: {
      type: 'object',
      properties: {
        endpoint_path: {
          type: 'string',
          description: 'Relative DataForSEO path starting with /v3/ — e.g. "/v3/serp/google/organic/live/advanced" or "v3/dataforseo_labs/google/keyword_ideas/live". Leading slash optional. Validated against the api_endpoint registry.'
        },
        params: {
          description: 'Request body. Most DataForSEO endpoints accept an array of objects (one task per object). Pass either an array (will be sent as-is) or a single object (will be wrapped in an array).'
        },
        method: {
          type: 'string',
          enum: ['POST', 'GET'],
          description: 'HTTP method (default: POST — matches the vast majority of DFSEO endpoints).',
          default: 'POST'
        }
      },
      required: ['endpoint_path', 'params']
    }
  },
  {
    name: 'dfseo_query_pull',
    description: 'Paginated retrieval from api_call_data. Use when a tool handle returned a storage_path (response was too large to inline). Pass the call_log_id from the handle plus optional limit/offset/jsonb_filter to page through the rows. Returns up to `limit` rows of parsed data.',
    inputSchema: {
      type: 'object',
      properties: {
        call_log_id: {
          type: 'string',
          description: 'UUID from the handle\'s call_log_id field. Identifies which API call\'s data to retrieve.'
        },
        limit: {
          type: 'number',
          description: 'Max rows to return (default 50, max 500).',
          default: 50
        },
        offset: {
          type: 'number',
          description: 'Number of rows to skip (default 0). Use for pagination.',
          default: 0
        },
        jsonb_filter: {
          type: 'object',
          description: 'Optional JSONB containment filter applied to the data column. Example: {"keyword":"plumber"} returns only rows where data.keyword equals "plumber". Uses Postgres @> operator semantics.'
        }
      },
      required: ['call_log_id']
    }
  }
];
