export type NavSection = 'dashboard' | 'fixed' | 'daily' | 'bank';

export type PaymentMethod = 'bank' | 'cash' | 'credit_card';

export type BankTransactionType = 'income' | 'expense';

export type BankTransactionSource = 'manual' | 'fixed_expense' | 'daily_expense';

export const DAILY_CATEGORIES = [
  'Supermercado',
  'Almacén',
  'Feria',
  'Comida/Delivery',
  'Transporte/Bencina',
  'Mascota',
  'Hogar',
  'Salud',
  'Ocio',
  'Otros',
] as const;

export type DailyCategory = (typeof DAILY_CATEGORIES)[number];

export const FIXED_CATEGORIES = [
  'Vivienda',
  'Servicios Básicos',
  'Conectividad',
  'Suscripciones',
  'Educación',
  'Seguros',
  'Otros Fijos',
] as const;

export type FixedCategory = (typeof FIXED_CATEGORIES)[number];

export const INCOME_CATEGORIES = [
  'Sueldo',
  'Proyectos/Honorarios',
  'Transferencias recibidas',
  'Otros ingresos',
] as const;

export const MANUAL_BANK_EXPENSE_CATEGORIES = [
  'Transferencia saliente',
  'Pago Tarjeta de Crédito',
  'Ahorro / Inversión',
  'Comisión bancaria',
  'Otros egresos',
] as const;

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  bank: 'Cuenta Bancaria / Débito',
  cash: 'Efectivo',
  credit_card: 'Tarjeta de Crédito',
};

export interface FixedExpense {
  id: string;
  user_id: string;
  name: string;
  category: string;
  estimated_amount: number;
  due_day: number;
  active: boolean;
  created_at: string;
  updated_at: string;
}

export interface FixedExpensePayment {
  id: string;
  user_id: string;
  fixed_expense_id: string;
  year: number;
  month: number; // 1-12
  status: 'pending' | 'paid';
  paid_amount: number;
  paid_date: string; // YYYY-MM-DD
  bank_transaction_id: string | null;
  notes?: string | null;
  created_at: string;
}

export interface DailyExpense {
  id: string;
  user_id: string;
  amount: number;
  category: string;
  description: string;
  expense_date: string; // YYYY-MM-DD
  payment_method: PaymentMethod;
  bank_transaction_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface BankTransaction {
  id: string;
  user_id: string;
  type: BankTransactionType;
  category: string;
  concept: string;
  amount: number;
  transaction_date: string; // YYYY-MM-DD
  source_type: BankTransactionSource;
  source_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface BankTransactionWithBalance extends BankTransaction {
  runningBalance: number;
}

export type DueStatusKind = 'paid' | 'overdue' | 'due_today' | 'upcoming' | 'future_month';

export interface DueStatus {
  kind: DueStatusKind;
  label: string;
  daysDiff: number;
}

export interface MonthlyFixedInstance {
  template: FixedExpense;
  payment: FixedExpensePayment | null;
  isPaid: boolean;
  effectiveDueDate: string; // YYYY-MM-DD clamped to month length
  dueStatus: DueStatus;
}

export interface YearMonth {
  year: number;
  month: number; // 1-12
}
