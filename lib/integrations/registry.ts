import type { IntegrationProvider } from '@/lib/domain';
import type { IntegrationAdapter, IntegrationToolInput, IntegrationExecutionContext } from './types';

const adapters = new Map<IntegrationProvider, IntegrationAdapter>();

/** Register only server-side adapters implemented and reviewed in this codebase. */
export function registerIntegrationAdapter(adapter: IntegrationAdapter): void {
  if (adapters.has(adapter.provider)) {
    throw new Error(`An integration adapter is already registered for ${adapter.provider}.`);
  }
  adapters.set(adapter.provider, adapter);
}

export function listRegisteredIntegrationTools() {
  return Array.from(adapters.values()).flatMap((adapter) =>
    adapter.tools.map((tool) => ({
      provider: adapter.provider,
      ...tool,
    }))
  );
}

/**
 * Execute a tool only after the caller has authenticated the user, checked that
 * the provider is enabled, verified this user's OAuth connection and scopes,
 * and applied any required confirmation gate.
 */
export async function executeRegisteredIntegrationTool(
  provider: IntegrationProvider,
  toolName: string,
  input: IntegrationToolInput,
  context: IntegrationExecutionContext
): Promise<unknown> {
  const adapter = adapters.get(provider);
  if (!adapter) throw new Error(`Integration provider is not installed: ${provider}.`);
  if (!adapter.tools.some((tool) => tool.name === toolName)) {
    throw new Error(`Tool is not registered for provider ${provider}.`);
  }
  return adapter.execute(toolName, input, context);
}
