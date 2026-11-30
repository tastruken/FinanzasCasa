-- ============================================================================
-- CasaFinanzas — Esquema SQL para Supabase (PostgreSQL + RLS)
-- Moneda: CLP (enteros bigint sin decimales)
-- Fechas: DATE (YYYY-MM-DD) sincronizado en frontend con America/Santiago
-- ============================================================================

create extension if not exists "pgcrypto";

-- Función auxiliar para actualizar updated_at automáticamente
create or replace function public.handle_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ============================================================================
-- 1. TABLA: bank_transactions (Libro mayor de cuenta bancaria)
-- ============================================================================
create table if not exists public.bank_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  type text not null check (type in ('income', 'expense')),
  category text not null,
  concept text not null,
  amount bigint not null check (amount > 0),
  transaction_date date not null,
  source_type text not null default 'manual' check (source_type in ('manual', 'fixed_expense', 'daily_expense')),
  source_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_bank_transactions_user_date
  on public.bank_transactions (user_id, transaction_date desc, created_at desc);

create index if not exists idx_bank_transactions_user_type
  on public.bank_transactions (user_id, type);

drop trigger if exists set_bank_transactions_updated_at on public.bank_transactions;
create trigger set_bank_transactions_updated_at
  before update on public.bank_transactions
  for each row execute function public.handle_updated_at();

-- ============================================================================
-- 2. TABLA: fixed_expenses (Plantillas de gastos fijos mensuales)
-- ============================================================================
create table if not exists public.fixed_expenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  category text not null,
  estimated_amount bigint not null check (estimated_amount >= 0),
  due_day smallint not null check (due_day >= 1 and due_day <= 31),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_fixed_expenses_user_due
  on public.fixed_expenses (user_id, due_day asc);

drop trigger if exists set_fixed_expenses_updated_at on public.fixed_expenses;
create trigger set_fixed_expenses_updated_at
  before update on public.fixed_expenses
  for each row execute function public.handle_updated_at();

-- ============================================================================
-- 3. TABLA: fixed_expense_payments (Pagos mensuales por gasto fijo)
-- ============================================================================
create table if not exists public.fixed_expense_payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  fixed_expense_id uuid not null references public.fixed_expenses(id) on delete cascade,
  year smallint not null check (year >= 2000 and year <= 2100),
  month smallint not null check (month >= 1 and month <= 12),
  status text not null default 'paid' check (status in ('pending', 'paid')),
  paid_amount bigint not null check (paid_amount >= 0),
  paid_date date not null,
  bank_transaction_id uuid references public.bank_transactions(id) on delete set null,
  notes text,
  created_at timestamptz not null default now(),
  constraint uq_fixed_expense_payment_period unique (user_id, fixed_expense_id, year, month)
);

create index if not exists idx_fixed_payments_user_period
  on public.fixed_expense_payments (user_id, year, month);

create index if not exists idx_fixed_payments_user_paid_date
  on public.fixed_expense_payments (user_id, paid_date desc);

create index if not exists idx_fixed_payments_expense_id
  on public.fixed_expense_payments (fixed_expense_id);

create index if not exists idx_fixed_payments_bank_tx_id
  on public.fixed_expense_payments (bank_transaction_id);

-- ============================================================================
-- 4. TABLA: daily_expenses (Historial de gastos variables diarios)
-- ============================================================================
create table if not exists public.daily_expenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  amount bigint not null check (amount > 0),
  category text not null,
  description text not null,
  expense_date date not null,
  payment_method text not null check (payment_method in ('bank', 'cash', 'credit_card')),
  bank_transaction_id uuid references public.bank_transactions(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_daily_expenses_user_date
  on public.daily_expenses (user_id, expense_date desc, created_at desc);

create index if not exists idx_daily_expenses_user_category
  on public.daily_expenses (user_id, category);

create index if not exists idx_daily_expenses_bank_tx_id
  on public.daily_expenses (bank_transaction_id);

drop trigger if exists set_daily_expenses_updated_at on public.daily_expenses;
create trigger set_daily_expenses_updated_at
  before update on public.daily_expenses
  for each row execute function public.handle_updated_at();

-- ============================================================================
-- 5. ROW LEVEL SECURITY (RLS) — Aislamiento estricto por usuario
-- ============================================================================
alter table public.bank_transactions enable row level security;
alter table public.fixed_expenses enable row level security;
alter table public.fixed_expense_payments enable row level security;
alter table public.daily_expenses enable row level security;

-- Defensa en profundidad: revocar privilegios directos del rol anónimo
revoke all on table
  public.bank_transactions,
  public.fixed_expenses,
  public.fixed_expense_payments,
  public.daily_expenses
from anon;

-- Políticas para bank_transactions
create policy "bank_transactions_select_own"
  on public.bank_transactions for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "bank_transactions_insert_own"
  on public.bank_transactions for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "bank_transactions_update_own"
  on public.bank_transactions for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "bank_transactions_delete_own"
  on public.bank_transactions for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- Políticas para fixed_expenses
create policy "fixed_expenses_select_own"
  on public.fixed_expenses for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "fixed_expenses_insert_own"
  on public.fixed_expenses for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "fixed_expenses_update_own"
  on public.fixed_expenses for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "fixed_expenses_delete_own"
  on public.fixed_expenses for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- Políticas para fixed_expense_payments
create policy "fixed_expense_payments_select_own"
  on public.fixed_expense_payments for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "fixed_expense_payments_insert_own"
  on public.fixed_expense_payments for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "fixed_expense_payments_update_own"
  on public.fixed_expense_payments for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "fixed_expense_payments_delete_own"
  on public.fixed_expense_payments for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- Políticas para daily_expenses
create policy "daily_expenses_select_own"
  on public.daily_expenses for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "daily_expenses_insert_own"
  on public.daily_expenses for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "daily_expenses_update_own"
  on public.daily_expenses for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "daily_expenses_delete_own"
  on public.daily_expenses for delete
  to authenticated
  using ((select auth.uid()) = user_id);
