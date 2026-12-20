# Electron integrations and tool calling

## Current implementation status

The admin-managed provider catalog is available at `/admin/integrations`. It currently supports enabling or disabling the following planned providers: Gmail, Google Calendar, Google Drive, Microsoft Outlook, Slack, Notion, and GitHub.

**Enabling a provider is not the same as connecting it.** OAuth client credentials, callback URLs, provider-specific adapters, user consent, encrypted token storage, and end-to-end tests are still required before a provider can execute real actions. No live provider adapter is registered by this catalog change.

## Architecture

1. The admin catalog controls whether a provider may be offered by the product.
2. Each user connects their own provider account through OAuth 2.0 Authorization Code + PKCE where supported.
3. The backend stores refresh/access credentials encrypted at rest. Tokens and client secrets must never be returned to the browser or committed to Git.
4. Electron receives only a server-defined tool list and JSON input schemas; it never receives provider secrets or direct unrestricted API access.
5. The server authenticates the user, checks organization/user policy, provider enablement, connection status, granted scopes, and tool-specific confirmation requirements.
6. A provider adapter calls the vendor API and returns a bounded result to the model.
7. Destructive or externally visible actions (send email, delete files, create/merge PRs, post messages) require an explicit confirmation step.

## Adding a provider

A provider requires all of the following before it is marked production-ready:

- A provider entry in the catalog and a stable provider identifier.
- OAuth app registration and server-side secret configuration.
- Exact redirect/callback URL registration.
- Minimal scopes/permissions for each supported tool.
- A server-side adapter implementing `IntegrationAdapter`.
- User connection, disconnect, token refresh, revocation, and expiry handling.
- Per-user and per-organization authorization checks.
- Input/output validation, rate limiting, audit logging, and confirmation rules.
- Unit tests with mocked vendor APIs and an end-to-end test using a dedicated test account.

## Electron model training

The model does not need to be fine-tuned separately for every provider. It needs to understand the general tool-calling protocol: choose a registered tool, produce schema-valid arguments, read the tool result, and explain the result. Provider-specific behavior belongs in adapters and tool descriptions. Fine-tuning examples can improve tool selection and argument quality, but the model must never learn or store OAuth tokens, passwords, or private customer data.

## Current security boundary

The registry in `lib/integrations/registry.ts` executes only adapters explicitly registered by server code. Do not expose arbitrary URLs, shell commands, SQL, or user-supplied code as tools. Do not register a provider until its authorization and confirmation policies are implemented.
