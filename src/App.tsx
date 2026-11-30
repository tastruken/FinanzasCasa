import React, { useState } from 'react';
import { AuthScreen } from './components/auth/AuthScreen';
import { BankLedgerView } from './components/bank/BankLedgerView';
import { QuickExpenseModal } from './components/common/QuickExpenseModal';
import { DashboardView } from './components/dashboard/DashboardView';
import { DailyExpensesView } from './components/daily/DailyExpensesView';
import { FixedExpensesView } from './components/fixed/FixedExpensesView';
import { AppLayout } from './components/layout/AppLayout';
import { AuthProvider, useAuth } from './context/AuthContext';
import { FinanceProvider } from './context/FinanceContext';
import type { DailyExpense, NavSection } from './types/finance';

const AuthenticatedApp: React.FC = () => {
  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [quickExpenseOpen, setQuickExpenseOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<DailyExpense | null>(null);

  const openNewExpense = () => {
    setEditingExpense(null);
    setQuickExpenseOpen(true);
  };

  const openEditExpense = (expense: DailyExpense) => {
    setEditingExpense(expense);
    setQuickExpenseOpen(true);
  };

  return (
    <FinanceProvider>
      <AppLayout
        activeSection={activeSection}
        onChangeSection={setActiveSection}
        onOpenQuickExpense={openNewExpense}
      >
        {activeSection === 'dashboard' && (
          <DashboardView
            onOpenQuickExpense={openNewExpense}
            onNavigate={setActiveSection}
          />
        )}
        {activeSection === 'fixed' && <FixedExpensesView />}
        {activeSection === 'daily' && (
          <DailyExpensesView
            onOpenNewExpense={openNewExpense}
            onEditExpense={openEditExpense}
          />
        )}
        {activeSection === 'bank' && <BankLedgerView />}
      </AppLayout>

      <QuickExpenseModal
        open={quickExpenseOpen}
        editingExpense={editingExpense}
        onClose={() => {
          setQuickExpenseOpen(false);
          setEditingExpense(null);
        }}
      />
    </FinanceProvider>
  );
};

const RootRouter: React.FC = () => {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 rounded-full border-2 border-[#030303] border-t-transparent animate-spin" />
          <p className="text-xs font-medium text-neutral-500">Cargando CasaFinanzas...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthScreen />;
  }

  return <AuthenticatedApp />;
};

export function App() {
  return (
    <AuthProvider>
      <RootRouter />
    </AuthProvider>
  );
}

export default App;
