import { supabase } from '../lib/supabase';
import type {
  BankTransaction,
  BankTransactionType,
  DailyExpense,
  FixedExpense,
  FixedExpensePayment,
  PaymentMethod,
} from '../types/finance';

export interface FinanceDataset {
  fixedExpenses: FixedExpense[];
  fixedPayments: FixedExpensePayment[];
  dailyExpenses: DailyExpense[];
  bankTransactions: BankTransaction[];
}

export interface FixedExpenseInput {
  name: string;
  category: string;
  estimated_amount: number;
  due_day: number;
}

export interface DailyExpenseInput {
  amount: number;
  category: string;
  description: string;
  expense_date: string;
  payment_method: PaymentMethod;
}

export interface BankTransactionInput {
  type: BankTransactionType;
  category: string;
  concept: string;
  amount: number;
  transaction_date: string;
}

export interface MarkFixedPaidInput {
  fixedExpense: FixedExpense;
  year: number;
  month: number;
  paid_amount: number;
  paid_date: string;
}

export interface BankStatementImportItem {
  type: BankTransactionType;
  category: string;
  concept: string;
  amount: number;
  transaction_date: string;
  registerAsDailyExpense: boolean;
}

export interface BankStatementImportResult {
  bankTransactions: BankTransaction[];
  dailyExpenses: DailyExpense[];
}

export interface FinanceRepository {
  fetchAll(userId: string): Promise<FinanceDataset>;
  createFixedExpense(userId: string, input: FixedExpenseInput): Promise<FixedExpense>;
  updateFixedExpense(userId: string, id: string, input: FixedExpenseInput): Promise<FixedExpense>;
  deleteFixedExpense(userId: string, id: string): Promise<void>;
  markFixedExpensePaid(
    userId: string,
    input: MarkFixedPaidInput
  ): Promise<{ payment: FixedExpensePayment; bankTransaction: BankTransaction }>;
  unmarkFixedExpensePaid(userId: string, payment: FixedExpensePayment): Promise<void>;
  createDailyExpense(
    userId: string,
    input: DailyExpenseInput
  ): Promise<{ expense: DailyExpense; bankTransaction: BankTransaction | null }>;
  updateDailyExpense(
    userId: string,
    existing: DailyExpense,
    input: DailyExpenseInput
  ): Promise<{
    expense: DailyExpense;
    bankTransaction: BankTransaction | null;
    deletedBankTransactionId: string | null;
  }>;
  deleteDailyExpense(userId: string, existing: DailyExpense): Promise<void>;
  createBankTransaction(userId: string, input: BankTransactionInput): Promise<BankTransaction>;
  updateBankTransaction(
    userId: string,
    id: string,
    input: BankTransactionInput
  ): Promise<BankTransaction>;
  importBankStatement(
    userId: string,
    items: BankStatementImportItem[]
  ): Promise<BankStatementImportResult>;
  deleteBankTransaction(userId: string, id: string): Promise<void>;
}

const LOCAL_STORAGE_KEY = 'casafinanzas_local_db_v1';

function makeId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `id_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function loadLocalDB(): FinanceDataset {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) {
      return { fixedExpenses: [], fixedPayments: [], dailyExpenses: [], bankTransactions: [] };
    }
    const parsed = JSON.parse(raw) as Partial<FinanceDataset>;
    return {
      fixedExpenses: parsed.fixedExpenses ?? [],
      fixedPayments: parsed.fixedPayments ?? [],
      dailyExpenses: parsed.dailyExpenses ?? [],
      bankTransactions: parsed.bankTransactions ?? [],
    };
  } catch {
    return { fixedExpenses: [], fixedPayments: [], dailyExpenses: [], bankTransactions: [] };
  }
}

function saveLocalDB(data: FinanceDataset): void {
  localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(data));
}

export const localFinanceRepository: FinanceRepository = {
  async fetchAll() {
    return loadLocalDB();
  },

  async createFixedExpense(userId, input) {
    const db = loadLocalDB();
    const now = new Date().toISOString();
    const item: FixedExpense = {
      id: makeId(),
      user_id: userId,
      name: input.name.trim(),
      category: input.category,
      estimated_amount: Math.round(input.estimated_amount),
      due_day: input.due_day,
      active: true,
      created_at: now,
      updated_at: now,
    };
    db.fixedExpenses.push(item);
    saveLocalDB(db);
    return item;
  },

  async updateFixedExpense(_userId, id, input) {
    const db = loadLocalDB();
    const idx = db.fixedExpenses.findIndex((f) => f.id === id);
    if (idx === -1) throw new Error('Gasto fijo no encontrado');
    const updated: FixedExpense = {
      ...db.fixedExpenses[idx],
      name: input.name.trim(),
      category: input.category,
      estimated_amount: Math.round(input.estimated_amount),
      due_day: input.due_day,
      updated_at: new Date().toISOString(),
    };
    db.fixedExpenses[idx] = updated;
    saveLocalDB(db);
    return updated;
  },

  async deleteFixedExpense(_userId, id) {
    const db = loadLocalDB();
    db.fixedExpenses = db.fixedExpenses.filter((f) => f.id !== id);
    db.fixedPayments = db.fixedPayments.filter((p) => p.fixed_expense_id !== id);
    saveLocalDB(db);
  },

  async markFixedExpensePaid(userId, { fixedExpense, year, month, paid_amount, paid_date }) {
    const db = loadLocalDB();
    const now = new Date().toISOString();

    const bankTx: BankTransaction = {
      id: makeId(),
      user_id: userId,
      type: 'expense',
      category: fixedExpense.category,
      concept: `Gasto fijo: ${fixedExpense.name}`,
      amount: Math.round(paid_amount),
      transaction_date: paid_date,
      source_type: 'fixed_expense',
      source_id: fixedExpense.id,
      created_at: now,
      updated_at: now,
    };

    const existingIdx = db.fixedPayments.findIndex(
      (p) => p.fixed_expense_id === fixedExpense.id && p.year === year && p.month === month
    );
    if (existingIdx !== -1) {
      const oldTxId = db.fixedPayments[existingIdx].bank_transaction_id;
      if (oldTxId) {
        db.bankTransactions = db.bankTransactions.filter((t) => t.id !== oldTxId);
      }
      db.fixedPayments.splice(existingIdx, 1);
    }

    const payment: FixedExpensePayment = {
      id: makeId(),
      user_id: userId,
      fixed_expense_id: fixedExpense.id,
      year,
      month,
      status: 'paid',
      paid_amount: Math.round(paid_amount),
      paid_date,
      bank_transaction_id: bankTx.id,
      created_at: now,
    };

    db.bankTransactions.push(bankTx);
    db.fixedPayments.push(payment);
    saveLocalDB(db);
    return { payment, bankTransaction: bankTx };
  },

  async unmarkFixedExpensePaid(_userId, payment) {
    const db = loadLocalDB();
    db.fixedPayments = db.fixedPayments.filter((p) => p.id !== payment.id);
    if (payment.bank_transaction_id) {
      db.bankTransactions = db.bankTransactions.filter((t) => t.id !== payment.bank_transaction_id);
    }
    saveLocalDB(db);
  },

  async createDailyExpense(userId, input) {
    const db = loadLocalDB();
    const now = new Date().toISOString();
    const expenseId = makeId();

    let bankTx: BankTransaction | null = null;
    if (input.payment_method === 'bank') {
      bankTx = {
        id: makeId(),
        user_id: userId,
        type: 'expense',
        category: input.category,
        concept: input.description.trim(),
        amount: Math.round(input.amount),
        transaction_date: input.expense_date,
        source_type: 'daily_expense',
        source_id: expenseId,
        created_at: now,
        updated_at: now,
      };
      db.bankTransactions.push(bankTx);
    }

    const expense: DailyExpense = {
      id: expenseId,
      user_id: userId,
      amount: Math.round(input.amount),
      category: input.category,
      description: input.description.trim(),
      expense_date: input.expense_date,
      payment_method: input.payment_method,
      bank_transaction_id: bankTx ? bankTx.id : null,
      created_at: now,
      updated_at: now,
    };

    db.dailyExpenses.push(expense);
    saveLocalDB(db);
    return { expense, bankTransaction: bankTx };
  },

  async updateDailyExpense(userId, existing, input) {
    const db = loadLocalDB();
    const now = new Date().toISOString();
    const idx = db.dailyExpenses.findIndex((d) => d.id === existing.id);
    if (idx === -1) throw new Error('Gasto diario no encontrado');

    let bankTx: BankTransaction | null = null;
    let deletedBankTransactionId: string | null = null;

    if (input.payment_method === 'bank') {
      if (existing.bank_transaction_id) {
        const txIdx = db.bankTransactions.findIndex((t) => t.id === existing.bank_transaction_id);
        if (txIdx !== -1) {
          bankTx = {
            ...db.bankTransactions[txIdx],
            category: input.category,
            concept: input.description.trim(),
            amount: Math.round(input.amount),
            transaction_date: input.expense_date,
            updated_at: now,
          };
          db.bankTransactions[txIdx] = bankTx;
        }
      }
      if (!bankTx) {
        bankTx = {
          id: makeId(),
          user_id: userId,
          type: 'expense',
          category: input.category,
          concept: input.description.trim(),
          amount: Math.round(input.amount),
          transaction_date: input.expense_date,
          source_type: 'daily_expense',
          source_id: existing.id,
          created_at: now,
          updated_at: now,
        };
        db.bankTransactions.push(bankTx);
      }
    } else if (existing.bank_transaction_id) {
      deletedBankTransactionId = existing.bank_transaction_id;
      db.bankTransactions = db.bankTransactions.filter((t) => t.id !== existing.bank_transaction_id);
    }

    const updated: DailyExpense = {
      ...existing,
      amount: Math.round(input.amount),
      category: input.category,
      description: input.description.trim(),
      expense_date: input.expense_date,
      payment_method: input.payment_method,
      bank_transaction_id: bankTx ? bankTx.id : null,
      updated_at: now,
    };

    db.dailyExpenses[idx] = updated;
    saveLocalDB(db);
    return { expense: updated, bankTransaction: bankTx, deletedBankTransactionId };
  },

  async deleteDailyExpense(_userId, existing) {
    const db = loadLocalDB();
    db.dailyExpenses = db.dailyExpenses.filter((d) => d.id !== existing.id);
    if (existing.bank_transaction_id) {
      db.bankTransactions = db.bankTransactions.filter((t) => t.id !== existing.bank_transaction_id);
    }
    saveLocalDB(db);
  },

  async createBankTransaction(userId, input) {
    const db = loadLocalDB();
    const now = new Date().toISOString();
    const tx: BankTransaction = {
      id: makeId(),
      user_id: userId,
      type: input.type,
      category: input.category,
      concept: input.concept.trim(),
      amount: Math.round(input.amount),
      transaction_date: input.transaction_date,
      source_type: 'manual',
      source_id: null,
      created_at: now,
      updated_at: now,
    };
    db.bankTransactions.push(tx);
    saveLocalDB(db);
    return tx;
  },

  async updateBankTransaction(_userId, id, input) {
    const db = loadLocalDB();
    const idx = db.bankTransactions.findIndex((t) => t.id === id);
    if (idx === -1) throw new Error('Movimiento bancario no encontrado');
    const updated: BankTransaction = {
      ...db.bankTransactions[idx],
      type: input.type,
      category: input.category,
      concept: input.concept.trim(),
      amount: Math.round(input.amount),
      transaction_date: input.transaction_date,
      updated_at: new Date().toISOString(),
    };
    db.bankTransactions[idx] = updated;
    saveLocalDB(db);
    return updated;
  },

  async importBankStatement(userId, items) {
    const db = loadLocalDB();
    const now = new Date().toISOString();
    const createdBank: BankTransaction[] = [];
    const createdDaily: DailyExpense[] = [];

    for (const item of items) {
      const asDaily = item.type === 'expense' && item.registerAsDailyExpense;
      const dailyId = asDaily ? makeId() : null;
      const txId = makeId();

      const tx: BankTransaction = {
        id: txId,
        user_id: userId,
        type: item.type,
        category: item.category,
        concept: item.concept.trim(),
        amount: Math.round(item.amount),
        transaction_date: item.transaction_date,
        source_type: asDaily ? 'daily_expense' : 'manual',
        source_id: dailyId,
        created_at: now,
        updated_at: now,
      };
      db.bankTransactions.push(tx);
      createdBank.push(tx);

      if (asDaily && dailyId) {
        const daily: DailyExpense = {
          id: dailyId,
          user_id: userId,
          amount: Math.round(item.amount),
          category: item.category,
          description: item.concept.trim(),
          expense_date: item.transaction_date,
          payment_method: 'bank',
          bank_transaction_id: txId,
          created_at: now,
          updated_at: now,
        };
        db.dailyExpenses.push(daily);
        createdDaily.push(daily);
      }
    }

    saveLocalDB(db);
    return { bankTransactions: createdBank, dailyExpenses: createdDaily };
  },

  async deleteBankTransaction(_userId, id) {
    const db = loadLocalDB();
    db.bankTransactions = db.bankTransactions.filter((t) => t.id !== id);
    // Desvincular referencias si existieran
    db.dailyExpenses = db.dailyExpenses.map((d) =>
      d.bank_transaction_id === id ? { ...d, bank_transaction_id: null } : d
    );
    db.fixedPayments = db.fixedPayments.map((p) =>
      p.bank_transaction_id === id ? { ...p, bank_transaction_id: null } : p
    );
    saveLocalDB(db);
  },
};

function requireSupabase() {
  if (!supabase) {
    throw new Error('Supabase no está configurado en las variables de entorno.');
  }
  return supabase;
}

export const supabaseFinanceRepository: FinanceRepository = {
  async fetchAll() {
    const client = requireSupabase();
    const [fixedRes, paymentsRes, dailyRes, bankRes] = await Promise.all([
      client.from('fixed_expenses').select('*').order('due_day', { ascending: true }),
      client.from('fixed_expense_payments').select('*').order('paid_date', { ascending: false }),
      client
        .from('daily_expenses')
        .select('*')
        .order('expense_date', { ascending: false })
        .order('created_at', { ascending: false }),
      client
        .from('bank_transactions')
        .select('*')
        .order('transaction_date', { ascending: true })
        .order('created_at', { ascending: true }),
    ]);

    if (fixedRes.error) throw fixedRes.error;
    if (paymentsRes.error) throw paymentsRes.error;
    if (dailyRes.error) throw dailyRes.error;
    if (bankRes.error) throw bankRes.error;

    return {
      fixedExpenses: (fixedRes.data ?? []).map((r) => ({
        ...r,
        estimated_amount: Number(r.estimated_amount),
        due_day: Number(r.due_day),
      })) as FixedExpense[],
      fixedPayments: (paymentsRes.data ?? []).map((r) => ({
        ...r,
        year: Number(r.year),
        month: Number(r.month),
        paid_amount: Number(r.paid_amount),
      })) as FixedExpensePayment[],
      dailyExpenses: (dailyRes.data ?? []).map((r) => ({
        ...r,
        amount: Number(r.amount),
      })) as DailyExpense[],
      bankTransactions: (bankRes.data ?? []).map((r) => ({
        ...r,
        amount: Number(r.amount),
      })) as BankTransaction[],
    };
  },

  async createFixedExpense(userId, input) {
    const client = requireSupabase();
    const { data, error } = await client
      .from('fixed_expenses')
      .insert({
        user_id: userId,
        name: input.name.trim(),
        category: input.category,
        estimated_amount: Math.round(input.estimated_amount),
        due_day: input.due_day,
        active: true,
      })
      .select()
      .single();

    if (error) throw error;
    return {
      ...data,
      estimated_amount: Number(data.estimated_amount),
      due_day: Number(data.due_day),
    } as FixedExpense;
  },

  async updateFixedExpense(_userId, id, input) {
    const client = requireSupabase();
    const { data, error } = await client
      .from('fixed_expenses')
      .update({
        name: input.name.trim(),
        category: input.category,
        estimated_amount: Math.round(input.estimated_amount),
        due_day: input.due_day,
      })
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;
    return {
      ...data,
      estimated_amount: Number(data.estimated_amount),
      due_day: Number(data.due_day),
    } as FixedExpense;
  },

  async deleteFixedExpense(_userId, id) {
    const client = requireSupabase();
    const { error } = await client.from('fixed_expenses').delete().eq('id', id);
    if (error) throw error;
  },

  async markFixedExpensePaid(userId, { fixedExpense, year, month, paid_amount, paid_date }) {
    const client = requireSupabase();

    // 1. Registrar egreso en cuenta bancaria
    const { data: txData, error: txError } = await client
      .from('bank_transactions')
      .insert({
        user_id: userId,
        type: 'expense',
        category: fixedExpense.category,
        concept: `Gasto fijo: ${fixedExpense.name}`,
        amount: Math.round(paid_amount),
        transaction_date: paid_date,
        source_type: 'fixed_expense',
        source_id: fixedExpense.id,
      })
      .select()
      .single();

    if (txError) throw txError;

    // 2. Registrar/actualizar el pago mensual
    const { data: payData, error: payError } = await client
      .from('fixed_expense_payments')
      .upsert(
        {
          user_id: userId,
          fixed_expense_id: fixedExpense.id,
          year,
          month,
          status: 'paid',
          paid_amount: Math.round(paid_amount),
          paid_date,
          bank_transaction_id: txData.id,
        },
        { onConflict: 'user_id,fixed_expense_id,year,month' }
      )
      .select()
      .single();

    if (payError) throw payError;

    return {
      payment: {
        ...payData,
        year: Number(payData.year),
        month: Number(payData.month),
        paid_amount: Number(payData.paid_amount),
      } as FixedExpensePayment,
      bankTransaction: {
        ...txData,
        amount: Number(txData.amount),
      } as BankTransaction,
    };
  },

  async unmarkFixedExpensePaid(_userId, payment) {
    const client = requireSupabase();
    const { error } = await client.from('fixed_expense_payments').delete().eq('id', payment.id);
    if (error) throw error;

    if (payment.bank_transaction_id) {
      await client.from('bank_transactions').delete().eq('id', payment.bank_transaction_id);
    }
  },

  async createDailyExpense(userId, input) {
    const client = requireSupabase();
    let bankTx: BankTransaction | null = null;

    if (input.payment_method === 'bank') {
      const { data: txData, error: txError } = await client
        .from('bank_transactions')
        .insert({
          user_id: userId,
          type: 'expense',
          category: input.category,
          concept: input.description.trim(),
          amount: Math.round(input.amount),
          transaction_date: input.expense_date,
          source_type: 'daily_expense',
        })
        .select()
        .single();
      if (txError) throw txError;
      bankTx = { ...txData, amount: Number(txData.amount) } as BankTransaction;
    }

    const { data, error } = await client
      .from('daily_expenses')
      .insert({
        user_id: userId,
        amount: Math.round(input.amount),
        category: input.category,
        description: input.description.trim(),
        expense_date: input.expense_date,
        payment_method: input.payment_method,
        bank_transaction_id: bankTx ? bankTx.id : null,
      })
      .select()
      .single();

    if (error) throw error;
    return {
      expense: { ...data, amount: Number(data.amount) } as DailyExpense,
      bankTransaction: bankTx,
    };
  },

  async updateDailyExpense(userId, existing, input) {
    const client = requireSupabase();
    let bankTx: BankTransaction | null = null;
    let deletedBankTransactionId: string | null = null;

    if (input.payment_method === 'bank') {
      if (existing.bank_transaction_id) {
        const { data: txData, error: txError } = await client
          .from('bank_transactions')
          .update({
            category: input.category,
            concept: input.description.trim(),
            amount: Math.round(input.amount),
            transaction_date: input.expense_date,
          })
          .eq('id', existing.bank_transaction_id)
          .select()
          .single();
        if (!txError && txData) {
          bankTx = { ...txData, amount: Number(txData.amount) } as BankTransaction;
        }
      }
      if (!bankTx) {
        const { data: txData, error: txError } = await client
          .from('bank_transactions')
          .insert({
            user_id: userId,
            type: 'expense',
            category: input.category,
            concept: input.description.trim(),
            amount: Math.round(input.amount),
            transaction_date: input.expense_date,
            source_type: 'daily_expense',
            source_id: existing.id,
          })
          .select()
          .single();
        if (txError) throw txError;
        bankTx = { ...txData, amount: Number(txData.amount) } as BankTransaction;
      }
    } else if (existing.bank_transaction_id) {
      deletedBankTransactionId = existing.bank_transaction_id;
      await client.from('bank_transactions').delete().eq('id', existing.bank_transaction_id);
    }

    const { data, error } = await client
      .from('daily_expenses')
      .update({
        amount: Math.round(input.amount),
        category: input.category,
        description: input.description.trim(),
        expense_date: input.expense_date,
        payment_method: input.payment_method,
        bank_transaction_id: bankTx ? bankTx.id : null,
      })
      .eq('id', existing.id)
      .select()
      .single();

    if (error) throw error;
    return {
      expense: { ...data, amount: Number(data.amount) } as DailyExpense,
      bankTransaction: bankTx,
      deletedBankTransactionId,
    };
  },

  async deleteDailyExpense(_userId, existing) {
    const client = requireSupabase();
    const { error } = await client.from('daily_expenses').delete().eq('id', existing.id);
    if (error) throw error;

    if (existing.bank_transaction_id) {
      await client.from('bank_transactions').delete().eq('id', existing.bank_transaction_id);
    }
  },

  async createBankTransaction(userId, input) {
    const client = requireSupabase();
    const { data, error } = await client
      .from('bank_transactions')
      .insert({
        user_id: userId,
        type: input.type,
        category: input.category,
        concept: input.concept.trim(),
        amount: Math.round(input.amount),
        transaction_date: input.transaction_date,
        source_type: 'manual',
      })
      .select()
      .single();

    if (error) throw error;
    return { ...data, amount: Number(data.amount) } as BankTransaction;
  },

  async updateBankTransaction(_userId, id, input) {
    const client = requireSupabase();
    const { data, error } = await client
      .from('bank_transactions')
      .update({
        type: input.type,
        category: input.category,
        concept: input.concept.trim(),
        amount: Math.round(input.amount),
        transaction_date: input.transaction_date,
      })
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;
    return { ...data, amount: Number(data.amount) } as BankTransaction;
  },

  async importBankStatement(userId, items) {
    if (items.length === 0) {
      return { bankTransactions: [], dailyExpenses: [] };
    }
    const client = requireSupabase();

    const bankPayload = items.map((item) => ({
      user_id: userId,
      type: item.type,
      category: item.category,
      concept: item.concept.trim(),
      amount: Math.round(item.amount),
      transaction_date: item.transaction_date,
      source_type:
        item.type === 'expense' && item.registerAsDailyExpense ? 'daily_expense' : 'manual',
    }));

    const { data: insertedBank, error: bankError } = await client
      .from('bank_transactions')
      .insert(bankPayload)
      .select();

    if (bankError) throw bankError;

    const createdBank = (insertedBank ?? []).map((r) => ({
      ...r,
      amount: Number(r.amount),
    })) as BankTransaction[];

    const dailyPayload: Array<{
      user_id: string;
      amount: number;
      category: string;
      description: string;
      expense_date: string;
      payment_method: 'bank';
      bank_transaction_id: string;
    }> = [];

    items.forEach((item, idx) => {
      const bankTx = createdBank[idx];
      if (bankTx && item.type === 'expense' && item.registerAsDailyExpense) {
        dailyPayload.push({
          user_id: userId,
          amount: Math.round(item.amount),
          category: item.category,
          description: item.concept.trim(),
          expense_date: item.transaction_date,
          payment_method: 'bank',
          bank_transaction_id: bankTx.id,
        });
      }
    });

    let createdDaily: DailyExpense[] = [];
    if (dailyPayload.length > 0) {
      const { data: insertedDaily, error: dailyError } = await client
        .from('daily_expenses')
        .insert(dailyPayload)
        .select();

      if (dailyError) throw dailyError;
      createdDaily = (insertedDaily ?? []).map((r) => ({
        ...r,
        amount: Number(r.amount),
      })) as DailyExpense[];
    }

    return { bankTransactions: createdBank, dailyExpenses: createdDaily };
  },

  async deleteBankTransaction(_userId, id) {
    const client = requireSupabase();
    const { error } = await client.from('bank_transactions').delete().eq('id', id);
    if (error) throw error;
  },
};
