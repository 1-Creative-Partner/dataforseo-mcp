/**
 * MCP tool schema aggregator.
 * Schemas are split by domain under ./schemas/ to stay under the 300-line file-size limit.
 */

import { KEYWORD_TOOLS } from './schemas/keyword.js';
import { COMPETITOR_TOOLS } from './schemas/competitor.js';
import { SERP_TOOLS } from './schemas/serp.js';
import { ONPAGE_TOOLS } from './schemas/onpage.js';
import { GBP_TOOLS } from './schemas/gbp.js';
import { AI_TOOLS } from './schemas/ai.js';
import { META_TOOLS } from './schemas/meta.js';

export const TOOLS = [
  ...KEYWORD_TOOLS,
  ...COMPETITOR_TOOLS,
  ...SERP_TOOLS,
  ...ONPAGE_TOOLS,
  ...GBP_TOOLS,
  ...AI_TOOLS,
  ...META_TOOLS
];
