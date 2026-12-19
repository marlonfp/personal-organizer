import { useEffect, useState, useMemo, useCallback, useRef } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import type { FinancialSettings, FinancialTransaction, CashflowMonth } from '../types';
import {
  Plus, Trash2, Edit, X,
  RotateCcw,
  CheckCircle2, Settings, Save
} from 'lucide-react';
import { parseISO, addMonths } from 'date-fns';
import { DatePicker } from '../components/DatePicker';
import { Modal } from '../components/Modal';
import { FormField } from '../components/FormField';
import { FormSection, FormGrid, FormActions } from '../components/FormSection';
import { formatDateYMD, formatDateDMY, formatDateDM, formatMonthYear, formatMonthShortYear } from '../utils/dateUtils';

const TRANSACTION_CATEGORIES = [
  'Moradia', 'Alimentação', 'Transporte', 'Saúde', 'Educação',
  'Lazer', 'Investimentos', 'Comissão Drakkar', 'SaaS', 'Outros'
];

function Badge({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  const baseClasses = 'inline-flex items-center px-2 py-0.5 rounded text-xs font-medium border';
  const statusColors: Record<string, string> = {
    entrada: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
    saida: 'bg-rose-500/10 text-rose-400 border-rose-500/20',
    recorrente: 'bg-blue-500/10 text-blue-400 border-blue-500/20',
    nao_recorrente: 'bg-amber-500/10 text-amber-400 border-amber-500/20',
    pago: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
    pendente: 'bg-amber-500/10 text-amber-400 border-amber-500/20',
  };

  const key = typeof children === 'string' ? children.toLowerCase().replace(' ', '_') : '';
  return (
    <span className={`${baseClasses} ${statusColors[key] || 'bg-zinc-800/50 text-zinc-400 border-zinc-700/50'} ${className}`}>
      {children}
    </span>
  );
}

// Cashflow Matrix Hook
function useCashflowMatrix(
  transactions: FinancialTransaction[],
  settings: FinancialSettings | null,
  selectedYear: number | null,
  viewProjected: boolean,
  isHydrated: boolean
) {
  return useMemo(() => {
    // Use fixed year 2024 for SSR to avoid hydration mismatch
    // Only use real current year after hydration
    const year = isHydrated && selectedYear ? selectedYear : 2024;
    const initialBalance = settings?.initial_balance || 0;
    // Use UTC dates to avoid hydration mismatch between server (UTC) and client (local timezone)
    const yearStart = new Date(Date.UTC(year, 0, 1, 0, 0, 0, 0));
    const yearEnd = new Date(Date.UTC(year, 11, 31, 23, 59, 59, 999));
    const initialDate = settings?.initial_balance_date ? parseISO(settings.initial_balance_date) : yearStart;

    // Filter transactions for the selected year

    const relevantTransactions = transactions.filter(t => {
      const dueDate = parseISO(t.due_date);
      if (dueDate < yearStart || dueDate > yearEnd) return false;
      if (!viewProjected && !t.is_paid) return false;
      return true;
    });

    // Group by month
    const months: CashflowMonth[] = [];
    let carryoverBalance = initialBalance;

    // Check if initial date is before the year
    const initialMonth = initialDate.getUTCMonth();
    const initialYear = initialDate.getUTCFullYear();

    for (let month = 0; month < 12; month++) {
      const monthStart = new Date(Date.UTC(year, month, 1, 0, 0, 0, 0));
      const monthEnd = new Date(Date.UTC(year, month + 1, 0, 23, 59, 59, 999));

      // If initial date is in this month or later, use carryover
      // Otherwise, this month is before initial date
      const isInitialMonthOrLater = year > initialYear || (year === initialYear && month >= initialMonth);

      if (!isInitialMonthOrLater && month === 0) {
        // Before initial date, balance is 0 or initial balance
        carryoverBalance = 0;
      }

      const monthTransactions = relevantTransactions.filter(t => {
        const dueDate = parseISO(t.due_date);
        return dueDate >= monthStart && dueDate <= monthEnd;
      });

      const entries = monthTransactions
        .filter(t => t.type === 'entrada')
        .reduce((sum, t) => sum + t.amount, 0);

      const recurringExits = monthTransactions
        .filter(t => t.type === 'saida' && t.is_recurring)
        .reduce((sum, t) => sum + t.amount, 0);

      const nonRecurringExits = monthTransactions
        .filter(t => t.type === 'saida' && !t.is_recurring)
        .reduce((sum, t) => sum + t.amount, 0);

      const monthlyResult = entries - recurringExits - nonRecurringExits;
      const finalBalance = carryoverBalance + monthlyResult;

      months.push({
        month,
        year: year,
        initial_balance: carryoverBalance,
        entries,
        recurring_exits: recurringExits,
        non_recurring_exits: nonRecurringExits,
        monthly_result: monthlyResult,
        final_balance: finalBalance,
      });

      carryoverBalance = finalBalance;
    }

    // Use fixed format for initial_balance_date to avoid timezone issues with format()
    const initialBalanceDateStr = settings?.initial_balance_date || `${year}-01-01`;

    return {
      months,
      initial_balance: initialBalance,
      initial_balance_date: initialBalanceDateStr,
    };
  }, [transactions, settings, selectedYear, viewProjected, isHydrated]);
}

interface TransactionFormData {
  description: string;
  type: 'entrada' | 'saida';
  category: string;
  amount: string;
  due_date: string;
  is_recurring: boolean;
  recurrence_months: string;
  [key: string]: unknown;
}

interface SettingsFormData {
  initial_balance: string;
  initial_balance_date: string;
  [key: string]: unknown;
}

// Memoized initial data to prevent new object references on each render
const TRANSACTION_INITIAL_DATA: TransactionFormData = {
  description: '',
  type: 'saida',
  category: 'Outros',
  amount: '',
  due_date: '2024-01-01',
  is_recurring: false,
  recurrence_months: '12',
};

const SETTINGS_INITIAL_DATA: SettingsFormData = {
  initial_balance: '0',
  initial_balance_date: '2024-01-01',
};

export function Financeiro() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [settings, setSettings] = useState<FinancialSettings | null>(null);
  const [transactions, setTransactions] = useState<FinancialTransaction[]>([]);
  const [selectedYear, setSelectedYear] = useState<number | null>(null);
  const [viewProjected, setViewProjected] = useState(true);
  const [selectedMonth, setSelectedMonth] = useState<number | null>(null);
  const [transactionModal, setTransactionModal] = useState<FinancialTransaction | null>(null);
  const [isTransactionModalOpen, setIsTransactionModalOpen] = useState(false);
  const [settingsModal, setSettingsModal] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<{ type: string; id: string; name: string; groupId?: string } | null>(null);
  const [recurrenceGroupDelete, setRecurrenceGroupDelete] = useState<string | null>(null);
  const [isHydrated, setIsHydrated] = useState(false);
  const [selectedTransactionIds, setSelectedTransactionIds] = useState<Set<string>>(new Set());

  // Inline form persistence state - avoids custom hook hook-order issues
  const [transactionFormData, setTransactionFormData] = useState<TransactionFormData>(TRANSACTION_INITIAL_DATA);
  const [settingsFormData, setSettingsFormData] = useState<SettingsFormData>(SETTINGS_INITIAL_DATA);

  const transactionStorageKey = 'form:financeiro:transaction';
  const settingsStorageKey = 'form:financeiro:settings';
  const debounceRefs = useRef({ transaction: null as ReturnType<typeof setTimeout> | null, settings: null as ReturnType<typeof setTimeout> | null });
  const initializedRef = useRef({ transaction: false, settings: false });

  // Restore from sessionStorage after hydration
  useEffect(() => {
    if (initializedRef.current.transaction) return;
    initializedRef.current.transaction = true;
    try {
      const stored = sessionStorage.getItem(transactionStorageKey);
      if (stored) {
        const parsed = JSON.parse(stored);
        setTransactionFormData(prev => ({ ...prev, ...parsed }));
      }
    } catch {}
  }, []);

  useEffect(() => {
    if (initializedRef.current.settings) return;
    initializedRef.current.settings = true;
    try {
      const stored = sessionStorage.getItem(settingsStorageKey);
      if (stored) {
        const parsed = JSON.parse(stored);
        setSettingsFormData(prev => ({ ...prev, ...parsed }));
      }
    } catch {}
  }, []);

  const updateTransactionField = useCallback((field: keyof TransactionFormData, value: unknown) => {
    setTransactionFormData(prev => {
      const next = { ...prev, [field]: value };
      if (debounceRefs.current.transaction) clearTimeout(debounceRefs.current.transaction);
      debounceRefs.current.transaction = setTimeout(() => {
        sessionStorage.setItem(transactionStorageKey, JSON.stringify(next));
      }, 300);
      return next;
    });
  }, []);

  const updateSettingsField = useCallback((field: keyof SettingsFormData, value: unknown) => {
    setSettingsFormData(prev => {
      const next = { ...prev, [field]: value };
      if (debounceRefs.current.settings) clearTimeout(debounceRefs.current.settings);
      debounceRefs.current.settings = setTimeout(() => {
        sessionStorage.setItem(settingsStorageKey, JSON.stringify(next));
      }, 300);
      return next;
    });
  }, []);

  const clearTransactionForm = useCallback(() => {
    if (debounceRefs.current.transaction) clearTimeout(debounceRefs.current.transaction);
    sessionStorage.removeItem(transactionStorageKey);
    setTransactionFormData(TRANSACTION_INITIAL_DATA);
  }, []);

  const clearSettingsForm = useCallback(() => {
    if (debounceRefs.current.settings) clearTimeout(debounceRefs.current.settings);
    sessionStorage.removeItem(settingsStorageKey);
    setSettingsFormData(SETTINGS_INITIAL_DATA);
  }, []);

  const resetTransactionForm = useCallback(() => {
    if (debounceRefs.current.transaction) clearTimeout(debounceRefs.current.transaction);
    sessionStorage.removeItem(transactionStorageKey);
    setTransactionFormData(TRANSACTION_INITIAL_DATA);
  }, []);

  useEffect(() => {
    setIsHydrated(true);
  }, []);

  useEffect(() => {
    if (!user) return;
    loadData();
  }, [user]);

  // Set correct year and update form initial dates on client mount
  useEffect(() => {
    if (!isHydrated) return;
    const today = new Date();
    setSelectedYear(today.getFullYear());
    const todayStr = formatDateYMD(today);
    updateTransactionField('due_date', todayStr);
    updateSettingsField('initial_balance_date', todayStr);
  }, [isHydrated]);

  const loadData = async () => {
    if (!user) return;
    setLoading(true);
    try {
      const userId = user.id;
      const [{ data: settingsData }, { data: transactionsData }] = await Promise.all([
        supabase.from('financial_settings').select('*').eq('user_id', userId).single(),
        supabase.from('financial_transactions').select('*').eq('user_id', userId).order('due_date', { ascending: true }),
      ]);

      setSettings(settingsData);
      setTransactions(transactionsData || []);
    } catch (error) {
      console.error('Error loading data:', error);
    } finally {
      setLoading(false);
    }
  };

  const cashflow = useCashflowMatrix(transactions, settings, selectedYear, viewProjected, isHydrated);

  // Hooks that must run before the loading return (Rules of Hooks)
  const [currentMonthIndex, setCurrentMonthIndex] = useState<number | null>(null);
  const [currentYear, setCurrentYear] = useState<number | null>(null);
  const [transactionFilters, setTransactionFilters] = useState<{
    search: string;
    type: 'all' | 'entrada' | 'saida';
    category: string;
    status: 'all' | 'pago' | 'pendente';
    month: number | 'all';
  }>({
    search: '',
    type: 'all',
    category: 'all',
    status: 'all',
    month: 'all',
  });

  // Update current month/year on client mount
  useEffect(() => {
    if (!isHydrated) return;
    const today = new Date();
    setCurrentMonthIndex(today.getMonth());
    setCurrentYear(today.getFullYear());
  }, [isHydrated]);

  const filteredTransactions = useMemo(() => {
    return transactions
      .filter(t => {
        if (transactionFilters.search) {
          const searchLower = transactionFilters.search.toLowerCase();
          if (!t.description.toLowerCase().includes(searchLower) &&
              !t.category.toLowerCase().includes(searchLower)) {
            return false;
          }
        }
        if (transactionFilters.type !== 'all' && t.type !== transactionFilters.type) return false;
        if (transactionFilters.category !== 'all' && t.category !== transactionFilters.category) return false;
        if (transactionFilters.status !== 'all') {
          if (transactionFilters.status === 'pago' && !t.is_paid) return false;
          if (transactionFilters.status === 'pendente' && t.is_paid) return false;
        }
        if (transactionFilters.month !== 'all') {
          const dueDate = parseISO(t.due_date);
          if (dueDate.getMonth() !== transactionFilters.month) return false;
        }
        return true;
      })
      .sort((a, b) => parseISO(b.due_date).getTime() - parseISO(a.due_date).getTime());
  }, [transactions, transactionFilters]);

  // Settings actions
  const handleSaveSettings = useCallback(async (data: { initial_balance: number; initial_balance_date: string }) => {
    if (!user) return;
    const { error } = await supabase.from('financial_settings').upsert({
      user_id: user.id,
      ...data,
    } as any);
    if (!error) { loadData(); setSettingsModal(false); clearSettingsForm(); }
  }, [user, loadData]);

  // Transaction actions
  const handleCreateTransaction = useCallback(async (data: Partial<FinancialTransaction>) => {
    if (!user) return;
    const { error } = await supabase.from('financial_transactions').insert({
      ...data,
      user_id: user.id,
      is_paid: false,
    } as any);
    if (!error) { loadData(); setTransactionModal(null); clearTransactionForm(); }
  }, [user, loadData]);

  const handleUpdateTransaction = useCallback(async (id: string, data: Partial<FinancialTransaction>) => {
    const { error } = await supabase.from('financial_transactions').update(data).eq('id', id);
    if (!error) loadData();
  }, [loadData]);

  const handleDeleteTransaction = useCallback(async (id: string, groupId?: string) => {
    if (groupId && recurrenceGroupDelete) {
      // Delete all future in group
      await supabase.from('financial_transactions').delete().eq('recurrence_group_id', groupId).gte('due_date', transactions.find(t => t.id === id)?.due_date || '');
    } else {
      await supabase.from('financial_transactions').delete().eq('id', id);
    }
    loadData();
    setConfirmDelete(null);
    setRecurrenceGroupDelete(null);
  }, [transactions, recurrenceGroupDelete, loadData]);

  const handleDeleteSelected = useCallback(async () => {
    if (selectedTransactionIds.size === 0) return;
    if (!user) return;

    const ids = Array.from(selectedTransactionIds);
    const { error } = await supabase
      .from('financial_transactions')
      .delete()
      .in('id', ids);

    if (!error) {
      loadData();
      setSelectedTransactionIds(new Set());
    }
  }, [selectedTransactionIds, user, loadData]);

  const handleTogglePaid = useCallback(async (transaction: FinancialTransaction) => {
    await supabase.from('financial_transactions').update({ is_paid: !transaction.is_paid }).eq('id', transaction.id);
    loadData();
  }, [loadData]);

  const handleCreateRecurring = useCallback(async (baseData: Partial<FinancialTransaction>, months: number) => {
    if (!user) return;
    const groupId = crypto.randomUUID();
    const startDate = parseISO(baseData.due_date || '');

    const inserts = Array.from({ length: months }, (_, i) => {
      const dueDate = addMonths(startDate, i);
      return {
        ...baseData,
        user_id: user.id,
        is_paid: false,
        recurrence_group_id: groupId,
        recurrence_months: months,
        due_date: formatDateYMD(dueDate),
      };
    });

    const { error } = await supabase.from('financial_transactions').insert(inserts as any);
    if (!error) { loadData(); setTransactionModal(null); clearTransactionForm(); }
  }, [user, loadData]);

  const monthlyTransactions = useMemo(() => {
    if (selectedMonth === null || selectedYear === null) return [];
    // Use UTC dates to avoid timezone issues
    const monthStart = new Date(Date.UTC(selectedYear, selectedMonth, 1, 0, 0, 0, 0));
    const monthEnd = new Date(Date.UTC(selectedYear, selectedMonth + 1, 0, 23, 59, 59, 999));
    return transactions.filter(t => {
      const dueDate = parseISO(t.due_date);
      return dueDate >= monthStart && dueDate <= monthEnd;
    });
  }, [transactions, selectedYear, selectedMonth]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <svg className="w-8 h-8 text-zinc-500 animate-spin" viewBox="0 0 24 24">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" fill="none" strokeDasharray="62.83" />
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
        </svg>
      </div>
    );
  }

  const currentMonthData = currentMonthIndex !== null ? cashflow.months[currentMonthIndex] : null;
  const projectedMonthData = cashflow.months.find((_, i) => i === cashflow.months.length - 1);

  // Handle opening transaction modal with existing data or new
  const openTransactionModal = useCallback((transaction?: FinancialTransaction | null) => {
    if (transaction) {
      // Editing existing transaction - reset form and populate
      resetTransactionForm();
      // Use updateMultiple to set all fields at once
      // Note: We need to use the hook's updateMultiple, but it's not exported directly
      // For now, set the state directly by updating each field
      Object.entries({
        description: transaction.description || '',
        type: transaction.type || 'saida',
        category: transaction.category || 'Outros',
        amount: transaction.amount?.toString() || '',
        due_date: transaction.due_date || '2024-01-01',
        is_recurring: transaction.is_recurring || false,
        recurrence_months: '12',
      }).forEach(([key, value]) => {
        updateTransactionField(key as keyof TransactionFormData, value);
      });
    } else {
      // New transaction - reset to defaults
      clearTransactionForm();
    }
    setTransactionModal(transaction || null);
    setIsTransactionModalOpen(true);
  }, [resetTransactionForm, updateTransactionField, clearTransactionForm]);

  const closeTransactionModal = useCallback(() => {
    setTransactionModal(null);
    setIsTransactionModalOpen(false);
    clearTransactionForm();
  }, [clearTransactionForm]);

  const handleTransactionSubmit = useCallback((e: React.FormEvent) => {
    e.preventDefault();
    const data = {
      description: transactionFormData.description,
      type: transactionFormData.type as 'entrada' | 'saida',
      category: transactionFormData.category,
      amount: parseFloat(transactionFormData.amount),
      due_date: transactionFormData.due_date,
      is_recurring: transactionFormData.is_recurring,
    };

    if (transactionFormData.is_recurring && !transactionModal?.id) {
      handleCreateRecurring(data, parseInt(transactionFormData.recurrence_months));
    } else {
      if (transactionModal?.id) {
        handleUpdateTransaction(transactionModal.id, data);
      } else {
        handleCreateTransaction(data);
      }
    }
    closeTransactionModal();
  }, [transactionFormData, transactionModal, handleCreateRecurring, handleUpdateTransaction, handleCreateTransaction, closeTransactionModal]);

  const handleSettingsSubmit = useCallback((e: React.FormEvent) => {
    e.preventDefault();
    handleSaveSettings({
      initial_balance: parseFloat(settingsFormData.initial_balance),
      initial_balance_date: settingsFormData.initial_balance_date,
    });
  }, [settingsFormData, handleSaveSettings]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <header className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-zinc-100">Financeiro Pessoal</h1>
          <p className="text-xs text-zinc-500 mt-0.5">Fluxo de caixa com carryover mensal</p>
        </div>
        <div className="flex items-center gap-2">
          <FormField
            label="Ano"
            type="select"
            value={selectedYear?.toString() || ''}
            onChange={(v: string) => { setSelectedYear(parseInt(v)); setSelectedMonth(null); }}
            options={Array.from({ length: 5 }, (_, i) => {
              const baseYear = isHydrated && currentYear ? currentYear : 2024;
              const y = baseYear - 1 + i;
              return { value: y.toString(), label: y.toString() };
            })}
            className="w-36"
            disabled={!isHydrated}
          />
          <label className="flex items-center gap-2 text-sm text-zinc-300">
            <input
              type="checkbox"
              checked={viewProjected}
              onChange={e => setViewProjected(e.target.checked)}
              className="w-4 h-4 rounded border-zinc-700 text-zinc-100 focus:ring-zinc-500 bg-zinc-900"
            />
            Visão Projetada
          </label>
          <button onClick={() => { setSettingsModal(true); }} className="btn-secondary gap-2">
            <Settings className="w-4 h-4" />
            Saldo Inicial
          </button>
          <button onClick={() => openTransactionModal(null)} className="btn-primary gap-2">
            <Plus className="w-4 h-4" />
            Novo Lançamento
          </button>
        </div>
      </header>

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="elevated">
          <p className="label">Saldo Inicial ({(() => {
            const d = parseISO(cashflow.initial_balance_date);
            return formatMonthShortYear(d);
          })()})</p>
          <p className="kpi-value mt-1 tabular-nums">{cashflow.initial_balance.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 0 })}</p>
        </div>
        <div className="elevated">
          <p className="label">Saldo Atual Realizado</p>
          <p className={`kpi-value mt-1 tabular-nums ${currentMonthData?.final_balance ?? 0 >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
            {(currentMonthData?.final_balance ?? 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 0 })}
          </p>
        </div>
        <div className="elevated">
          <p className="label">Saldo Projetado Fim do Ano</p>
          <p className={`kpi-value mt-1 tabular-nums ${projectedMonthData?.final_balance ?? 0 >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
            {(projectedMonthData?.final_balance ?? 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 0 })}
          </p>
        </div>
        <div className="elevated">
          <p className="label">Resultado do Mês Atual</p>
          <p className={`kpi-value mt-1 tabular-nums ${currentMonthData?.monthly_result ?? 0 >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
            {(currentMonthData?.monthly_result ?? 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 0 })}
          </p>
        </div>
      </div>

      {/* Cashflow Matrix Table */}
      <div className="elevated overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm" role="table">
            <thead>
              <tr className="border-b border-zinc-800 bg-zinc-900/50 sticky top-0">
                <th className="table-header w-48 font-medium text-zinc-100">Linha</th>
                {cashflow.months.map((m, i) => (
                  <th
                    key={i}
                    className={`table-header text-right tabular-nums cursor-pointer hover:bg-zinc-800/50 transition-colors ${selectedMonth === i ? 'bg-zinc-800/50 text-emerald-400' : 'text-zinc-400'}`}
                    onClick={() => setSelectedMonth(selectedMonth === i ? null : i)}
                    style={{ minWidth: '100px' }}
                  >
                    {(() => {
                      const months = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
                      return months[m.month];
                    })()}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {/* Saldo Inicial (Carryover) */}
              <tr className="border-t border-zinc-800/50 hover:bg-zinc-800/30 font-medium">
                <td className="table-cell font-medium text-zinc-100">Saldo Inicial (Carryover)</td>
                {cashflow.months.map((m, i) => (
                  <td key={i} className="table-cell text-right tabular-nums font-medium text-zinc-300">
                    {m.initial_balance.toLocaleString('pt-BR', { minimumFractionDigits: 0 })}
                  </td>
                ))}
              </tr>

              {/* (+) Entradas */}
              <tr className="border-t border-zinc-800/50 hover:bg-zinc-800/30">
                <td className="table-cell text-emerald-400 font-medium">(+) Entradas</td>
                {cashflow.months.map((m, i) => (
                  <td key={i} className="table-cell text-right tabular-nums text-emerald-400">
                    {m.entries > 0 ? '+' + m.entries.toLocaleString('pt-BR', { minimumFractionDigits: 0 }) : '—'}
                  </td>
                ))}
              </tr>

              {/* (-) Saídas Recorrentes */}
              <tr className="border-t border-zinc-800/50 hover:bg-zinc-800/30">
                <td className="table-cell text-rose-400 font-medium">(-) Saídas Recorrentes</td>
                {cashflow.months.map((m, i) => (
                  <td key={i} className="table-cell text-right tabular-nums text-rose-400">
                    {m.recurring_exits > 0 ? '-' + m.recurring_exits.toLocaleString('pt-BR', { minimumFractionDigits: 0 }) : '—'}
                  </td>
                ))}
              </tr>

              {/* (-) Saídas Não Recorrentes */}
              <tr className="border-t border-zinc-800/50 hover:bg-zinc-800/30">
                <td className="table-cell text-amber-400 font-medium">(-) Saídas Não Recorrentes</td>
                {cashflow.months.map((m, i) => (
                  <td key={i} className="table-cell text-right tabular-nums text-amber-400">
                    {m.non_recurring_exits > 0 ? '-' + m.non_recurring_exits.toLocaleString('pt-BR', { minimumFractionDigits: 0 }) : '—'}
                  </td>
                ))}
              </tr>

              {/* (=) Resultado do Mês */}
              <tr className="border-t border-zinc-800/50 hover:bg-zinc-800/30 font-medium bg-zinc-900/30">
                <td className="table-cell font-medium text-zinc-100">(=) Resultado do Mês</td>
                {cashflow.months.map((m, i) => (
                  <td key={i} className={`table-cell text-right tabular-nums font-medium ${m.monthly_result >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {m.monthly_result >= 0 ? '+' : ''}{m.monthly_result.toLocaleString('pt-BR', { minimumFractionDigits: 0 })}
                  </td>
                ))}
              </tr>

              {/* (=) Saldo Final Acumulado */}
              <tr className="border-t border-zinc-800 font-semibold bg-zinc-900/50">
                <td className="table-cell font-semibold text-zinc-100">(=) Saldo Final Acumulado</td>
                {cashflow.months.map((m, i) => (
                  <td key={i} className={`table-cell text-right tabular-nums font-semibold ${m.final_balance >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {m.final_balance.toLocaleString('pt-BR', { minimumFractionDigits: 0 })}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Monthly Detail */}
      {(selectedMonth !== null || monthlyTransactions.length > 0) && (
        <div className="elevated">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-zinc-100">
              Lançamentos de {(() => {
                if (selectedYear === null || selectedMonth === null) return '';
                const d = new Date(Date.UTC(selectedYear, selectedMonth, 1));
                return formatMonthYear(d);
              })()}
            </h2>
            <button onClick={() => setSelectedMonth(null)} className="btn-secondary text-xs gap-1">
              <X className="w-3 h-3" />
              Fechar
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-zinc-800">
                  <th className="table-header w-8"></th>
                  <th className="table-header">Descrição</th>
                  <th className="table-header hidden md:table-cell">Categoria</th>
                  <th className="table-header hidden lg:table-cell">Tipo</th>
                  <th className="table-header text-right tabular-nums">Valor</th>
                  <th className="table-header hidden xl:table-cell">Vencimento</th>
                  <th className="table-header hidden xl:table-cell">Recorrente</th>
                  <th className="table-header w-24">Ações</th>
                </tr>
              </thead>
              <tbody>
                {monthlyTransactions.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-zinc-500 text-sm">Nenhum lançamento neste mês</td>
                  </tr>
                ) : (
                  monthlyTransactions.map(t => (
                    <tr key={t.id} className="border-t border-zinc-800/50 hover:bg-zinc-800/30">
                      <td className="table-cell">
                        <button
                          onClick={() => handleTogglePaid(t)}
                          className={`w-4 h-4 rounded border-2 transition-colors ${
                            t.is_paid
                              ? 'border-emerald-400 bg-emerald-400'
                              : 'border-zinc-600 hover:border-zinc-500'
                          }`}
                          aria-label={t.is_paid ? 'Marcar como pendente' : 'Marcar como pago'}
                        >
                          {t.is_paid && <CheckCircle2 className="w-3 h-3 text-zinc-950 mx-auto my-0.5" />}
                        </button>
                      </td>
                      <td className={`table-cell font-medium ${t.is_paid ? 'line-through text-zinc-500' : 'text-zinc-100'}`}>
                        {t.description}
                        {t.commission_id && <Badge className="ml-2">Comissão</Badge>}
                      </td >
                      <td className="table-cell hidden md:table-cell text-zinc-400">{t.category}</td >
                      <td className="table-cell hidden lg:table-cell"><Badge>{t.type}</Badge></td >
                      <td className={`table-cell text-right tabular-nums font-medium ${t.type === 'entrada' ? 'text-emerald-400' : 'text-rose-400'}`}>
                        {t.type === 'entrada' ? '+' : '-'}{t.amount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                      </td >
                      <td className="table-cell hidden xl:table-cell text-center tabular-nums text-zinc-400">
                        {(() => {
                          const d = parseISO(t.due_date);
                          return formatDateDM(d);
                        })()}
                      </td>
                      <td className="table-cell hidden xl:table-cell text-center">
                        {t.is_recurring ? <RotateCcw className="w-4 h-4 text-zinc-500 mx-auto" /> : '—'}
                      </td>
                      <td className="table-cell">
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => openTransactionModal(t)}
                            className="p-1 text-zinc-500 hover:text-zinc-300 rounded hover:bg-zinc-800"
                            aria-label="Editar"
                          >
                            <Edit className="w-3 h-3" />
                          </button>
                          <button
                            onClick={() => setConfirmDelete({
                              type: 'transaction',
                              id: t.id,
                              name: t.description,
                              groupId: t.recurrence_group_id || undefined
                            })}
                            className="p-1 text-zinc-500 hover:text-rose-400 rounded hover:bg-zinc-800"
                            aria-label="Excluir"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* All Transactions Table with Filters */}
      <div className="elevated">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
          <h2 className="text-sm font-semibold text-zinc-100">Todos os Lançamentos</h2>
          <div className="flex flex-wrap items-center gap-2">
            <FormField
              label="Buscar"
              type="text"
              placeholder="Descrição ou categoria..."
              value={transactionFilters.search}
              onChange={(v: string) => setTransactionFilters(prev => ({ ...prev, search: v }))}
              className="w-64"
              inputMode="text"
            />
            <FormField
              label="Tipo"
              type="select"
              value={transactionFilters.type}
              onChange={(v: string) => setTransactionFilters(prev => ({ ...prev, type: v as 'all' | 'entrada' | 'saida' }))}
              options={[
                { value: 'all', label: 'Todos' },
                { value: 'entrada', label: 'Entradas' },
                { value: 'saida', label: 'Saídas' },
              ]}
              className="w-40"
            />
            <FormField
              label="Categoria"
              type="select"
              value={transactionFilters.category}
              onChange={(v: string) => setTransactionFilters(prev => ({ ...prev, category: v }))}
              options={[
                { value: 'all', label: 'Todas' },
                ...TRANSACTION_CATEGORIES.map(c => ({ value: c, label: c })),
              ]}
              className="w-44"
            />
            <FormField
              label="Status"
              type="select"
              value={transactionFilters.status}
              onChange={(v: string) => setTransactionFilters(prev => ({ ...prev, status: v as 'all' | 'pago' | 'pendente' }))}
              options={[
                { value: 'all', label: 'Todos' },
                { value: 'pago', label: 'Pagos' },
                { value: 'pendente', label: 'Pendentes' },
              ]}
              className="w-40"
            />
            <FormField
              label="Mês"
              type="select"
              value={transactionFilters.month}
              onChange={(v: string) => setTransactionFilters(prev => ({ ...prev, month: v === 'all' ? 'all' : parseInt(v) }))}
              options={[
                { value: 'all', label: 'Todos' },
                ...Array.from({ length: 12 }, (_, i) => ({
                  value: i.toString(),
                  label: (() => {
                    const months = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
                    return months[i];
                  })(),
                })),
              ]}
              className="w-36"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm" role="table">
            <thead>
              <tr className="border-b border-zinc-800 bg-zinc-900/50 sticky top-0">
                <th className="table-header w-12 text-center">
                  <input
                    type="checkbox"
                    checked={selectedTransactionIds.size === filteredTransactions.length && filteredTransactions.length > 0}
                    onChange={(e) => {
                      if (e.target.checked) {
                        setSelectedTransactionIds(new Set(filteredTransactions.map(t => t.id)));
                      } else {
                        setSelectedTransactionIds(new Set());
                      }
                    }}
                    className="w-4 h-4 rounded border-zinc-600 text-zinc-100 focus:ring-zinc-500 bg-zinc-900 cursor-pointer"
                    aria-label="Selecionar todos"
                  />
                </th>
                <th className="table-header">Descrição</th>
                <th className="table-header hidden md:table-cell">Categoria</th>
                <th className="table-header hidden lg:table-cell">Tipo</th>
                <th className="table-header text-right tabular-nums">Valor</th>
                <th className="table-header hidden xl:table-cell">Vencimento</th>
                <th className="table-header hidden xl:table-cell">Recorrente</th>
                <th className="table-header w-24">Ações</th>
              </tr>
            </thead>
            <tbody>
              {filteredTransactions.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-zinc-500 text-sm">Nenhum lançamento encontrado</td>
                </tr>
              ) : (
                filteredTransactions.map(t => (
                  <tr key={t.id} className="border-t border-zinc-800/50 hover:bg-zinc-800/30">
                    <td className="table-cell text-center">
                      <input
                        type="checkbox"
                        checked={selectedTransactionIds.has(t.id)}
                        onChange={(e) => {
                          e.stopPropagation();
                          setSelectedTransactionIds(prev => {
                            const next = new Set(prev);
                            if (e.target.checked) {
                              next.add(t.id);
                            } else {
                              next.delete(t.id);
                            }
                            return next;
                          });
                        }}
                        className="w-4 h-4 rounded border-zinc-600 text-zinc-100 focus:ring-zinc-500 bg-zinc-900 cursor-pointer"
                        aria-label={`Selecionar ${t.description}`}
                      />
                    </td>
                    <td className="table-cell">
                      <button
                        onClick={() => handleTogglePaid(t)}
                        className={`w-4 h-4 rounded border-2 transition-colors ${
                          t.is_paid
                            ? 'border-emerald-400 bg-emerald-400'
                            : 'border-zinc-600 hover:border-zinc-500'
                        }`}
                        aria-label={t.is_paid ? 'Marcar como pendente' : 'Marcar como pago'}
                      >
                        {t.is_paid && <CheckCircle2 className="w-3 h-3 text-zinc-950 mx-auto my-0.5" />}
                      </button>
                    </td>
                    <td className={`table-cell font-medium ${t.is_paid ? 'line-through text-zinc-500' : 'text-zinc-100'}`}>
                      {t.description}
                      {t.commission_id && <Badge className="ml-2">Comissão</Badge>}
                    </td>
                    <td className="table-cell hidden md:table-cell text-zinc-400">{t.category}</td>
                    <td className="table-cell hidden lg:table-cell"><Badge>{t.type}</Badge></td>
                    <td className={`table-cell text-right tabular-nums font-medium ${t.type === 'entrada' ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {t.type === 'entrada' ? '+' : '-'}{t.amount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                    </td>
                    <td className="table-cell hidden xl:table-cell text-center tabular-nums text-zinc-400">
                      {(() => {
                        const d = parseISO(t.due_date);
                        return formatDateDMY(d);
                      })()}
                    </td>
                    <td className="table-cell hidden xl:table-cell text-center">
                      {t.is_recurring ? <RotateCcw className="w-4 h-4 text-zinc-500 mx-auto" /> : '—'}
                    </td>
                    <td className="table-cell">
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => openTransactionModal(t)}
                          className="p-1 text-zinc-500 hover:text-zinc-300 rounded hover:bg-zinc-800"
                          aria-label="Editar"
                        >
                          <Edit className="w-3 h-3" />
                        </button>
                        <button
                          onClick={() => setConfirmDelete({
                            type: 'transaction',
                            id: t.id,
                            name: t.description,
                            groupId: t.recurrence_group_id || undefined
                          })}
                          className="p-1 text-zinc-500 hover:text-rose-400 rounded hover:bg-zinc-800"
                          aria-label="Excluir"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {filteredTransactions.length > 0 && (
          <div className="mt-4 flex items-center justify-between text-xs text-zinc-500">
            <span>{filteredTransactions.length} lançamento(s) encontrado(s)</span>
            <span>
              Total: {' '}
              <span className="text-emerald-400 font-mono">
                {filteredTransactions.filter(t => t.type === 'entrada').reduce((sum, t) => sum + t.amount, 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2 })}
              </span>
              {' | '}
              <span className="text-rose-400 font-mono">
                {filteredTransactions.filter(t => t.type === 'saida').reduce((sum, t) => sum + t.amount, 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2 })}
              </span>
            </span>
          </div>
        )}

        {selectedTransactionIds.size > 0 && (
          <div className="mt-4 flex justify-end">
            <button
              onClick={handleDeleteSelected}
              className="btn-primary bg-rose-500 text-white hover:bg-rose-600 gap-2"
              disabled={selectedTransactionIds.size === 0}
            >
              <Trash2 className="w-4 h-4" />
              Excluir {selectedTransactionIds.size} selecionado(s)
            </button>
          </div>
        )}

        {/* Recurring Transactions Projection */}
        <div className="elevated">
          <h2 className="text-sm font-semibold text-zinc-100 mb-4">Projeção de Recorrentes</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm" role="table">
              <thead>
                <tr className="border-b border-zinc-800 bg-zinc-900/50 sticky top-0">
                  <th className="table-header w-48 font-medium text-zinc-100">Descrição</th>
                  <th className="table-header hidden md:table-cell">Categoria</th>
                  <th className="table-header hidden lg:table-cell">Tipo</th>
                  <th className="table-header text-right tabular-nums">Valor</th>
                  <th className="table-header hidden xl:table-cell">Grupo</th>
                  {cashflow.months.map((m, i) => (
                    <th
                      key={i}
                      className={`table-header text-right tabular-nums cursor-pointer hover:bg-zinc-800/50 transition-colors text-zinc-400`}
                      style={{ minWidth: '100px' }}
                    >
                      {(() => {
                        const months = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
                        return months[m.month];
                      })()}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {(() => {
                  // Group recurring transactions by recurrence_group_id
                  const recurringGroups = new Map<string, FinancialTransaction[]>();
                  transactions
                    .filter(t => t.is_recurring && t.recurrence_group_id)
                    .forEach(t => {
                      const key = t.recurrence_group_id!;
                      if (!recurringGroups.has(key)) recurringGroups.set(key, []);
                      recurringGroups.get(key)!.push(t);
                    });

                  return Array.from(recurringGroups.entries()).map(([groupId, groupTransactions]) => {
                    const firstTx = groupTransactions[0];
                    const months = firstTx.recurrence_months || 12;
                    const startDate = parseISO(firstTx.due_date);
                    const startMonth = startDate.getMonth();
                    const startYear = startDate.getFullYear();

                    return (
                      <tr key={groupId} className="border-t border-zinc-800/50 hover:bg-zinc-800/30">
                        <td className="table-cell font-medium text-zinc-100">{firstTx.description}</td>
                        <td className="table-cell hidden md:table-cell text-zinc-400">{firstTx.category}</td>
                        <td className="table-cell hidden lg:table-cell"><Badge>{firstTx.type}</Badge></td>
                        <td className="table-cell text-right tabular-nums font-medium {firstTx.type === 'entrada' ? 'text-emerald-400' : 'text-rose-400'}">
                          {firstTx.type === 'entrada' ? '+' : '-'}{firstTx.amount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                        </td>
                        <td className="table-cell hidden xl:table-cell text-zinc-500 font-mono text-xs">{groupId.slice(0, 8)}...</td>
                        {cashflow.months.map((m, i) => {
                          // Check if this month should have a recurring transaction
                          const monthDiff = (m.year - startYear) * 12 + (m.month - startMonth);
                          const hasTransaction = monthDiff >= 0 && monthDiff < months && m.year === startYear;

                          // Check if there's an actual transaction for this month in the group
                          const existingTx = groupTransactions.find(t => {
                            const dueDate = parseISO(t.due_date);
                            return dueDate.getMonth() === m.month && dueDate.getFullYear() === m.year;
                          });

                          if (!hasTransaction) {
                            return <td key={i} className="table-cell text-right tabular-nums text-zinc-700">—</td>;
                          }

                          return (
                            <td key={i} className={`table-cell text-right tabular-nums font-medium ${firstTx.type === 'entrada' ? 'text-emerald-400' : 'text-rose-400'}`}>
                              {existingTx
                                ? (existingTx.is_paid
                                    ? `✓ ${firstTx.type === 'entrada' ? '+' : '-'}${firstTx.amount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`
                                    : firstTx.type === 'entrada' ? '+' : '-' + firstTx.amount.toLocaleString('pt-BR', { minimumFractionDigits: 2 }))
                                : (firstTx.type === 'entrada' ? '+' : '-' + firstTx.amount.toLocaleString('pt-BR', { minimumFractionDigits: 2 }))}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  });
                })()}
                {(() => {
                  const recurringGroups = new Map<string, FinancialTransaction[]>();
                  transactions
                    .filter(t => t.is_recurring && t.recurrence_group_id)
                    .forEach(t => {
                      const key = t.recurrence_group_id!;
                      if (!recurringGroups.has(key)) recurringGroups.set(key, []);
                      recurringGroups.get(key)!.push(t);
                    });
                  return recurringGroups.size === 0 ? (
                    <tr>
                      <td colSpan={6 + cashflow.months.length} className="py-8 text-center text-zinc-500 text-sm">Nenhum lançamento recorrente encontrado</td>
                    </tr>
                  ) : null;
                })()}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Settings Modal */}
      <Modal
        isOpen={settingsModal}
        onClose={() => { setSettingsModal(false); clearSettingsForm(); }}
        title="Configurar Saldo Inicial"
        size="md"
      >
        <form onSubmit={handleSettingsSubmit} className="space-y-4">
          <FormSection title="Configuração Inicial" description="Defina o saldo de partida para o fluxo de caixa">
            <FormGrid cols={2}>
              <FormField
                label="Saldo Inicial (BRL)"
                type="number"
                step="0.01"
                inputMode="decimal"
                value={settingsFormData.initial_balance}
                onChange={(v: string) => updateSettingsField('initial_balance', v)}
                required
              />
              <DatePicker
                label="Data de Referência"
                value={settingsFormData.initial_balance_date}
                onChange={v => updateSettingsField('initial_balance_date', v)}
                required
              />
            </FormGrid>
            <p className="text-xs text-zinc-500">
              O saldo inicial será o ponto de partida para o cálculo do carryover mensal.
              Meses anteriores a esta data terão saldo zero.
            </p>
          </FormSection>
          <FormActions>
            <button type="button" onClick={() => { setSettingsModal(false); clearSettingsForm(); }} className="btn-secondary">Cancelar</button>
            <button type="submit" className="btn-primary">
              <Save className="w-3 h-3" />
              Salvar
            </button>
          </FormActions>
        </form>
      </Modal>

      {/* Transaction Modal */}
      <Modal
        isOpen={isTransactionModalOpen}
        onClose={closeTransactionModal}
        title={transactionModal?.id ? 'Editar Lançamento' : 'Novo Lançamento'}
        size="lg"
      >
        <form onSubmit={handleTransactionSubmit} className="space-y-4">
          <FormSection title="Informações Básicas">
            <FormField
              label="Descrição"
              value={transactionFormData.description}
              onChange={(v: string) => updateTransactionField('description', v)}
              required
              placeholder="Ex: Aluguel, Salário, Investimento..."
            />
          </FormSection>

          <FormSection title="Detalhes Financeiros">
            <FormGrid cols={2}>
              <FormField
                label="Tipo"
                type="select"
                value={transactionFormData.type}
                onChange={(v: string) => updateTransactionField('type', v as 'entrada' | 'saida')}
                options={[
                  { value: 'entrada', label: 'Entrada' },
                  { value: 'saida', label: 'Saída' },
                ]}
                required
              />
              <FormField
                label="Categoria"
                type="select"
                value={transactionFormData.category}
                onChange={(v: string) => updateTransactionField('category', v)}
                options={TRANSACTION_CATEGORIES.map(c => ({ value: c, label: c }))}
                required
              />
            </FormGrid>
            <FormGrid cols={2}>
              <FormField
                label="Valor (BRL)"
                type="text"
                step="0.01"
                inputMode="decimal"
                value={transactionFormData.amount}
                onChange={(v: string) => updateTransactionField('amount', v)}
                required
                placeholder="0.00"
              />
              <DatePicker
                label="Data de Vencimento"
                value={transactionFormData.due_date}
                onChange={v => updateTransactionField('due_date', v)}
                required
              />
            </FormGrid>
          </FormSection>

          <FormSection title="Recorrência" description="Lançamentos recorrentes compartilham um ID de grupo, permitindo excluir apenas um mês ou todos os futuros de uma vez">
            <label className="flex items-center gap-2 text-sm text-zinc-300">
              <input
                type="checkbox"
                checked={transactionFormData.is_recurring}
                onChange={e => updateTransactionField('is_recurring', e.target.checked)}
                className="w-4 h-4 rounded border-zinc-700 text-zinc-100 focus:ring-zinc-500 bg-zinc-900"
              />
              Despesa/Receita Recorrente
            </label>

            {transactionFormData.is_recurring && !transactionModal?.id && (
              <FormField
                label="Repetir por quantos meses?"
                type="text"
                inputMode="numeric"
                value={transactionFormData.recurrence_months}
                onChange={(v: string) => updateTransactionField('recurrence_months', v)}
                min="1"
                max="60"
              />
            )}
          </FormSection>

          <FormActions>
            <button type="button" onClick={() => { setTransactionModal(null); clearTransactionForm(); }} className="btn-secondary">Cancelar</button>
            <button type="submit" className="btn-primary">{transactionModal?.id ? 'Salvar' : 'Criar'}</button>
          </FormActions>
        </form>
      </Modal>

      {/* Confirm Delete Modal */}
      <Modal
        isOpen={!!confirmDelete}
        onClose={() => { setConfirmDelete(null); setRecurrenceGroupDelete(null); }}
        title="Confirmar Exclusão"
        size="md"
      >
        {confirmDelete && (
          <ConfirmDeleteModal
            item={confirmDelete}
            onConfirm={(deleteGroup) => {
              handleDeleteTransaction(confirmDelete.id, deleteGroup ? confirmDelete.groupId : undefined);
              setRecurrenceGroupDelete(null);
            }}
            onCancel={() => { setConfirmDelete(null); setRecurrenceGroupDelete(null); }}
            showGroupOption={!!confirmDelete.groupId}
            setDeleteGroup={setRecurrenceGroupDelete}
          />
        )}
      </Modal>
    </div>
  );
}

// Confirm Delete Modal
function ConfirmDeleteModal({
  item,
  onConfirm,
  onCancel,
  showGroupOption,
  setDeleteGroup
}: {
  item: { type: string; id: string; name: string; groupId?: string };
  onConfirm: (deleteGroup: boolean) => void;
  onCancel: () => void;
  showGroupOption: boolean;
  setDeleteGroup: (groupId: string | null) => void;
}) {
  const [deleteGroup, setDeleteGroupLocal] = useState(false);

  return (
    <div className="space-y-4">
      <p className="text-zinc-300">Tem certeza que deseja excluir <strong className="text-zinc-100">{item.name}</strong>?</p>
      <p className="text-xs text-zinc-500">Esta ação não pode ser desfeita.</p>

      {showGroupOption && (
        <div className="space-y-2 p-3 bg-zinc-900/80 rounded-md border border-zinc-700/50">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="radio"
              name="deleteScope"
              checked={!deleteGroup}
              onChange={() => { setDeleteGroupLocal(false); setDeleteGroup(null); }}
              className="w-4 h-4 text-zinc-100 border-zinc-600 focus:ring-zinc-500"
            />
            <span className="text-sm text-zinc-100">Apenas este lançamento</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="radio"
              name="deleteScope"
              checked={deleteGroup}
              onChange={() => { setDeleteGroupLocal(true); setDeleteGroup(item.groupId || null); }}
              className="w-4 h-4 text-zinc-100 border-zinc-600 focus:ring-zinc-500"
            />
            <span className="text-sm text-rose-400">Este e todos os futuros do grupo recorrente</span>
          </label>
        </div>
      )}

      <FormActions>
        <button onClick={onCancel} className="btn-secondary">Cancelar</button>
        <button
          onClick={() => onConfirm(deleteGroup)}
          className="btn-primary bg-rose-500 text-white hover:bg-rose-600"
        >
          Excluir
        </button>
      </FormActions>
    </div>
  );
}