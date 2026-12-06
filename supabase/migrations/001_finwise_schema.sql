-- FinWise initial schema. Apply this file in Supabase SQL Editor or with `supabase db push`.
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'FinWise user',
  monthly_income numeric(14,2) not null default 0 check (monthly_income >= 0),
  savings_target_pct numeric(5,2) not null default 20 check (savings_target_pct between 0 and 100),
  currency text not null default 'INR',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'display_name', split_part(new.email, '@', 1)))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute procedure public.handle_new_user();

create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  type text not null check (type in ('income','expense')),
  amount numeric(14,2) not null check (amount > 0),
  category text not null default 'Other',
  description text not null default '',
  transaction_date date not null default current_date,
  created_at timestamptz not null default now()
);
create index if not exists transactions_owner_date_idx on public.transactions(user_id, transaction_date desc);

create table if not exists public.budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  category text not null default 'Overall',
  limit_amount numeric(14,2) not null check (limit_amount > 0),
  period_start date not null,
  created_at timestamptz not null default now(),
  unique(user_id, period_start, category)
);

create table if not exists public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 100),
  target_amount numeric(14,2) not null check (target_amount > 0),
  current_amount numeric(14,2) not null default 0 check (current_amount >= 0),
  target_date date not null,
  priority text not null default 'medium' check (priority in ('low','medium','high')),
  status text not null default 'active' check (status in ('active','completed','paused')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.goal_contributions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  goal_id uuid not null references public.goals(id) on delete cascade,
  amount numeric(14,2) not null check (amount > 0),
  contribution_date date not null default current_date,
  note text not null default '',
  created_at timestamptz not null default now()
);

create or replace function public.apply_goal_contribution()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  update public.goals
  set current_amount = current_amount + new.amount,
      status = case when current_amount + new.amount >= target_amount then 'completed' else status end,
      updated_at = now()
  where id = new.goal_id and user_id = new.user_id;
  if not found then raise exception 'Goal not found for this user'; end if;
  return new;
end;
$$;
drop trigger if exists on_goal_contribution_created on public.goal_contributions;
create trigger on_goal_contribution_created after insert on public.goal_contributions
for each row execute procedure public.apply_goal_contribution();

create table if not exists public.challenge_catalog (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text not null,
  duration_days integer not null check (duration_days > 0),
  rule_type text not null default 'manual_checkin',
  rule_value numeric(14,2) not null default 0,
  reward_badge text not null default '✦',
  sort_order integer not null default 0,
  active boolean not null default true
);

insert into public.challenge_catalog(title,description,duration_days,rule_type,rule_value,reward_badge,sort_order)
select * from (values
 ('No-spend weekend','Choose one weekend day to avoid non-essential purchases and reflect on what you learned.',2,'manual_checkin',0,'🌱',1),
 ('Mindful meals','Plan meals ahead and track food spending for one week.',7,'category_budget',0,'🥗',2),
 ('Small change, big goal','Make a small, intentional contribution towards one of your active savings goals.',14,'goal_contribution',0,'🎯',3),
 ('Subscription check-up','Review recurring subscriptions and decide which ones still add value.',5,'manual_checkin',0,'🔎',4)
) as v(title,description,duration_days,rule_type,rule_value,reward_badge,sort_order)
where not exists (select 1 from public.challenge_catalog);

create table if not exists public.user_challenges (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  challenge_id uuid not null references public.challenge_catalog(id),
  start_date date not null default current_date,
  progress integer not null default 0 check (progress between 0 and 100),
  status text not null default 'active' check (status in ('active','completed','left')),
  created_at timestamptz not null default now(),
  unique(user_id, challenge_id)
);

create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('user','assistant')),
  content text not null check (char_length(content) <= 3000),
  created_at timestamptz not null default now()
);
create index if not exists chat_messages_owner_date_idx on public.chat_messages(user_id,created_at desc);

-- Enable RLS and keep all personal records private to their authenticated owner.
alter table public.profiles enable row level security;
alter table public.transactions enable row level security;
alter table public.budgets enable row level security;
alter table public.goals enable row level security;
alter table public.goal_contributions enable row level security;
alter table public.challenge_catalog enable row level security;
alter table public.user_challenges enable row level security;
alter table public.chat_messages enable row level security;

create policy "profile owner can read" on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy "profile owner can update" on public.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy "profile owner can insert" on public.profiles for insert to authenticated with check (id = (select auth.uid()));

create policy "transactions owner all" on public.transactions for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "budgets owner all" on public.budgets for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "goals owner all" on public.goals for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "contributions owner all" on public.goal_contributions for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "challenge catalog readable" on public.challenge_catalog for select to authenticated using (active = true);
create policy "user challenges owner all" on public.user_challenges for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "chat owner all" on public.chat_messages for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

grant usage on schema public to authenticated;
grant select, insert, update, delete on public.profiles, public.transactions, public.budgets, public.goals, public.goal_contributions, public.user_challenges, public.chat_messages to authenticated;
grant select on public.challenge_catalog to authenticated;
