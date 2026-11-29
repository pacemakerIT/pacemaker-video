import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { registerMainVisualTools } from './tools/main-visual.ts';
import { registerSessionTools } from './tools/session.ts';
import type { ToolDeps } from './tools/shared.ts';

export { formatAppliedChange, formatProposal } from './tools/main-visual.ts';

/**
 * Registers every tool of the server, one group per content type. To add a
 * content type, create `tools/<type>.ts` that exports a `register...Tools`
 * function and add it to this list. Keep the sign-in tools last.
 */
export function registerTools(server: McpServer, deps: ToolDeps) {
  registerMainVisualTools(server, deps);
  registerSessionTools(server, deps);
}
