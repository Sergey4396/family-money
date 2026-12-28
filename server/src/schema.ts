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

-- Единый список VIP по email для всех продуктов (ручное управление из админки).
create table if not exists vip_emails (
  email text primary key check (char_length(email) between 3 and 254 and email = lower(email)),
  is_active boolean not null default true,
  expires_at timestamptz,
  source text not null default 'admin'
    check (source in ('manual', 'promo', 'ios', 'android', 'web', 'admin')),
  note text not null default '' check (char_length(note) <= 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists admin_audit_log (
  id bigserial primary key,
  admin_user_id uuid references users (id) on delete set null,
  action text not null check (char_length(action) between 1 and 64),
  target_email text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists admin_audit_created_idx on admin_audit_log (created_at desc);

-- Подписки App Store: состояние для проверки/уведомлений Apple.
create table if not exists apple_subscriptions (
  original_transaction_id text primary key,
  user_id uuid references users (id) on delete set null,
  product_id text not null,
  environment text not null default 'Production'
    check (environment in ('Production', 'Sandbox')),
  status text not null default 'active'
    check (status in ('active', 'expired', 'revoked')),
  expires_at timestamptz,
  app_account_token text,
  last_transaction_id text,
  raw_payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists apple_subscriptions_user_idx on apple_subscriptions (user_id);
create index if not exists apple_subscriptions_expires_idx on apple_subscriptions (expires_at);

-- Итоговый премиум-статус пользователя: локальный premium_users (IAP/промо)
-- ИЛИ глобальный VIP по email из vip_emails.
create or replace view user_effective_premium as
with prefs as (
  select
    u.id as user_id,
    u.email as email,
    (p.user_id is not null and p.is_active
      and (p.expires_at is null or p.expires_at > now())) as p_active,
    p.expires_at as p_until,
    (v.email is not null and v.is_active
      and (v.expires_at is null or v.expires_at > now())) as v_active,
    v.expires_at as v_until
  from users u
  left join premium_users p on p.user_id = u.id
  left join vip_emails v on v.email = lower(u.email)
)
select
  user_id,
  email,
  (coalesce(p_active, false) or coalesce(v_active, false)) as is_premium,
  case
    when not (coalesce(p_active, false) or coalesce(v_active, false)) then null
    when (coalesce(p_active, false) and p_until is null)
      or (coalesce(v_active, false) and v_until is null) then null
    when coalesce(p_active, false) and coalesce(v_active, false)
      then greatest(p_until, v_until)
    when coalesce(p_active, false) then p_until
    else v_until
  end as premium_until
from prefs;
`;

const SEED_VIP_EMAILS = ["s.s.r@mail.ru"];
const SEED_ADMIN_EMAILS = ["s.s.r@mail.ru"];

export async function ensureSchema(): Promise<void> {
  await pool.query(SCHEMA_SQL);

  // Переносим старые ручные VIP-записи в общий список vip_emails.
  await pool.query(
    `insert into vip_emails (email, is_active, expires_at, source, note)
     select lower(u.email), p.is_active, p.expires_at, 'admin', p.note
     from premium_users p
     join users u on u.id = p.user_id
     where p.source = 'manual'
     on conflict (email) do nothing`,
  );
  await pool.query("delete from premium_users where source = 'manual'");

  // Аккаунты, которые сразу получают глобальный VIP на нашем сервере.
  for (const email of SEED_VIP_EMAILS) {
    await pool.query(
      `insert into vip_emails (email, is_active, source, expires_at, note)
       values (lower($1), true, 'admin', null, 'seed VIP')
       on conflict (email) do nothing`,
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

  // Храним события аналитики не дольше года.
  await pool.query(
    "delete from analytics_events where created_at < now() - interval '365 days'",
  );
}
