-- CraftPanel Discord Bot Database Schema
-- Run this in Supabase SQL Editor

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============ CORE TABLES (in dependency order) ============

-- Workspaces: top-level containers owned by a user
CREATE TABLE IF NOT EXISTS workspaces (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  plan TEXT DEFAULT 'free',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Servers: belong to a workspace, owned by a user
CREATE TABLE IF NOT EXISTS servers (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  address TEXT,
  edition TEXT DEFAULT 'java',
  plan TEXT DEFAULT 'free',
  webhook_set BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Add workspace_id to existing servers table if missing
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'servers' AND column_name = 'id'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'servers' AND column_name = 'workspace_id'
  ) THEN
    ALTER TABLE servers ADD COLUMN workspace_id UUID REFERENCES workspaces(id) ON DELETE CASCADE;
  END IF;
END $$;

-- Subscriptions: for premium gating
CREATE TABLE IF NOT EXISTS subscriptions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'inactive',
  plan TEXT NOT NULL DEFAULT 'free',
  current_period_start TIMESTAMPTZ DEFAULT NOW(),
  current_period_end TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id)
);

CREATE INDEX IF NOT EXISTS idx_subscriptions_user ON subscriptions(user_id);

-- Automations: belong to a server
CREATE TABLE IF NOT EXISTS automations (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  server_id UUID NOT NULL REFERENCES servers(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  name TEXT NOT NULL,
  title TEXT,
  message TEXT,
  enabled BOOLEAN DEFAULT TRUE,
  run_at TIMESTAMPTZ,
  repeat TEXT DEFAULT 'none',
  last_run_at TIMESTAMPTZ,
  last_error TEXT,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============ DISCORD TABLES ============

-- Links Discord guilds to CraftPanel workspaces/servers
CREATE TABLE IF NOT EXISTS discord_links (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  guild_id TEXT NOT NULL UNIQUE,
  guild_name TEXT,
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  server_id UUID NOT NULL REFERENCES servers(id) ON DELETE CASCADE,
  default_channel_id TEXT,
  mention_role_id TEXT,
  linked_by TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_discord_links_guild ON discord_links(guild_id);
CREATE INDEX IF NOT EXISTS idx_discord_links_workspace ON discord_links(workspace_id);
CREATE INDEX IF NOT EXISTS idx_discord_links_server ON discord_links(server_id);

-- Stores OAuth2 tokens for "Add to Server" flow
CREATE TABLE IF NOT EXISTS discord_oauth_tokens (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  access_token TEXT NOT NULL,
  refresh_token TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  scope TEXT NOT NULL,
  token_type TEXT NOT NULL,
  discord_user_id TEXT NOT NULL,
  discord_username TEXT NOT NULL,
  guilds JSONB DEFAULT '[]',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id)
);

-- Temporary codes for manual linking (backup to OAuth)
CREATE TABLE IF NOT EXISTS discord_link_codes (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  code TEXT NOT NULL UNIQUE,
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  server_id UUID NOT NULL REFERENCES servers(id) ON DELETE CASCADE,
  created_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_discord_link_codes_code ON discord_link_codes(code);

-- Tracks when downtime alerts were sent (for cooldown)
CREATE TABLE IF NOT EXISTS downtime_alerts (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  automation_id UUID NOT NULL REFERENCES automations(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_downtime_alerts_automation ON downtime_alerts(automation_id);

-- ============ ROW LEVEL SECURITY ============
ALTER TABLE workspaces ENABLE ROW LEVEL SECURITY;
ALTER TABLE servers ENABLE ROW LEVEL SECURITY;
ALTER TABLE automations ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE discord_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE discord_oauth_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE discord_link_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE downtime_alerts ENABLE ROW LEVEL SECURITY;

-- Workspaces: users see their own
CREATE POLICY "Users can view own workspaces" ON workspaces
  FOR SELECT USING (user_id = auth.uid());

CREATE POLICY "Users can insert own workspaces" ON workspaces
  FOR INSERT WITH CHECK (user_id = auth.uid());

CREATE POLICY "Users can update own workspaces" ON workspaces
  FOR UPDATE USING (user_id = auth.uid());

CREATE POLICY "Users can delete own workspaces" ON workspaces
  FOR DELETE USING (user_id = auth.uid());

-- Subscriptions: users see their own
CREATE POLICY "Users can view own subscriptions" ON subscriptions
  FOR SELECT USING (user_id = auth.uid());

CREATE POLICY "Users can insert own subscriptions" ON subscriptions
  FOR INSERT WITH CHECK (user_id = auth.uid());

CREATE POLICY "Users can update own subscriptions" ON subscriptions
  FOR UPDATE USING (user_id = auth.uid());

CREATE POLICY "Users can delete own subscriptions" ON subscriptions
  FOR DELETE USING (user_id = auth.uid());

-- Servers: users see servers in their workspaces
CREATE POLICY "Users can view own servers" ON servers
  FOR SELECT USING (
    workspace_id IN (SELECT id FROM workspaces WHERE user_id = auth.uid())
  );

CREATE POLICY "Users can insert own servers" ON servers
  FOR INSERT WITH CHECK (
    workspace_id IN (SELECT id FROM workspaces WHERE user_id = auth.uid())
  );

CREATE POLICY "Users can update own servers" ON servers
  FOR UPDATE USING (
    workspace_id IN (SELECT id FROM workspaces WHERE user_id = auth.uid())
  );

CREATE POLICY "Users can delete own servers" ON servers
  FOR DELETE USING (
    workspace_id IN (SELECT id FROM workspaces WHERE user_id = auth.uid())
  );

-- Automations: users see automations for their servers
CREATE POLICY "Users can view own automations" ON automations
  FOR SELECT USING (
    server_id IN (SELECT id FROM servers WHERE workspace_id IN (
      SELECT id FROM workspaces WHERE user_id = auth.uid()
    ))
  );

CREATE POLICY "Users can insert own automations" ON automations
  FOR INSERT WITH CHECK (
    server_id IN (SELECT id FROM servers WHERE workspace_id IN (
      SELECT id FROM workspaces WHERE user_id = auth.uid()
    ))
  );

CREATE POLICY "Users can update own automations" ON automations
  FOR UPDATE USING (
    server_id IN (SELECT id FROM servers WHERE workspace_id IN (
      SELECT id FROM workspaces WHERE user_id = auth.uid()
    ))
  );

CREATE POLICY "Users can delete own automations" ON automations
  FOR DELETE USING (
    server_id IN (SELECT id FROM servers WHERE workspace_id IN (
      SELECT id FROM workspaces WHERE user_id = auth.uid()
    ))
  );

-- Discord links: users see links for their workspaces
CREATE POLICY "Users can view own workspace discord links" ON discord_links
  FOR SELECT USING (
    workspace_id IN (SELECT id FROM workspaces WHERE user_id = auth.uid())
  );

CREATE POLICY "Users can insert own workspace discord links" ON discord_links
  FOR INSERT WITH CHECK (
    workspace_id IN (SELECT id FROM workspaces WHERE user_id = auth.uid())
  );

CREATE POLICY "Users can update own workspace discord links" ON discord_links
  FOR UPDATE USING (
    workspace_id IN (SELECT id FROM workspaces WHERE user_id = auth.uid())
  );

CREATE POLICY "Users can delete own workspace discord links" ON discord_links
  FOR DELETE USING (
    workspace_id IN (SELECT id FROM workspaces WHERE user_id = auth.uid())
  );

-- OAuth tokens: users only see their own
CREATE POLICY "Users can manage own oauth tokens" ON discord_oauth_tokens
  FOR ALL USING (user_id = auth.uid());

-- Link codes: users only see codes they created
CREATE POLICY "Users can manage own link codes" ON discord_link_codes
  FOR ALL USING (created_by = auth.uid());

-- Downtime alerts: service role only (bot writes)
-- No policies needed - bot uses service role key

-- ============ HELPER FUNCTIONS ============

-- Generate a 6-character linking code
CREATE OR REPLACE FUNCTION generate_link_code()
RETURNS TEXT LANGUAGE plpgsql AS $$
DECLARE
  chars TEXT := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  code TEXT := '';
BEGIN
  FOR i IN 1..6 LOOP
    code := code || substr(chars, floor(random() * length(chars) + 1)::int, 1);
  END LOOP;
  RETURN code;
END $$;

-- Create a new link code (callable from frontend)
CREATE OR REPLACE FUNCTION create_discord_link_code(p_server_id UUID)
RETURNS TABLE(code TEXT, expires_at TIMESTAMPTZ) LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  v_workspace_id UUID;
  v_code TEXT;
  v_expires TIMESTAMPTZ;
BEGIN
  -- Verify user owns the server
  SELECT workspace_id INTO v_workspace_id
  FROM servers
  WHERE id = p_server_id AND workspace_id IN (
    SELECT id FROM workspaces WHERE user_id = auth.uid()
  );

  IF v_workspace_id IS NULL THEN
    RAISE EXCEPTION 'Server not found or access denied';
  END IF;

  v_code := generate_link_code();
  v_expires := NOW() + INTERVAL '10 minutes';

  INSERT INTO discord_link_codes (code, workspace_id, server_id, created_by, expires_at)
  VALUES (v_code, v_workspace_id, p_server_id, auth.uid(), v_expires)
  ON CONFLICT (code) DO UPDATE SET
    workspace_id = EXCLUDED.workspace_id,
    server_id = EXCLUDED.server_id,
    created_by = EXCLUDED.created_by,
    expires_at = EXCLUDED.expires_at,
    used_at = NULL;

  RETURN QUERY SELECT v_code, v_expires;
END $$;

-- Get Discord OAuth URL for "Add to Server" button
CREATE OR REPLACE FUNCTION get_discord_oauth_url()
RETURNS TEXT LANGUAGE sql AS $$
  SELECT 'https://discord.com/oauth2/authorize?client_id=' || current_setting('app.discord_client_id') ||
         '&redirect_uri=' || current_setting('app.discord_redirect_uri') ||
         '&response_type=code&scope=identify%20guilds%20guilds.members.read%20applications.commands.permissions.update&state=' || auth.uid()::text;
$$;

-- Get discord link info for a server (callable from frontend)
CREATE OR REPLACE FUNCTION get_discord_link(p_server UUID)
RETURNS TABLE(
  guild_id TEXT,
  guild_name TEXT,
  default_channel_id TEXT,
  mention_role_id TEXT
) LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  v_workspace_id UUID;
BEGIN
  -- Verify user owns the server
  SELECT workspace_id INTO v_workspace_id
  FROM servers
  WHERE id = p_server AND workspace_id IN (
    SELECT id FROM workspaces WHERE user_id = auth.uid()
  );

  IF v_workspace_id IS NULL THEN
    RETURN QUERY SELECT NULL, NULL, NULL, NULL;
    RETURN;
  END IF;

  RETURN QUERY
  SELECT dl.guild_id, dl.guild_name, dl.default_channel_id, dl.mention_role_id
  FROM discord_links dl
  WHERE dl.server_id = p_server;
END $$;

-- Check if user has premium (for gating features)
CREATE OR REPLACE FUNCTION user_has_premium(p_user_id UUID)
RETURNS BOOLEAN LANGUAGE sql AS $$
  SELECT EXISTS (
    SELECT 1 FROM subscriptions
    WHERE user_id = p_user_id
    AND status = 'active'
    AND current_period_end > NOW()
  );
$$;