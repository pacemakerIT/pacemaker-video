import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import type { PacemakerApi } from '../api.ts';
import { UserFacingError } from '../errors.ts';
import type { AuthSession } from '../session.ts';
import type { Logger } from '../token-store.ts';

/** What every group of tools receives from `registerTools`. */
export type ToolDeps = {
  api: PacemakerApi;
  session: AuthSession;
  log: Logger;
};

export function textResult(value: unknown): CallToolResult {
  return {
    content: [
      {
        type: 'text',
        text: typeof value === 'string' ? value : JSON.stringify(value, null, 2)
      }
    ]
  };
}

export function errorResult(error: unknown, log: Logger): CallToolResult {
  if (error instanceof UserFacingError) {
    return { ...textResult(error.message), isError: true };
  }
  log(
    `Unexpected tool error: ${error instanceof Error ? error.name : 'unknown'}`
  );
  return {
    ...textResult('Unexpected error in the Pacemaker MCP server.'),
    isError: true
  };
}
