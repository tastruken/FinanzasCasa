import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  computeDueStatus,
  formatYearMonthLabel,
  getTodayChile,
  isDateInYearMonth,
  isSameYearMonth,
  parseISODateParts,
  shiftYearMonth,
  toISODate,
  type ChileToday,
} from '../lib/dates';
import {
  localFinanceRepository,
  supabaseFinanceRepository,
  type BankStatementImportItem,
  type BankTransactionInput,
  type DailyExpenseInput,
  type FixedExpenseInput,
  type MarkFixedPaidInput,
} from '../services/financeRepository';
import type {
  BankTransaction,
  BankTransactionWithBalance,
  DailyExpense,
  FixedExpense,
  FixedExpensePayment,
  MonthlyFixedInstance,
  YearMonth,
} from '../types/finance';
import { useAuth } from './AuthContext';

export interface MonthlyKPIs {
  currentBankBalance: number;
  totalSpentMonth: number;
  fixedPaidMonth: number;
  fixedPendingMonth: number;
  dailySpentMonth: number;
  incomeMonth: number;
  netBalanceMonth: number;
}

interface ToastMessage {
  id: number;
  text: string;
  tone: 'neutral' | 'success' | 'error';
}

interface FinanceContextValue {
  today: ChileToday;
  selectedYM: YearMonth;
  isViewingCurrentMonth: boolean;
  setSelectedYM: (ym: YearMonth) => void;
  goToToday: () => void;
  goToPrevMonth: () => void;
  goToNextMonth: () => void;

  loading: boolean;
  error: string | null;

  fixedExpenses: FixedExpense[];
  fixedPayments: FixedExpensePayment[];
  dailyExpenses: DailyExpense[];
  bankTransactions: BankTransaction[];

  monthlyFixedInstances: MonthlyFixedInstance[];
  monthlyDailyExpenses: DailyExpense[];
  bankLedgerWithBalance: BankTransactionWithBalance[];
  monthlyBankTransactions: BankTransactionWithBalance[];
  kpis: MonthlyKPIs;
  isEmptyWorkspace: boolean;

  refresh: () => Promise<void>;

  addFixedExpense: (input: FixedExpenseInput) => Promise<void>;
  editFixedExpense: (id: string, input: FixedExpenseInput) => Promise<void>;
  removeFixedExpense: (id: string) => Promise<void>;
  payFixedExpense: (input: MarkFixedPaidInput) => Promise<void>;
  undoFixedPayment: (payment: FixedExpensePayment) => Promise<void>;

  addDailyExpense: (input: DailyExpenseInput) => Promise<void>;
  editDailyExpense: (existing: DailyExpense, input: DailyExpenseInput) => Promise<void>;
  removeDailyExpense: (existing: DailyExpense) => Promise<void>;

  addBankTransaction: (input: BankTransactionInput) => Promise<void>;
  editBankTransaction: (id: string, input: BankTransactionInput) => Promise<void>;
  importStatement: (items: BankStatementImportItem[]) => Promise<void>;
  removeBankTransaction: (id: string) => Promise<void>;

  toast: ToastMessage | null;
  showToast: (text: string, tone?: 'neutral' | 'success' | 'error') => void;
}

const FinanceContext = createContext<FinanceContextValue | null>(null);

export const FinanceProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const [today] = useState<ChileToday>(() => getTodayChile());
  const [selectedYM, setSelectedYM] = useState<YearMonth>(() => ({
    year: today.year,
    month: today.month,
  }));

  const [fixedExpenses, setFixedExpenses] = useState<FixedExpense[]>([]);
  const [fixedPayments, setFixedPayments] = useState<FixedExpensePayment[]>([]);
  const [dailyExpenses, setDailyExpenses] = useState<DailyExpense[]>([]);
  const [bankTransactions, setBankTransactions] = useState<BankTransaction[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const repo = useMemo(
    () => (user?.mode === 'supabase' ? supabaseFinanceRepository : localFinanceRepository),
    [user?.mode]
  );

  const showToast = useCallback((text: string, tone: 'neutral' | 'success' | 'error' = 'neutral') => {
    const id = Date.now();
    setToast({ id, text, tone });
    window.setTimeout(() => {
      setToast((curr) => (curr?.id === id ? null : curr));
    }, 3400);
  }, []);

  const refresh = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const data = await repo.fetchAll(user.id);
      setFixedExpenses(data.fixedExpenses);
      setFixedPayments(data.fixedPayments);
      setDailyExpenses(data.dailyExpenses);
      setBankTransactions(data.bankTransactions);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error al cargar datos financieros';
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, [repo, user]);

  useEffect(() => {
    if (user) {
      refresh();
    } else {
      setFixedExpenses([]);
      setFixedPayments([]);
      setDailyExpenses([]);
      setBankTransactions([]);
      setLoading(false);
    }
  }, [user, refresh]);

  const isViewingCurrentMonth = isSameYearMonth(selectedYM, {
    year: today.year,
    month: today.month,
  });

  const goToToday = useCallback(() => {
    setSelectedYM({ year: today.year, month: today.month });
  }, [today.year, today.month]);

  const goToPrevMonth = useCallback(() => {
    setSelectedYM((prev) => shiftYearMonth(prev, -1));
  }, []);

  const goToNextMonth = useCallback(() => {
    setSelectedYM((prev) => shiftYearMonth(prev, 1));
  }, []);

  // Libro mayor bancario ordenado cronológicamente con saldo acumulado real tras cada movimiento
  const bankLedgerWithBalance = useMemo<BankTransactionWithBalance[]>(() => {
    const sorted = [...bankTransactions].sort((a, b) => {
      const dateCmp = a.transaction_date.localeCompare(b.transaction_date);
      if (dateCmp !== 0) return dateCmp;
      return a.created_at.localeCompare(b.created_at);
    });

    let running = 0;
    return sorted.map((tx) => {
      running += tx.type === 'income' ? tx.amount : -tx.amount;
      return { ...tx, runningBalance: running };
    });
  }, [bankTransactions]);

  const currentBankBalance = useMemo(() => {
    if (bankLedgerWithBalance.length === 0) return 0;
    return bankLedgerWithBalance[bankLedgerWithBalance.length - 1].runningBalance;
  }, [bankLedgerWithBalance]);

  const monthlyBankTransactions = useMemo(
    () => bankLedgerWithBalance.filter((t) => isDateInYearMonth(t.transaction_date, selectedYM)),
    [bankLedgerWithBalance, selectedYM]
  );

  // Instancias de gastos fijos para el mes seleccionado
  const monthlyFixedInstances = useMemo<MonthlyFixedInstance[]>(() => {
    return fixedExpenses
      .filter((f) => f.active)
      .sort((a, b) => a.due_day - b.due_day)
      .map((template) => {
        const payment =
          fixedPayments.find(
            (p) =>
              p.fixed_expense_id === template.id &&
              p.year === selectedYM.year &&
              p.month === selectedYM.month &&
              p.status === 'paid'
          ) ?? null;

        const isPaid = Boolean(payment);
        const effectiveDueDate = toISODate(selectedYM.year, selectedYM.month, template.due_day);
        const dueStatus = computeDueStatus(
          selectedYM.year,
          selectedYM.month,
          template.due_day,
          isPaid,
          today
        );

        return {
          template,
          payment,
          isPaid,
          effectiveDueDate,
          dueStatus,
        };
      });
  }, [fixedExpenses, fixedPayments, selectedYM, today]);

  // Gastos diarios del mes seleccionado
  const monthlyDailyExpenses = useMemo(
    () =>
      dailyExpenses
        .filter((d) => isDateInYearMonth(d.expense_date, selectedYM))
        .sort((a, b) => {
          const dateCmp = b.expense_date.localeCompare(a.expense_date);
          if (dateCmp !== 0) return dateCmp;
          return b.created_at.localeCompare(a.created_at);
        }),
    [dailyExpenses, selectedYM]
  );

  // KPIs del mes seleccionado
  const kpis = useMemo<MonthlyKPIs>(() => {
    const fixedPaidMonth = monthlyFixedInstances.reduce(
      (sum, inst) => sum + (inst.payment ? inst.payment.paid_amount : 0),
      0
    );
    const fixedPendingMonth = monthlyFixedInstances.reduce(
      (sum, inst) => sum + (!inst.isPaid ? inst.template.estimated_amount : 0),
      0
    );
    const dailySpentMonth = monthlyDailyExpenses.reduce((sum, d) => sum + d.amount, 0);
    const totalSpentMonth = fixedPaidMonth + dailySpentMonth;
    const incomeMonth = monthlyBankTransactions
      .filter((t) => t.type === 'income')
      .reduce((sum, t) => sum + t.amount, 0);
    const netBalanceMonth = incomeMonth - totalSpentMonth;

    return {
      currentBankBalance,
      totalSpentMonth,
      fixedPaidMonth,
      fixedPendingMonth,
      dailySpentMonth,
      incomeMonth,
      netBalanceMonth,
    };
  }, [currentBankBalance, monthlyFixedInstances, monthlyDailyExpenses, monthlyBankTransactions]);

  const isEmptyWorkspace =
    !loading &&
    fixedExpenses.length === 0 &&
    dailyExpenses.length === 0 &&
    bankTransactions.length === 0;

  // Acciones CRUD
  const addFixedExpense = useCallback(
    async (input: FixedExpenseInput) => {
      if (!user) return;
      const created = await repo.createFixedExpense(user.id, input);
      setFixedExpenses((prev) => [...prev, created]);
      showToast(`Gasto fijo "${created.name}" creado`, 'success');
    },
    [repo, user, showToast]
  );

  const editFixedExpense = useCallback(
    async (id: string, input: FixedExpenseInput) => {
      if (!user) return;
      const updated = await repo.updateFixedExpense(user.id, id, input);
      setFixedExpenses((prev) => prev.map((f) => (f.id === id ? updated : f)));
      showToast('Gasto fijo actualizado', 'success');
    },
    [repo, user, showToast]
  );

  const removeFixedExpense = useCallback(
    async (id: string) => {
      if (!user) return;
      await repo.deleteFixedExpense(user.id, id);
      setFixedExpenses((prev) => prev.filter((f) => f.id !== id));
      setFixedPayments((prev) => prev.filter((p) => p.fixed_expense_id !== id));
      showToast('Plantilla de gasto fijo eliminada', 'neutral');
    },
    [repo, user, showToast]
  );

  const payFixedExpense = useCallback(
    async (input: MarkFixedPaidInput) => {
      if (!user) return;
      const { payment, bankTransaction } = await repo.markFixedExpensePaid(user.id, input);
      setFixedPayments((prev) => [
        ...prev.filter(
          (p) =>
            !(
              p.fixed_expense_id === payment.fixed_expense_id &&
              p.year === payment.year &&
              p.month === payment.month
            )
        ),
        payment,
      ]);
      setBankTransactions((prev) => [...prev, bankTransaction]);
      showToast(`Pago de "${input.fixedExpense.name}" registrado en banco`, 'success');
    },
    [repo, user, showToast]
  );

  const undoFixedPayment = useCallback(
    async (payment: FixedExpensePayment) => {
      if (!user) return;
      await repo.unmarkFixedExpensePaid(user.id, payment);
      setFixedPayments((prev) => prev.filter((p) => p.id !== payment.id));
      if (payment.bank_transaction_id) {
        setBankTransactions((prev) => prev.filter((t) => t.id !== payment.bank_transaction_id));
      }
      showToast('Pago revertido a pendiente', 'neutral');
    },
    [repo, user, showToast]
  );

  const syncSelectedMonthToDate = useCallback(
    (isoDate: string): string | null => {
      if (!isDateInYearMonth(isoDate, selectedYM)) {
        const { year, month } = parseISODateParts(isoDate);
        const nextYM = { year, month };
        setSelectedYM(nextYM);
        return formatYearMonthLabel(nextYM);
      }
      return null;
    },
    [selectedYM]
  );

  const addDailyExpense = useCallback(
    async (input: DailyExpenseInput) => {
      if (!user) return;
      const { expense, bankTransaction } = await repo.createDailyExpense(user.id, input);
      setDailyExpenses((prev) => [expense, ...prev]);
      if (bankTransaction) {
        setBankTransactions((prev) => [...prev, bankTransaction]);
      }
      const switchedLabel = syncSelectedMonthToDate(input.expense_date);
      showToast(
        switchedLabel ? `Gasto guardado en ${switchedLabel}` : 'Gasto diario guardado',
        'success'
      );
    },
    [repo, user, showToast, syncSelectedMonthToDate]
  );

  const editDailyExpense = useCallback(
    async (existing: DailyExpense, input: DailyExpenseInput) => {
      if (!user) return;
      const { expense, bankTransaction, deletedBankTransactionId } = await repo.updateDailyExpense(
        user.id,
        existing,
        input
      );
      setDailyExpenses((prev) => prev.map((d) => (d.id === expense.id ? expense : d)));
      setBankTransactions((prev) => {
        let next = prev;
        if (deletedBankTransactionId) {
          next = next.filter((t) => t.id !== deletedBankTransactionId);
        }
        if (bankTransaction) {
          const exists = next.some((t) => t.id === bankTransaction.id);
          next = exists
            ? next.map((t) => (t.id === bankTransaction.id ? bankTransaction : t))
            : [...next, bankTransaction];
        }
        return next;
      });
      const switchedLabel = syncSelectedMonthToDate(input.expense_date);
      showToast(
        switchedLabel ? `Gasto actualizado y movido a ${switchedLabel}` : 'Gasto diario actualizado',
        'success'
      );
    },
    [repo, user, showToast, syncSelectedMonthToDate]
  );

  const removeDailyExpense = useCallback(
    async (existing: DailyExpense) => {
      if (!user) return;
      await repo.deleteDailyExpense(user.id, existing);
      setDailyExpenses((prev) => prev.filter((d) => d.id !== existing.id));
      if (existing.bank_transaction_id) {
        setBankTransactions((prev) => prev.filter((t) => t.id !== existing.bank_transaction_id));
      }
      showToast('Gasto eliminado', 'neutral');
    },
    [repo, user, showToast]
  );

  const addBankTransaction = useCallback(
    async (input: BankTransactionInput) => {
      if (!user) return;
      const tx = await repo.createBankTransaction(user.id, input);
      setBankTransactions((prev) => [...prev, tx]);
      const switchedLabel = syncSelectedMonthToDate(input.transaction_date);
      const base =
        input.type === 'income' ? 'Ingreso bancario registrado' : 'Egreso bancario registrado';
      showToast(switchedLabel ? `${base} en ${switchedLabel}` : base, 'success');
    },
    [repo, user, showToast, syncSelectedMonthToDate]
  );

  const editBankTransaction = useCallback(
    async (id: string, input: BankTransactionInput) => {
      if (!user) return;
      const updated = await repo.updateBankTransaction(user.id, id, input);
      setBankTransactions((prev) => prev.map((t) => (t.id === id ? updated : t)));
      const switchedLabel = syncSelectedMonthToDate(input.transaction_date);
      showToast(
        switchedLabel
          ? `Movimiento actualizado y movido a ${switchedLabel}`
          : 'Movimiento bancario actualizado',
        'success'
      );
    },
    [repo, user, showToast, syncSelectedMonthToDate]
  );

  const importStatement = useCallback(
    async (items: BankStatementImportItem[]) => {
      if (!user || items.length === 0) return;
      const { bankTransactions: newBank, dailyExpenses: newDaily } =
        await repo.importBankStatement(user.id, items);
      setBankTransactions((prev) => [...prev, ...newBank]);
      if (newDaily.length > 0) {
        setDailyExpenses((prev) => [...newDaily, ...prev]);
      }
      showToast(
        `${newBank.length} ${newBank.length === 1 ? 'movimiento importado' : 'movimientos importados'} desde cartola`,
        'success'
      );
    },
    [repo, user, showToast]
  );

  const removeBankTransaction = useCallback(
    async (id: string) => {
      if (!user) return;
      await repo.deleteBankTransaction(user.id, id);
      setBankTransactions((prev) => prev.filter((t) => t.id !== id));
      showToast('Movimiento bancario eliminado', 'neutral');
    },
    [repo, user, showToast]
  );

  return (
    <FinanceContext.Provider
      value={{
        today,
        selectedYM,
        isViewingCurrentMonth,
        setSelectedYM,
        goToToday,
        goToPrevMonth,
        goToNextMonth,
        loading,
        error,
        fixedExpenses,
        fixedPayments,
        dailyExpenses,
        bankTransactions,
        monthlyFixedInstances,
        monthlyDailyExpenses,
        bankLedgerWithBalance,
        monthlyBankTransactions,
        kpis,
        isEmptyWorkspace,
        refresh,
        addFixedExpense,
        editFixedExpense,
        removeFixedExpense,
        payFixedExpense,
        undoFixedPayment,
        addDailyExpense,
        editDailyExpense,
        removeDailyExpense,
        addBankTransaction,
        editBankTransaction,
        importStatement,
        removeBankTransaction,
        toast,
        showToast,
      }}
    >
      {children}
    </FinanceContext.Provider>
  );
};

export function useFinance() {
  const ctx = useContext(FinanceContext);
  if (!ctx) throw new Error('useFinance debe usarse dentro de FinanceProvider');
  return ctx;
}
