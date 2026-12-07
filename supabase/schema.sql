-- Social OS schema (Supabase Postgres)
-- Run in the Supabase SQL editor. Safe to re-run: uses IF NOT EXISTS where possible.
--
-- Access model: the web app (server-side only) and the worker use the
-- SERVICE ROLE key, which bypasses RLS. RLS is enabled on every table so the
-- anon key (never shipped to browsers by this app) can read nothing. Operators
-- signed in with Supabase Auth and listed in public.operators get read/write
-- through the policies below, should you ever query from a client.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------- operators
create table if not exists public.operators (
  user_id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  created_at timestamptz not null default now()
);

create or replace function public.is_operator() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.operators where user_id = auth.uid());
$$;

-- ------------------------------------------------------------------ clients
create table if not exists public.clients (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  handle_hint text,                    -- e.g. main @handle, display only
  contact_email text,
  color text not null default '#9AA8FF',
  plan text not null default 'core',   -- see docs/pricing.md
  status text not null default 'active' check (status in ('active','paused','offboarded')),
  notes text,
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------- accounts
-- One row per X account. Tokens are AES-256-GCM ciphertext ("v1:<b64>"),
-- encrypted with TOKEN_ENCRYPTION_KEY on the server. Never store plaintext.
create table if not exists public.accounts (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id) on delete cascade,
  x_user_id text unique,
  handle text not null,
  display_name text,
  avatar_url text,
  status text not null default 'pending' check (status in ('pending','connected','paused','revoked','error')),
  access_token_enc text,
  refresh_token_enc text,
  token_expires_at timestamptz,
  scopes text[] not null default '{}',
  consent jsonb not null default '{}'::jsonb,   -- {scheduled_posts, read_mentions, read_metrics, recorded_at, recorded_by, note}
  last_mentions_sync_at timestamptz,
  last_metrics_sync_at timestamptz,
  mentions_since_id text,
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists accounts_client_idx on public.accounts (client_id);

-- ----------------------------------------------------------- voice_profiles
create table if not exists public.voice_profiles (
  client_id uuid primary key references public.clients (id) on delete cascade,
  tone text not null default '',
  topics text[] not null default '{}',
  banned_words text[] not null default '{}',
  sample_posts text[] not null default '{}',
  notes text not null default '',
  updated_at timestamptz not null default now()
);

-- -------------------------------------------------------------------- posts
create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id) on delete cascade,
  account_id uuid not null references public.accounts (id) on delete cascade,
  segments text[] not null,            -- [0] = post, [1..] = thread replies
  status text not null default 'draft'
    check (status in ('draft','in_review','changes_requested','scheduled','publishing','published','failed')),
  approval_status text not null default 'none'
    check (approval_status in ('none','pending','approved','changes_requested')),
  approval_note text,
  approved_at timestamptz,
  scheduled_at timestamptz,
  published_at timestamptz,
  x_post_ids text[] not null default '{}',
  error text,
  version int not null default 1,      -- bumps on every edit; part of the idempotency key
  ai_generated boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- A post can only be scheduled once the client approved it.
  constraint scheduled_requires_approval
    check (status not in ('scheduled','publishing','published') or approval_status = 'approved')
);
create index if not exists posts_due_idx on public.posts (status, scheduled_at);
create index if not exists posts_account_idx on public.posts (account_id);

-- ---------------------------------------------------------------- approvals
-- A shareable approval request. The raw token is only in the link; we store its SHA-256.
create table if not exists public.approvals (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id) on delete cascade,
  token_hash text not null unique,
  post_ids uuid[] not null,
  method text not null default 'link' check (method in ('link','operator_recorded')),
  status text not null default 'open' check (status in ('open','closed','expired')),
  decisions jsonb not null default '[]'::jsonb, -- [{post_id, decision, note, at}]
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '14 days')
);

-- ----------------------------------------------------------------- mentions
create table if not exists public.mentions (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts (id) on delete cascade,
  x_post_id text not null,
  author_handle text not null,
  author_name text,
  text text not null,
  created_at timestamptz not null,
  like_count int not null default 0,
  reply_count int not null default 0,
  is_read boolean not null default false,
  unique (account_id, x_post_id)
);
create index if not exists mentions_account_time_idx on public.mentions (account_id, created_at desc);

-- ------------------------------------------------------------ metrics_daily
create table if not exists public.metrics_daily (
  account_id uuid not null references public.accounts (id) on delete cascade,
  day date not null,
  followers int not null default 0,
  posts int not null default 0,
  impressions int not null default 0,
  likes int not null default 0,
  replies int not null default 0,
  reposts int not null default 0,
  primary key (account_id, day)
);

-- ------------------------------------------------------------- manual_tasks
-- Engagement X does not allow us to automate. The operator does these by hand in X.
create table if not exists public.manual_tasks (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts (id) on delete cascade,
  kind text not null check (kind in ('reply','like','follow','repost','finish_thread','other')),
  title text not null,
  url text not null,                   -- x.com link the operator opens
  source text not null default 'operator', -- operator | mention | worker | client
  status text not null default 'open' check (status in ('open','done','skipped')),
  due_at timestamptz,
  created_at timestamptz not null default now(),
  done_at timestamptz
);
create index if not exists manual_tasks_open_idx on public.manual_tasks (status, due_at);

-- ---------------------------------------------------------------- audit_log
create table if not exists public.audit_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor text not null,                 -- operator email | worker | client:<approval id>
  action text not null,                -- publish_attempt | publish_ok | publish_failed | token_refresh | approve | ...
  account_id uuid references public.accounts (id) on delete set null,
  post_id uuid references public.posts (id) on delete set null,
  idempotency_key text unique,         -- set for publish attempts: post:<id>:v<version>:seg<n>
  detail jsonb not null default '{}'::jsonb
);
create index if not exists audit_log_at_idx on public.audit_log (at desc);

-- --------------------------------------------------------------------- RLS
alter table public.operators      enable row level security;
alter table public.clients        enable row level security;
alter table public.accounts       enable row level security;
alter table public.voice_profiles enable row level security;
alter table public.posts          enable row level security;
alter table public.approvals      enable row level security;
alter table public.mentions       enable row level security;
alter table public.metrics_daily  enable row level security;
alter table public.manual_tasks   enable row level security;
alter table public.audit_log      enable row level security;

do $$
declare t text;
begin
  foreach t in array array['clients','voice_profiles','posts','approvals','mentions','metrics_daily','manual_tasks']
  loop
    execute format('drop policy if exists operator_all on public.%I', t);
    execute format('create policy operator_all on public.%I for all to authenticated using (public.is_operator()) with check (public.is_operator())', t);
  end loop;
end $$;

-- Accounts: operators may read metadata, but token columns are revoked below.
drop policy if exists operator_all on public.accounts;
create policy operator_all on public.accounts for all to authenticated
  using (public.is_operator()) with check (public.is_operator());
revoke select (access_token_enc, refresh_token_enc) on public.accounts from authenticated, anon;

-- Audit log: operators read only; writes come from the service role.
drop policy if exists operator_read on public.audit_log;
create policy operator_read on public.audit_log for select to authenticated using (public.is_operator());

drop policy if exists self_read on public.operators;
create policy self_read on public.operators for select to authenticated using (user_id = auth.uid());

-- No policies for anon: the approval page is served by the server using the service role
-- after verifying the token hash, so clients never query the database directly.
