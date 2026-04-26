/**
 * DataForSEO MCP Server — Cloudflare Worker (orchestrator).
 *
 * Endpoints:
 *   GET  /health     — health check
 *   POST /mcp        — MCP JSON-RPC
 *   POST /postback   — Hookdeck-forwarded DataForSEO postback (PR-2)
 *
 * Version: 1.3.0 | 2026-04-26 (PR-2: /postback receiver — Hookdeck → Storage → Inngest)
 * Version: 1.2.0 | 2026-04-26 (PR-0: makeHandle + dfseo_call_any + dfseo_query_pull)
 *
 * Secrets (set via `wrangler secret put`):
 *   DFSEO_LOGIN          — chad@creativepartnersolutions.com
 *   DFSEO_PASSWORD       — see Supabase api_credential
 *   SUPABASE_SERVICE_ROLE — Supabase service-role JWT (for makeHandle persistence)
 *
 * Vars (set in wrangler.toml [vars] block — non-secret):
 *   SUPABASE_URL    — https://rfxyfnxswigbprrmvixu.supabase.co
 *   DFSEO_SOURCE_ID — UUID of the dataforseo row in api_source table
 *
 * Code split 2026-04-22 from a single 1427-line file. Domain handlers live in:
 *   tools-keyword.js  tools-competitor.js  tools-serp.js
 *   tools-onpage.js   tools-gbp.js         tools-ai.js   tools-meta.js
 * Schemas are in tools-schemas.js and the HTTP client is in dfseo-client.js.
 */

import { TOOLS } from './tools-schemas.js';
import { handleKeywordTool } from './tools-keyword.js';
import { handleCompetitorTool } from './tools-competitor.js';
import { handleSerpTool } from './tools-serp.js';
import { handleOnpageTool } from './tools-onpage.js';
import { handleGbpTool } from './tools-gbp.js';
import { handleAiTool } from './tools-ai.js';
import { handleMetaTool } from './tools-meta.js';
import { handlePostback } from './postback.js';

const CORS = {
  'Access-Control-Allow-Origin':  '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Content-Type': 'application/json'
};

async function executeTool(name, args, env) {
  const login = env.DFSEO_LOGIN;
  const password = env.DFSEO_PASSWORD;
  if (!login || !password) {
    throw new Error('DFSEO_LOGIN and DFSEO_PASSWORD secrets are required');
  }
  // env passed to every handler so makeHandle() can write to Supabase
  // Storage + api_call_log + api_call_data. PR-0 / Issue #477.
  for (const handler of [handleKeywordTool, handleCompetitorTool, handleSerpTool, handleOnpageTool, handleGbpTool, handleAiTool, handleMetaTool]) {
    const result = await handler(name, args, login, password, env);
    if (result !== null) return result;
  }
  throw new Error(`Unknown tool: ${name}`);
}

async function handleMCP(req, env) {
  let body;
  try { body = await req.json(); }
  catch {
    return new Response(JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }), { status: 400, headers: CORS });
  }
  const { jsonrpc, id, method, params } = body;
  if (jsonrpc !== '2.0') {
    return new Response(JSON.stringify({ jsonrpc: '2.0', id, error: { code: -32600, message: 'Invalid Request' } }), { status: 400, headers: CORS });
  }
  try {
    let result;
    if (method === 'initialize') {
      result = { protocolVersion: '2024-11-05', capabilities: { tools: {} }, serverInfo: { name: 'dataforseo-mcp', version: '1.1.0' } };
    }
    else if (method === 'tools/list') {
      result = { tools: TOOLS.map(t => ({ name: t.name, description: t.description, inputSchema: t.inputSchema })) };
    }
    else if (method === 'tools/call') {
      const toolName = params?.name;
      const toolArgs = params?.arguments ?? {};
      if (!toolName) {
        return new Response(JSON.stringify({ jsonrpc: '2.0', id, error: { code: -32602, message: 'Missing tool name' } }), { status: 400, headers: CORS });
      }
      const tool = TOOLS.find(t => t.name === toolName);
      if (!tool) {
        return new Response(JSON.stringify({ jsonrpc: '2.0', id, error: { code: -32601, message: `Tool not found: ${toolName}` } }), { status: 404, headers: CORS });
      }
      const toolResult = await executeTool(toolName, toolArgs, env);
      result = { content: [{ type: 'text', text: typeof toolResult === 'string' ? toolResult : JSON.stringify(toolResult, null, 2) }] };
    }
    else if (method === 'notifications/initialized') {
      return new Response(null, { status: 204, headers: CORS });
    }
    else {
      return new Response(JSON.stringify({ jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${method}` } }), { status: 404, headers: CORS });
    }
    return new Response(JSON.stringify({ jsonrpc: '2.0', id, result }), { status: 200, headers: CORS });
  } catch (err) {
    console.error(`MCP error [${method}]:`, err.message);
    return new Response(JSON.stringify({ jsonrpc: '2.0', id, error: { code: -32000, message: err.message } }), { status: 500, headers: CORS });
  }
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    if (url.pathname === '/health' && req.method === 'GET') {
      return new Response(JSON.stringify({ status: 'ok', service: 'dataforseo-mcp', version: '1.3.0', tools: TOOLS.length, timestamp: new Date().toISOString() }), { status: 200, headers: CORS });
    }
    if (url.pathname === '/mcp' && req.method === 'POST') return handleMCP(req, env);
    if (url.pathname === '/postback' && req.method === 'POST') return handlePostback(req, env);
    return new Response(JSON.stringify({ error: 'Not found', paths: ['/health', '/mcp', '/postback'] }), { status: 404, headers: CORS });
  }
};
