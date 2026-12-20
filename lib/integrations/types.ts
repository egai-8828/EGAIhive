import type { IntegrationProvider } from '@/lib/domain';

export type IntegrationToolInput = Record<string, unknown>;

export interface IntegrationToolDefinition {
  /** Stable tool name exposed to the Electron tool router, e.g. gmail.search_messages. */
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  requiresUserConfirmation: boolean;
}

export interface IntegrationExecutionContext {
  userId: string;
  organizationId?: string;
  requestId: string;
  /** Permissions granted by this user for this specific connection. */
  grantedScopes: string[];
}

export interface IntegrationAdapter {
  provider: IntegrationProvider;
  tools: IntegrationToolDefinition[];
  execute(
    toolName: string,
    input: IntegrationToolInput,
    context: IntegrationExecutionContext
  ): Promise<unknown>;
}
