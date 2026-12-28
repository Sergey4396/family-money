import { pool } from "./db";

/**
 * Схема самодостаточна: приложение больше не зависит от Supabase и его таблиц.
 * Все запросы идут через API, поэтому RLS не нужен — доступ проверяется в API.
 */
const SCHEMA_SQL = `
create table if not exists users (
  id uuid primary key,
  email text not null,
  password_hash text not null,
  display_name text not null default 'Участник'
    check (char_length(btrim(display_name)) between 1 and 60),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists users_email_lower_idx on users (lower(email));
alter table users add column if not exists is_admin boolean not null default false;

create table if not exists sessions (
  token_hash text primary key,
  user_id uuid not null references users (id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index if not exists sessions_user_idx on sessions (user_id);
create index if not exists sessions_expires_idx on sessions (expires_at);

create table if not exists families (
  id uuid primary key,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  owner_id uuid not null references users (id) on delete cascade,
  invite_code text not null unique check (char_length(invite_code) between 6 and 12),
  created_at timestamptz not null default now()
);

create table if not exists members (
  family_id uuid not null references families (id) on delete cascade,
  user_id uuid not null references users (id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  joined_at timestamptz not null default now(),
  primary key (family_id, user_id),
  unique (user_id)
);

create table if not exists categories (
  id uuid primary key,
  family_id uuid not null references families (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 40),
  color text not null default '#64748b' check (color ~ '^#[0-9a-fA-F]{6}$'),
  created_at timestamptz not null default now()
);

create unique index if not exists categories_family_name_idx
  on categories (family_id, lower(btrim(name)));
create index if not exists categories_family_idx on categories (family_id);

create table if not exists tags (
  id uuid primary key,
  family_id uuid not null references families (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 30),
  created_at timestamptz not null default now()
);

create unique index if not exists tags_family_name_idx
  on tags (family_id, lower(btrim(name)));
create index if not exists tags_family_idx on tags (family_id);

create table if not exists expenses (
  id uuid primary key,
  family_id uuid not null references families (id) on delete cascade,
  category_id uuid references categories (id) on delete set null,
  user_id uuid references users (id) on delete set null,
  amount numeric(12, 2) not null check (amount > 0 and amount < 1000000000000),
  spent_at date not null default current_date,
  note text not null default '' check (char_length(note) <= 500),
  source text not null default 'manual' check (source in ('manual', 'import')),
  import_key text,
  created_by uuid references users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (family_id, import_key)
);

create index if not exists expenses_family_date_idx on expenses (family_id, spent_at desc);
create index if not exists expenses_category_idx on expenses (category_id);
create index if not exists expenses_user_idx on expenses (user_id);

create table if not exists expense_tags (
  expense_id uuid not null references expenses (id) on delete cascade,
  tag_id uuid not null references tags (id) on delete cascade,
  primary key (expense_id, tag_id)
);

create index if not exists expense_tags_tag_idx on expense_tags (tag_id);

-- Премиум/VIP-доступ, который ведётся на нашем сервере (независимо от Apple IAP).
create table if not exists premium_users (
  user_id uuid primary key references users (id) on delete cascade,
  is_active boolean not null default true,
  source text not null default 'manual'
    check (source in ('manual', 'promo', 'ios', 'android', 'web')),
  expires_at timestamptz,
  note text not null default '' check (char_length(note) <= 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- События продуктовой аналитики (первая-party, без сторонних SDK).
create table if not exists analytics_events (
  id bigserial primary key,
  app text not null default 'family_money'
    check (char_length(app) between 1 and 40),
  user_id uuid references users (id) on delete set null,
  install_id text,
  session_id text,
  event_name text not null check (char_length(event_name) between 1 and 64),
  screen text,
  platform text,
  app_version text,
  os_version text,
  properties jsonb not null default '{}'::jsonb,
  occurred_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists analytics_events_created_idx on analytics_events (created_at desc);
create index if not exists analytics_events_name_idx on analytics_events (event_name);
create index if not exists analytics_events_user_idx on analytics_events (user_id);
create index if not exists analytics_events_install_idx on analytics_events (install_id);
`;

const SEED_PREMIUM_EMAILS = ["s.s.r@mail.ru"];
const SEED_ADMIN_EMAILS = ["s.s.r@mail.ru"];

export async function ensureSchema(): Promise<void> {
  await pool.query(SCHEMA_SQL);
  // Аккаунты, которые сразу получают VIP-доступ на нашем сервере.
  for (const email of SEED_PREMIUM_EMAILS) {
    await pool.query(
      `insert into premium_users (user_id, is_active, source, expires_at, note)
       select id, true, 'manual', null, 'seed VIP'
       from users
       where lower(email) = lower($1)
       on conflict (user_id) do nothing`,
      [email],
    );
  }
  // Аккаунты с доступом к админ-панели.
  for (const email of SEED_ADMIN_EMAILS) {
    await pool.query(
      `update users set is_admin = true where lower(email) = lower($1)`,
      [email],
    );
  }
}
