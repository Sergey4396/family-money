-- ============================================================================
-- Семейный бюджет (familyMoney)
-- Таблицы, RLS-политики и RPC-функции.
--
-- Все объекты имеют префикс fm_, чтобы миграцию можно было применить даже
-- в том же проекте Supabase, что и другое приложение (например, eng app).
-- ============================================================================

-- ---------------------------------------------------------------------------
-- Таблицы
-- ---------------------------------------------------------------------------

-- Профиль пользователя: имя, которое видят остальные участники семьи.
create table if not exists public.fm_profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default 'Участник'
    check (char_length(btrim(display_name)) between 1 and 60),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Семья (общий бюджет). Один аккаунт может состоять только в одной семье.
create table if not exists public.fm_families (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 60),
  owner_id uuid not null references public.fm_profiles (user_id) on delete cascade,
  invite_code text not null unique check (char_length(invite_code) between 6 and 12),
  created_at timestamptz not null default now()
);

create table if not exists public.fm_members (
  family_id uuid not null references public.fm_families (id) on delete cascade,
  user_id uuid not null references public.fm_profiles (user_id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  joined_at timestamptz not null default now(),
  primary key (family_id, user_id),
  unique (user_id)
);

create table if not exists public.fm_categories (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.fm_families (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 40),
  color text not null default '#64748b' check (color ~ '^#[0-9a-fA-F]{6}$'),
  created_at timestamptz not null default now()
);

create unique index if not exists fm_categories_family_name_idx
  on public.fm_categories (family_id, lower(btrim(name)));
create index if not exists fm_categories_family_idx
  on public.fm_categories (family_id);

create table if not exists public.fm_tags (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.fm_families (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 30),
  created_at timestamptz not null default now()
);

create unique index if not exists fm_tags_family_name_idx
  on public.fm_tags (family_id, lower(btrim(name)));
create index if not exists fm_tags_family_idx
  on public.fm_tags (family_id);

-- Только расходы. user_id — кто потратил, created_by — кто внёс запись.
create table if not exists public.fm_expenses (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.fm_families (id) on delete cascade,
  category_id uuid references public.fm_categories (id) on delete set null,
  user_id uuid references public.fm_profiles (user_id) on delete set null,
  amount numeric(12, 2) not null check (amount > 0 and amount < 1000000000000),
  spent_at date not null default current_date,
  note text not null default '' check (char_length(note) <= 500),
  source text not null default 'manual' check (source in ('manual', 'import')),
  -- Ключ дедупликации для загруженных из выписок операций (у ручных — null).
  import_key text,
  created_by uuid references public.fm_profiles (user_id) on delete set null
    default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (family_id, import_key)
);

create index if not exists fm_expenses_family_date_idx
  on public.fm_expenses (family_id, spent_at desc);
create index if not exists fm_expenses_category_idx
  on public.fm_expenses (category_id);
create index if not exists fm_expenses_user_idx
  on public.fm_expenses (user_id);

-- Теги расхода (многие ко многим).
create table if not exists public.fm_expense_tags (
  expense_id uuid not null references public.fm_expenses (id) on delete cascade,
  tag_id uuid not null references public.fm_tags (id) on delete cascade,
  primary key (expense_id, tag_id)
);

create index if not exists fm_expense_tags_tag_idx
  on public.fm_expense_tags (tag_id);

-- ---------------------------------------------------------------------------
-- Вспомогательные функции (используются в RLS-политиках)
-- ---------------------------------------------------------------------------

-- Состоит ли пользователь в семье.
create or replace function public.fm_is_member(p_family_id uuid, p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.fm_members m
    where m.family_id = p_family_id
      and m.user_id = p_user_id
  );
$$;

-- Видит ли текущий пользователь профиль другого участника (общая семья).
create or replace function public.fm_shares_family(p_target_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.fm_members me
    join public.fm_members other on other.family_id = me.family_id
    where me.user_id = auth.uid()
      and other.user_id = p_target_user
  );
$$;

-- Видит ли текущий пользователь профиль другого участника: общая семья
-- или расход в его семье, где этот пользователь указан как «кто потратил»
-- (чтобы имя не пропадало из истории после выхода участника).
create or replace function public.fm_can_view_profile(p_target_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.fm_shares_family(p_target_user)
      or exists (
        select 1
        from public.fm_expenses e
        join public.fm_members me on me.family_id = e.family_id
        where e.user_id = p_target_user
          and me.user_id = auth.uid()
      );
$$;

-- Есть ли у текущего пользователя доступ к расходу.
create or replace function public.fm_can_access_expense(p_expense_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.fm_expenses e
    where e.id = p_expense_id
      and public.fm_is_member(e.family_id, auth.uid())
  );
$$;

-- Принадлежат ли тег и расход одной семье.
create or replace function public.fm_expense_tag_valid(p_expense_id uuid, p_tag_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.fm_expenses e
    join public.fm_tags t on t.family_id = e.family_id
    where e.id = p_expense_id
      and t.id = p_tag_id
  );
$$;

-- Корректны ли категория и «кто потратил» для данной семьи.
create or replace function public.fm_expense_payload_valid(
  p_family_id uuid,
  p_category_id uuid,
  p_user_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (p_category_id is null or exists (
            select 1
            from public.fm_categories c
            where c.id = p_category_id
              and c.family_id = p_family_id
          ))
     and (p_user_id is null or exists (
            select 1
            from public.fm_members m
            where m.family_id = p_family_id
              and m.user_id = p_user_id
          ));
$$;

-- Короткий читаемый код приглашения: 8 символов без похожих (0/O, 1/I).
create or replace function public.fm_generate_invite_code()
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_hex text := replace(gen_random_uuid()::text, '-', '');
  v_code text := '';
  i integer;
begin
  for i in 1..8 loop
    v_code := v_code
      || substr(
           v_alphabet,
           ((('x' || substr(v_hex, i * 2 - 1, 2))::bit(8)::integer) % length(v_alphabet)) + 1,
           1
         );
  end loop;
  return v_code;
end;
$$;

create or replace function public.fm_generate_unique_invite_code()
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_code text;
begin
  loop
    v_code := public.fm_generate_invite_code();
    exit when not exists (
      select 1 from public.fm_families f where f.invite_code = v_code
    );
  end loop;
  return v_code;
end;
$$;

-- Создаёт строку профиля, если её ещё нет (например, пользователь
-- зарегистрировался до появления приложения). Возвращает имя.
create or replace function public.fm_ensure_profile_row(p_uid uuid)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_name text;
begin
  select p.display_name into v_name
  from public.fm_profiles p
  where p.user_id = p_uid;

  if v_name is null then
    select coalesce(
             nullif(btrim(u.raw_user_meta_data ->> 'display_name'), ''),
             nullif(split_part(coalesce(u.email, ''), '@', 1), ''),
             'Участник'
           )
      into v_name
      from auth.users u
      where u.id = p_uid;

    v_name := left(coalesce(nullif(btrim(v_name), ''), 'Участник'), 60);

    insert into public.fm_profiles (user_id, display_name)
    values (p_uid, v_name)
    on conflict (user_id) do nothing;

    select p.display_name into v_name
    from public.fm_profiles p
    where p.user_id = p_uid;
  end if;

  return v_name;
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC-функции для клиента
-- ---------------------------------------------------------------------------

-- Возвращает имя текущего пользователя, создавая профиль при необходимости.
create or replace function public.fm_ensure_profile()
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Требуется вход в аккаунт' using errcode = '28000';
  end if;
  return public.fm_ensure_profile_row(v_uid);
end;
$$;

-- Создаёт семью, добавляет создателя владельцем и стартовые категории.
create or replace function public.fm_create_family(p_name text)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_name text := btrim(coalesce(p_name, ''));
  v_family_id uuid;
  v_code text;
begin
  if v_uid is null then
    raise exception 'Требуется вход в аккаунт' using errcode = '28000';
  end if;
  if char_length(v_name) = 0 then
    raise exception 'Укажите название семьи';
  end if;
  if char_length(v_name) > 60 then
    raise exception 'Название семьи слишком длинное (максимум 60 символов)';
  end if;
  if exists (select 1 from public.fm_members m where m.user_id = v_uid) then
    raise exception 'Вы уже состоите в семье';
  end if;

  perform public.fm_ensure_profile_row(v_uid);
  v_code := public.fm_generate_unique_invite_code();

  insert into public.fm_families (name, owner_id, invite_code)
  values (v_name, v_uid, v_code)
  returning id into v_family_id;

  insert into public.fm_members (family_id, user_id, role)
  values (v_family_id, v_uid, 'owner');

  insert into public.fm_categories (family_id, name, color) values
    (v_family_id, 'Продукты', '#22c55e'),
    (v_family_id, 'Жильё', '#f59e0b'),
    (v_family_id, 'Транспорт', '#3b82f6'),
    (v_family_id, 'Здоровье', '#ef4444'),
    (v_family_id, 'Кафе и рестораны', '#f97316'),
    (v_family_id, 'Развлечения', '#a855f7'),
    (v_family_id, 'Одежда', '#ec4899'),
    (v_family_id, 'Дети', '#14b8a6'),
    (v_family_id, 'Связь и интернет', '#6366f1'),
    (v_family_id, 'Прочее', '#64748b');

  return v_family_id;
end;
$$;

-- Присоединение к семье по коду приглашения.
create or replace function public.fm_join_family(p_code text)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_code text := upper(regexp_replace(coalesce(p_code, ''), '\s+', '', 'g'));
  v_family_id uuid;
  v_existing_family uuid;
begin
  if v_uid is null then
    raise exception 'Требуется вход в аккаунт' using errcode = '28000';
  end if;
  if v_code = '' then
    raise exception 'Введите код приглашения';
  end if;

  select f.id into v_family_id
  from public.fm_families f
  where f.invite_code = v_code;

  if v_family_id is null then
    raise exception 'Код приглашения не найден';
  end if;

  select m.family_id into v_existing_family
  from public.fm_members m
  where m.user_id = v_uid;

  if v_existing_family is not null then
    if v_existing_family = v_family_id then
      return v_family_id;
    end if;
    raise exception 'Вы уже состоите в другой семье';
  end if;

  perform public.fm_ensure_profile_row(v_uid);

  insert into public.fm_members (family_id, user_id, role)
  values (v_family_id, v_uid, 'member');

  return v_family_id;
end;
$$;

-- Выход из семьи. Если уходит владелец, права переходят следующему участнику;
-- если уходит последний участник — семья и все её данные удаляются.
create or replace function public.fm_leave_family(p_family_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_role text;
  v_next uuid;
begin
  if v_uid is null then
    raise exception 'Требуется вход в аккаунт' using errcode = '28000';
  end if;

  select m.role into v_role
  from public.fm_members m
  where m.family_id = p_family_id
    and m.user_id = v_uid;

  if v_role is null then
    raise exception 'Вы не состоите в этой семье';
  end if;

  delete from public.fm_members m
  where m.family_id = p_family_id
    and m.user_id = v_uid;

  if v_role = 'owner' then
    select m.user_id into v_next
    from public.fm_members m
    where m.family_id = p_family_id
    order by m.joined_at, m.user_id
    limit 1;

    if v_next is null then
      delete from public.fm_families f where f.id = p_family_id;
    else
      update public.fm_members m
      set role = 'owner'
      where m.family_id = p_family_id
        and m.user_id = v_next;

      update public.fm_families f
      set owner_id = v_next
      where f.id = p_family_id;
    end if;
  end if;
end;
$$;

-- Исключение участника владельцем.
create or replace function public.fm_remove_member(p_family_id uuid, p_user_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Требуется вход в аккаунт' using errcode = '28000';
  end if;
  if not exists (
    select 1 from public.fm_families f
    where f.id = p_family_id and f.owner_id = v_uid
  ) then
    raise exception 'Исключать участников может только создатель семьи';
  end if;
  if p_user_id = v_uid then
    raise exception 'Нельзя исключить самого себя';
  end if;

  delete from public.fm_members m
  where m.family_id = p_family_id
    and m.user_id = p_user_id;

  if not found then
    raise exception 'Участник не найден';
  end if;
end;
$$;

-- Новый код приглашения (только владелец).
create or replace function public.fm_regenerate_invite_code(p_family_id uuid)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_code text;
begin
  if v_uid is null then
    raise exception 'Требуется вход в аккаунт' using errcode = '28000';
  end if;
  if not exists (
    select 1 from public.fm_families f
    where f.id = p_family_id and f.owner_id = v_uid
  ) then
    raise exception 'Менять код приглашения может только создатель семьи';
  end if;

  v_code := public.fm_generate_unique_invite_code();

  update public.fm_families f
  set invite_code = v_code
  where f.id = p_family_id;

  return v_code;
end;
$$;

-- ---------------------------------------------------------------------------
-- Триггеры
-- ---------------------------------------------------------------------------

-- Новый пользователь Supabase Auth → строка профиля.
create or replace function public.fm_handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
begin
  v_name := coalesce(
    nullif(btrim(new.raw_user_meta_data ->> 'display_name'), ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    'Участник'
  );

  insert into public.fm_profiles (user_id, display_name)
  values (new.id, left(btrim(v_name), 60))
  on conflict (user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists fm_on_auth_user_created on auth.users;
create trigger fm_on_auth_user_created
  after insert on auth.users
  for each row execute function public.fm_handle_new_user();

-- У расхода нельзя сменить семью/автора, а updated_at обновляется сам.
create or replace function public.fm_expenses_before_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.family_id := old.family_id;
  new.created_by := old.created_by;
  new.created_at := old.created_at;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists fm_expenses_before_update on public.fm_expenses;
create trigger fm_expenses_before_update
  before update on public.fm_expenses
  for each row execute function public.fm_expenses_before_update();

-- ---------------------------------------------------------------------------
-- Права и RLS
-- ---------------------------------------------------------------------------

alter table public.fm_profiles enable row level security;
alter table public.fm_families enable row level security;
alter table public.fm_members enable row level security;
alter table public.fm_categories enable row level security;
alter table public.fm_tags enable row level security;
alter table public.fm_expenses enable row level security;
alter table public.fm_expense_tags enable row level security;

revoke all on table public.fm_profiles from anon, authenticated;
revoke all on table public.fm_families from anon, authenticated;
revoke all on table public.fm_members from anon, authenticated;
revoke all on table public.fm_categories from anon, authenticated;
revoke all on table public.fm_tags from anon, authenticated;
revoke all on table public.fm_expenses from anon, authenticated;
revoke all on table public.fm_expense_tags from anon, authenticated;

grant select, insert, update on table public.fm_profiles to authenticated;

grant select on table public.fm_families to authenticated;
grant update (name) on table public.fm_families to authenticated;

grant select on table public.fm_members to authenticated;

grant select, insert, update, delete on table public.fm_categories to authenticated;
grant select, insert, update, delete on table public.fm_tags to authenticated;
grant select, insert, update, delete on table public.fm_expenses to authenticated;
grant select, insert, delete on table public.fm_expense_tags to authenticated;

-- Профили: свой — читать и менять, чужие — только участникам своей семьи.
drop policy if exists "fm_profiles_select" on public.fm_profiles;
create policy "fm_profiles_select"
  on public.fm_profiles for select
  to authenticated
  using (user_id = (select auth.uid()) or public.fm_can_view_profile(user_id));

drop policy if exists "fm_profiles_insert" on public.fm_profiles;
create policy "fm_profiles_insert"
  on public.fm_profiles for insert
  to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists "fm_profiles_update" on public.fm_profiles;
create policy "fm_profiles_update"
  on public.fm_profiles for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- Семьи: видят участники, название меняет только владелец.
drop policy if exists "fm_families_select" on public.fm_families;
create policy "fm_families_select"
  on public.fm_families for select
  to authenticated
  using (public.fm_is_member(id, (select auth.uid())));

drop policy if exists "fm_families_update" on public.fm_families;
create policy "fm_families_update"
  on public.fm_families for update
  to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

-- Участники: только чтение (изменения — через RPC).
drop policy if exists "fm_members_select" on public.fm_members;
create policy "fm_members_select"
  on public.fm_members for select
  to authenticated
  using (public.fm_is_member(family_id, (select auth.uid())));

-- Категории.
drop policy if exists "fm_categories_select" on public.fm_categories;
create policy "fm_categories_select"
  on public.fm_categories for select
  to authenticated
  using (public.fm_is_member(family_id, (select auth.uid())));

drop policy if exists "fm_categories_insert" on public.fm_categories;
create policy "fm_categories_insert"
  on public.fm_categories for insert
  to authenticated
  with check (public.fm_is_member(family_id, (select auth.uid())));

drop policy if exists "fm_categories_update" on public.fm_categories;
create policy "fm_categories_update"
  on public.fm_categories for update
  to authenticated
  using (public.fm_is_member(family_id, (select auth.uid())))
  with check (public.fm_is_member(family_id, (select auth.uid())));

drop policy if exists "fm_categories_delete" on public.fm_categories;
create policy "fm_categories_delete"
  on public.fm_categories for delete
  to authenticated
  using (public.fm_is_member(family_id, (select auth.uid())));

-- Теги.
drop policy if exists "fm_tags_select" on public.fm_tags;
create policy "fm_tags_select"
  on public.fm_tags for select
  to authenticated
  using (public.fm_is_member(family_id, (select auth.uid())));

drop policy if exists "fm_tags_insert" on public.fm_tags;
create policy "fm_tags_insert"
  on public.fm_tags for insert
  to authenticated
  with check (public.fm_is_member(family_id, (select auth.uid())));

drop policy if exists "fm_tags_update" on public.fm_tags;
create policy "fm_tags_update"
  on public.fm_tags for update
  to authenticated
  using (public.fm_is_member(family_id, (select auth.uid())))
  with check (public.fm_is_member(family_id, (select auth.uid())));

drop policy if exists "fm_tags_delete" on public.fm_tags;
create policy "fm_tags_delete"
  on public.fm_tags for delete
  to authenticated
  using (public.fm_is_member(family_id, (select auth.uid())));

-- Расходы.
drop policy if exists "fm_expenses_select" on public.fm_expenses;
create policy "fm_expenses_select"
  on public.fm_expenses for select
  to authenticated
  using (public.fm_is_member(family_id, (select auth.uid())));

drop policy if exists "fm_expenses_insert" on public.fm_expenses;
create policy "fm_expenses_insert"
  on public.fm_expenses for insert
  to authenticated
  with check (
    public.fm_is_member(family_id, (select auth.uid()))
    and created_by = (select auth.uid())
    and public.fm_expense_payload_valid(family_id, category_id, user_id)
  );

drop policy if exists "fm_expenses_update" on public.fm_expenses;
create policy "fm_expenses_update"
  on public.fm_expenses for update
  to authenticated
  using (public.fm_is_member(family_id, (select auth.uid())))
  with check (
    public.fm_is_member(family_id, (select auth.uid()))
    and public.fm_expense_payload_valid(family_id, category_id, user_id)
  );

drop policy if exists "fm_expenses_delete" on public.fm_expenses;
create policy "fm_expenses_delete"
  on public.fm_expenses for delete
  to authenticated
  using (public.fm_is_member(family_id, (select auth.uid())));

-- Теги расходов.
drop policy if exists "fm_expense_tags_select" on public.fm_expense_tags;
create policy "fm_expense_tags_select"
  on public.fm_expense_tags for select
  to authenticated
  using (public.fm_can_access_expense(expense_id));

drop policy if exists "fm_expense_tags_insert" on public.fm_expense_tags;
create policy "fm_expense_tags_insert"
  on public.fm_expense_tags for insert
  to authenticated
  with check (
    public.fm_can_access_expense(expense_id)
    and public.fm_expense_tag_valid(expense_id, tag_id)
  );

drop policy if exists "fm_expense_tags_delete" on public.fm_expense_tags;
create policy "fm_expense_tags_delete"
  on public.fm_expense_tags for delete
  to authenticated
  using (public.fm_can_access_expense(expense_id));

-- ---------------------------------------------------------------------------
-- Права на функции
-- ---------------------------------------------------------------------------

revoke all on function public.fm_is_member(uuid, uuid) from public, anon;
revoke all on function public.fm_shares_family(uuid) from public, anon;
revoke all on function public.fm_can_view_profile(uuid) from public, anon;
revoke all on function public.fm_can_access_expense(uuid) from public, anon;
revoke all on function public.fm_expense_tag_valid(uuid, uuid) from public, anon;
revoke all on function public.fm_expense_payload_valid(uuid, uuid, uuid) from public, anon;
revoke all on function public.fm_generate_invite_code() from public, anon, authenticated;
revoke all on function public.fm_generate_unique_invite_code() from public, anon, authenticated;
revoke all on function public.fm_ensure_profile_row(uuid) from public, anon, authenticated;
revoke all on function public.fm_ensure_profile() from public, anon;
revoke all on function public.fm_create_family(text) from public, anon;
revoke all on function public.fm_join_family(text) from public, anon;
revoke all on function public.fm_leave_family(uuid) from public, anon;
revoke all on function public.fm_remove_member(uuid, uuid) from public, anon;
revoke all on function public.fm_regenerate_invite_code(uuid) from public, anon;
revoke all on function public.fm_handle_new_user() from public, anon, authenticated;
revoke all on function public.fm_expenses_before_update() from public, anon, authenticated;

grant execute on function public.fm_is_member(uuid, uuid) to authenticated;
grant execute on function public.fm_shares_family(uuid) to authenticated;
grant execute on function public.fm_can_view_profile(uuid) to authenticated;
grant execute on function public.fm_can_access_expense(uuid) to authenticated;
grant execute on function public.fm_expense_tag_valid(uuid, uuid) to authenticated;
grant execute on function public.fm_expense_payload_valid(uuid, uuid, uuid) to authenticated;
grant execute on function public.fm_ensure_profile() to authenticated;
grant execute on function public.fm_create_family(text) to authenticated;
grant execute on function public.fm_join_family(text) to authenticated;
grant execute on function public.fm_leave_family(uuid) to authenticated;
grant execute on function public.fm_remove_member(uuid, uuid) to authenticated;
grant execute on function public.fm_regenerate_invite_code(uuid) to authenticated;
