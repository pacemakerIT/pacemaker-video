import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { errorResult, textResult, type ToolDeps } from './shared.ts';

/** Sign-in and sign-out, shared by every content type. */
export function registerSessionTools(server: McpServer, deps: ToolDeps) {
  const { session, log } = deps;

  server.registerTool(
    'sign_in',
    {
      title: 'Sign in to Pacemaker',
      description:
        'Sign in to Pacemaker with an admin account, or report the current sign-in. Opens a browser when a new sign-in is needed.',
      annotations: { readOnlyHint: true, openWorldHint: false }
    },
    async () => {
      try {
        const result = await session.signIn();
        if (result.status === 'pending') {
          return textResult(
            `A browser window was opened for Pacemaker sign-in. If it did not appear, open ${result.authorizeUrl}. After signing in, run your request again.`
          );
        }
        return textResult(
          result.persistent
            ? 'Signed in to Pacemaker with admin access.'
            : 'Signed in to Pacemaker with admin access. The OS credential store is unavailable, so the sign-in lasts only until this MCP server stops.'
        );
      } catch (error) {
        return errorResult(error, log);
      }
    }
  );

  server.registerTool(
    'sign_out',
    {
      title: 'Sign out of Pacemaker',
      description:
        'Sign out of Pacemaker on this computer for this MCP host and revoke the stored sign-in.',
      annotations: { destructiveHint: false, openWorldHint: false }
    },
    async () => {
      try {
        const result = await session.signOut();
        if (!result.hadSession) {
          return textResult('There was no stored Pacemaker sign-in.');
        }
        return textResult(
          result.revoked
            ? 'Signed out of Pacemaker and revoked the stored sign-in.'
            : 'Removed the stored Pacemaker sign-in from this computer. The sign-in service did not confirm revocation; an admin can revoke the grant in Clerk if needed.'
        );
      } catch (error) {
        return errorResult(error, log);
      }
    }
  );
}
