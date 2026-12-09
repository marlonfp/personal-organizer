import { useEffect, useState, useMemo } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import type { FinancialSettings, FinancialTransaction, CashflowMonth } from '../types';
import {
  Plus, Trash2, Edit, X,
  RotateCcw,
  CheckCircle2, Settings, Save
} from 'lucide-react';
import { format, parseISO, startOfMonth, endOfMonth, addMonths, startOfYear, endOfYear } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { DatePicker } from '../components/DatePicker';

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

function Modal({ isOpen, onClose, title, children, size = 'md' }: {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}) {
  if (!isOpen) return null;

  const sizes = {
    sm: 'max-w-md',
    md: 'max-w-lg',
    lg: 'max-w-2xl',
    xl: 'max-w-4xl',
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/80">
      <div className={`${sizes[size]} w-full surface-2 border border-zinc-800 rounded-lg shadow-[0_4px_12px_rgba(0,0,0,0.4)] overflow-hidden`}>
        <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-800">
          <h2 className="text-sm font-semibold text-zinc-100">{title}</h2>
          <button onClick={onClose} className="p-1 text-zinc-500 hover:text-zinc-300 rounded-md hover:bg-zinc-800">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-4 max-h-[70vh] overflow-y-auto">
          {children}
        </div>
      </div>
    </div>
  );
}

function Input({ label, error, ...props }: React.InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string }) {
  return (
    <div className="space-y-1.5">
      <label className="label">{label}</label>
      <input className={`input ${error ? 'border-rose-500/50 focus:ring-rose-500' : ''}`} {...props} />
      {error && <p className="text-xs text-rose-400">{error}</p>}
    </div>
  );
}

interface SelectProps<T extends string = string> {
  label: string;
  options: Array<{ value: T; label: string }>;
  value: T;
  onValueChange: (value: T) => void;
  error?: string;
}

function Select<T extends string = string>({ label, options, value, onValueChange, error, ...props }: SelectProps<T> & Omit<React.SelectHTMLAttributes<HTMLSelectElement>, 'onChange'>) {
  return (
    <div className="space-y-1.5">
      <label className="label">{label}</label>
      <select
        value={value}
        onChange={(e: React.ChangeEvent<HTMLSelectElement>) => onValueChange(e.target.value as T)}
        className={`input ${error ? 'border-rose-500/50 focus:ring-rose-500' : ''}`}
        {...props}
      >
        {options.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
      </select>
      {error && <p className="text-xs text-rose-400">{error}</p>}
    </div>
  );
}

// Cashflow Matrix Hook
function useCashflowMatrix(
  transactions: FinancialTransaction[],
  settings: FinancialSettings | null,
  selectedYear: number,
  viewProjected: boolean
) {
  return useMemo(() => {
    const initialBalance = settings?.initial_balance || 0;
    const initialDate = settings?.initial_balance_date ? parseISO(settings.initial_balance_date) : startOfYear(new Date(selectedYear, 0, 1));

    // Filter transactions for the selected year
    const yearStart = startOfYear(new Date(selectedYear, 0, 1));
    const yearEnd = endOfYear(new Date(selectedYear, 0, 1));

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
    const initialMonth = initialDate.getMonth();
    const initialYear = initialDate.getFullYear();

    for (let month = 0; month < 12; month++) {
      const monthDate = new Date(selectedYear, month, 1);
      const monthStart = startOfMonth(monthDate);
      const monthEnd = endOfMonth(monthDate);

      // If initial date is in this month or later, use carryover
      // Otherwise, this month is before initial date
      const isInitialMonthOrLater = selectedYear > initialYear || (selectedYear === initialYear && month >= initialMonth);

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
        year: selectedYear,
        initial_balance: carryoverBalance,
        entries,
        recurring_exits: recurringExits,
        non_recurring_exits: nonRecurringExits,
        monthly_result: monthlyResult,
        final_balance: finalBalance,
      });

      carryoverBalance = finalBalance;
    }

    return {
      months,
      initial_balance: initialBalance,
      initial_balance_date: settings?.initial_balance_date || format(yearStart, 'yyyy-MM-dd'),
    };
  }, [transactions, settings, selectedYear, viewProjected]);
}

export function Financeiro() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [settings, setSettings] = useState<FinancialSettings | null>(null);
  const [transactions, setTransactions] = useState<FinancialTransaction[]>([]);
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  const [viewProjected, setViewProjected] = useState(true);
  const [selectedMonth, setSelectedMonth] = useState<number | null>(null);
  const [transactionModal, setTransactionModal] = useState<FinancialTransaction | null>(null);
  const [settingsModal, setSettingsModal] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<{ type: string; id: string; name: string; groupId?: string } | null>(null);
  const [recurrenceGroupDelete, setRecurrenceGroupDelete] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    loadData();
  }, [user]);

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

  const cashflow = useCashflowMatrix(transactions, settings, selectedYear, viewProjected);

  // Settings actions
  const handleSaveSettings = async (data: { initial_balance: number; initial_balance_date: string }) => {
    if (!user) return;
    const { error } = await supabase.from('financial_settings').upsert({
      user_id: user.id,
      ...data,
    } as any);
    if (!error) { loadData(); setSettingsModal(false); }
  };

  // Transaction actions
  const handleCreateTransaction = async (data: Partial<FinancialTransaction>) => {
    if (!user) return;
    const { error } = await supabase.from('financial_transactions').insert({
      ...data,
      user_id: user.id,
      is_paid: false,
    } as any);
    if (!error) { loadData(); setTransactionModal(null); }
  };

  const handleUpdateTransaction = async (id: string, data: Partial<FinancialTransaction>) => {
    const { error } = await supabase.from('financial_transactions').update(data).eq('id', id);
    if (!error) loadData();
  };

  const handleDeleteTransaction = async (id: string, groupId?: string) => {
    if (groupId && recurrenceGroupDelete) {
      // Delete all future in group
      await supabase.from('financial_transactions').delete().eq('recurrence_group_id', groupId).gte('due_date', transactions.find(t => t.id === id)?.due_date || '');
    } else {
      await supabase.from('financial_transactions').delete().eq('id', id);
    }
    loadData();
    setConfirmDelete(null);
    setRecurrenceGroupDelete(null);
  };

  const handleTogglePaid = async (transaction: FinancialTransaction) => {
    await supabase.from('financial_transactions').update({ is_paid: !transaction.is_paid }).eq('id', transaction.id);
    loadData();
  };

  const handleCreateRecurring = async (baseData: Partial<FinancialTransaction>, months: number) => {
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
        due_date: format(dueDate, 'yyyy-MM-dd'),
      };
    });

    const { error } = await supabase.from('financial_transactions').insert(inserts as any);
    if (!error) { loadData(); setTransactionModal(null); }
  };

  const monthlyTransactions = useMemo(() => {
    if (selectedMonth === null) return [];
    const monthStart = startOfMonth(new Date(selectedYear, selectedMonth, 1));
    const monthEnd = endOfMonth(new Date(selectedYear, selectedMonth, 1));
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

  const currentMonthIndex = new Date().getMonth();
  const currentYear = new Date().getFullYear();
  const currentMonthData = cashflow.months[currentMonthIndex];
  const projectedMonthData = cashflow.months.find((_, i) => i === cashflow.months.length - 1);

  return (
    <div className="space-y-6">
      {/* Header */}
      <header className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-zinc-100">Financeiro Pessoal</h1>
          <p className="text-xs text-zinc-500 mt-0.5">Fluxo de caixa com carryover mensal</p>
        </div>
        <div className="flex items-center gap-2">
          <Select
            label="Ano"
            options={Array.from({ length: 5 }, (_, i) => {
              const y = currentYear - 1 + i;
              return { value: y.toString(), label: y.toString() };
            })}
            value={selectedYear.toString()}
            onValueChange={(v: string) => { setSelectedYear(parseInt(v)); setSelectedMonth(null); }}
            className="w-36"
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
          <button onClick={() => setSettingsModal(true)} className="btn-secondary gap-2">
            <Settings className="w-4 h-4" />
            Saldo Inicial
          </button>
          <button onClick={() => setTransactionModal({ id: '', description: '', type: 'saida', category: 'Outros', amount: 0, due_date: format(new Date(), 'yyyy-MM-dd'), is_recurring: false, recurrence_group_id: null, is_paid: false, commission_id: null, created_at: '', user_id: '' })} className="btn-primary gap-2">
            <Plus className="w-4 h-4" />
            Novo Lançamento
          </button>
        </div>
      </header>

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="elevated">
          <p className="label">Saldo Inicial ({format(parseISO(cashflow.initial_balance_date), 'MMM/yyyy', { locale: ptBR })})</p>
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
                    {format(new Date(m.year, m.month, 1), 'MMM', { locale: ptBR })}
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
              Lançamentos de {format(new Date(selectedYear, selectedMonth!, 1), 'MMMM/yyyy', { locale: ptBR })}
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
                      <td className="table-cell font-medium {t.is_paid ? 'line-through text-zinc-500' : 'text-zinc-100'}">
                        {t.description}
                        {t.commission_id && <Badge className="ml-2">Comissão</Badge>}
                      </td>
                      <td className="table-cell hidden md:table-cell text-zinc-400">{t.category}</td>
                      <td className="table-cell hidden lg:table-cell"><Badge>{t.type}</Badge></td>
                      <td className="table-cell text-right tabular-nums font-medium {t.type === 'entrada' ? 'text-emerald-400' : 'text-rose-400'}">
                        {t.type === 'entrada' ? '+' : '-'}{t.amount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                      </td>
                      <td className="table-cell hidden xl:table-cell text-center tabular-nums text-zinc-400">
                        {format(parseISO(t.due_date), 'dd/MM', { locale: ptBR })}
                      </td>
                      <td className="table-cell hidden xl:table-cell text-center">
                        {t.is_recurring ? <RotateCcw className="w-4 h-4 text-zinc-500 mx-auto" /> : '—'}
                      </td>
                      <td className="table-cell">
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => setTransactionModal(t)}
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

      {/* Settings Modal */}
      <Modal
        isOpen={settingsModal}
        onClose={() => setSettingsModal(false)}
        title="Configurar Saldo Inicial"
        size="md"
      >
        <SettingsForm settings={settings} onSubmit={handleSaveSettings} />
      </Modal>

      {/* Transaction Modal */}
      <Modal
        isOpen={!!transactionModal}
        onClose={() => setTransactionModal(null)}
        title={transactionModal?.id ? 'Editar Lançamento' : 'Novo Lançamento'}
        size="lg"
      >
        {transactionModal && (
          <TransactionForm
            transaction={transactionModal}
            onSubmit={(data: Partial<FinancialTransaction>) => transactionModal.id ? handleUpdateTransaction(transactionModal.id, data) : handleCreateTransaction(data)}
            onCreateRecurring={handleCreateRecurring}
          />
        )}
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

// Settings Form
function SettingsForm({ settings, onSubmit }: { settings: FinancialSettings | null; onSubmit: (data: { initial_balance: number; initial_balance_date: string }) => void }) {
  const [form, setForm] = useState({
    initial_balance: settings?.initial_balance?.toString() || '0',
    initial_balance_date: settings?.initial_balance_date || format(new Date(), 'yyyy-MM-dd'),
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit({
      initial_balance: parseFloat(form.initial_balance),
      initial_balance_date: form.initial_balance_date,
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <Input label="Saldo Inicial (BRL)" type="number" step="0.01" value={form.initial_balance} onChange={e => setForm({...form, initial_balance: e.target.value})} required />
      <DatePicker label="Data de Referência" value={form.initial_balance_date} onChange={v => setForm({...form, initial_balance_date: v})} required />
      <p className="text-xs text-zinc-500">
        O saldo inicial será o ponto de partida para o cálculo do carryover mensal.
        Meses anteriores a esta data terão saldo zero.
      </p>
      <div className="flex justify-end gap-2 pt-4 border-t border-zinc-800">
        <button type="button" onClick={() => {}} className="btn-secondary">Cancelar</button>
        <button type="submit" className="btn-primary">
          <Save className="w-3 h-3" />
          Salvar
        </button>
      </div>
    </form>
  );
}

// Transaction Form
function TransactionForm({ transaction, onSubmit, onCreateRecurring }: {
  transaction: FinancialTransaction;
  onSubmit: (data: Partial<FinancialTransaction>) => void;
  onCreateRecurring: (baseData: Partial<FinancialTransaction>, months: number) => void;
}) {
  const [form, setForm] = useState({
    description: transaction.description || '',
    type: transaction.type || 'saida',
    category: transaction.category || 'Outros',
    amount: transaction.amount?.toString() || '',
    due_date: transaction.due_date || format(new Date(), 'yyyy-MM-dd'),
    is_recurring: transaction.is_recurring || false,
    recurrence_months: '12',
  });
  const [showRecurring, setShowRecurring] = useState(transaction.is_recurring || false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const data = {
      description: form.description,
      type: form.type as 'entrada' | 'saida',
      category: form.category,
      amount: parseFloat(form.amount),
      due_date: form.due_date,
      is_recurring: form.is_recurring,
    };

    if (form.is_recurring && !transaction.id) {
      onCreateRecurring(data, parseInt(form.recurrence_months));
    } else {
      onSubmit(data);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <Input label="Descrição" value={form.description} onChange={e => setForm({...form, description: e.target.value})} required />

      <div className="grid grid-cols-2 gap-4">
        <Select<FinancialTransaction['type']>
          label="Tipo"
          options={[
            { value: 'entrada', label: 'Entrada' },
            { value: 'saida', label: 'Saída' },
          ]}
          value={form.type}
          onValueChange={(v: FinancialTransaction['type']) => setForm({...form, type: v})}
        />
        <Select<string>
          label="Categoria"
          options={TRANSACTION_CATEGORIES.map(c => ({ value: c, label: c }))}
          value={form.category}
          onValueChange={(v: string) => setForm({...form, category: v})}
        />
      </div>

      <div className="grid grid-cols-2 gap-4">
        <Input label="Valor (BRL)" type="number" step="0.01" value={form.amount} onChange={e => setForm({...form, amount: e.target.value})} required />
        <DatePicker label="Data de Vencimento" value={form.due_date} onChange={v => setForm({...form, due_date: v})} required />
      </div>

      <label className="flex items-center gap-2 text-sm text-zinc-300">
        <input
          type="checkbox"
          checked={form.is_recurring}
          onChange={e => { setForm({...form, is_recurring: e.target.checked}); setShowRecurring(e.target.checked); }}
          className="w-4 h-4 rounded border-zinc-700 text-zinc-100 focus:ring-zinc-500 bg-zinc-900"
        />
        Despesa/Receita Recorrente
      </label>

      {showRecurring && !transaction.id && (
        <Input label="Repetir por quantos meses?" type="number" value={form.recurrence_months} onChange={e => setForm({...form, recurrence_months: e.target.value})} min="1" max="60" />
      )}

      <p className="text-xs text-zinc-500">
        Lançamentos recorrentes compartilham um ID de grupo, permitindo excluir apenas um mês ou todos os futuros de uma vez.
      </p>

      <div className="flex justify-end gap-2 pt-4 border-t border-zinc-800">
        <button type="button" onClick={() => {}} className="btn-secondary">Cancelar</button>
        <button type="submit" className="btn-primary">{transaction.id ? 'Salvar' : 'Criar'}</button>
      </div>
    </form>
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
        <div className="space-y-2 p-3 surface-2/80 rounded-md border border-zinc-700/50">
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

      <div className="flex justify-end gap-2 pt-2">
        <button onClick={onCancel} className="btn-secondary">Cancelar</button>
        <button
          onClick={() => onConfirm(deleteGroup)}
          className="btn-primary bg-rose-500 text-white hover:bg-rose-600"
        >
          Excluir
        </button>
      </div>
    </div>
  );
}