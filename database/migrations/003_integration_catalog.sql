-- Integration catalog: admin-controlled availability for future OAuth/tool adapters.
-- Existing user preferences and OAuth status rows remain intact.
ALTER TYPE integration_provider ADD VALUE IF NOT EXISTS 'github';

CREATE TABLE IF NOT EXISTS integration_catalog (
  provider TEXT PRIMARY KEY,
  display_name TEXT NOT NULL,
  description TEXT NOT NULL,
  category TEXT NOT NULL,
  enabled BOOLEAN NOT NULL DEFAULT FALSE,
  scopes TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT integration_catalog_provider_check
    CHECK (provider IN ('gmail','google_calendar','google_drive','microsoft_outlook','slack','notion','github'))
);

INSERT INTO integration_catalog
  (provider, display_name, description, category, enabled, scopes)
VALUES
  ('gmail', 'Gmail', 'Read and manage email with user-approved permissions.', 'Google', FALSE, ARRAY['gmail.readonly']),
  ('google_calendar', 'Google Calendar', 'Read and manage calendar events with user approval.', 'Google', FALSE, ARRAY['calendar.events.readonly']),
  ('google_drive', 'Google Drive', 'Find and read user-authorized Drive files.', 'Google', FALSE, ARRAY['drive.readonly']),
  ('microsoft_outlook', 'Microsoft Outlook', 'Work with mail and calendar through Microsoft Graph.', 'Microsoft', FALSE, ARRAY['Mail.Read']),
  ('slack', 'Slack', 'Search messages and interact with approved Slack workspaces.', 'Productivity', FALSE, ARRAY['search:read']),
  ('notion', 'Notion', 'Search and read pages shared with the integration.', 'Productivity', FALSE, ARRAY['read_content']),
  ('github', 'GitHub', 'Inspect repositories, issues, pull requests and permitted code actions.', 'Developer tools', FALSE, ARRAY['public_repo'])
ON CONFLICT (provider) DO NOTHING;
