import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import {
  TrendingUp, Target, DollarSign,
  ArrowUpRight, ChevronRight, Anchor
} from 'lucide-react';
import { format, endOfMonth, addMonths, isBefore, isAfter, parseISO, isValid } from 'date-fns';
import { ptBR } from 'date-fns/locale';

interface LucideIconProps {
  className?: string;
  strokeWidth?: number;
  [key: string]: any;
}

interface UpcomingTask {
  id: string;
  date: string | null;
  label: string;
  projectName?: string;
  priority?: string;
  category?: string;
}

function KPICard({ label, value, icon: Icon, trend, trendLabel, color = 'text-zinc-100', iconColor = 'text-zinc-400' }: {
  label: string;
  value: string | number;
  icon: React.ComponentType<LucideIconProps>;
  trend?: string;
  trendLabel?: string;
  color?: string;
  iconColor?: string;
}) {
  return (
    <div className="elevated group hover:border-zinc-700/50 transition-colors w-full">
      <div className="flex items-start justify-between gap-4">
        <div className="flex-1 min-w-0">
          <p className="kpi-label">{label}</p>
          <p className={`kpi-value mt-1 ${color} truncate`}>{value}</p>
          {(trend || trendLabel) && (
            <p className="text-xs text-zinc-500 mt-1 flex items-center gap-1 flex-wrap">
              {trend && <span className="font-medium truncate">{trend}</span>}
              {trendLabel && <span className="truncate">{trendLabel}</span>}
            </p>
          )}
        </div>
        <div className="flex-shrink-0 w-12 h-12 bg-zinc-900/80 rounded-lg group-hover:bg-zinc-700/30 transition-colors flex items-center justify-center">
          <Icon className={`w-6 h-6 ${iconColor}`} strokeWidth={1.75} />
        </div>
      </div>
    </div>
  );
}

function UpcomingItem({ date, label, amount, type, href, projectName, priority, category }: {
  date: string | null;
  label: string;
  amount?: number;
  type: 'saas' | 'drakkar' | 'financeiro';
  href?: string;
  projectName?: string;
  priority?: string;
  category?: string;
}) {
  const icons = {
    saas: Target,
    drakkar: Anchor,
    financeiro: DollarSign,
  };
  const Icon = icons[type];

  const parsedDate = date ? parseISO(date) : null;
  const formattedDate = parsedDate && isValid(parsedDate)
    ? format(parsedDate, 'dd/MM', { locale: ptBR })
    : 'Sem data';

  const priorityColors = {
    alta: 'text-rose-400 bg-rose-500/10 border-rose-500/20',
    media: 'text-amber-400 bg-amber-500/10 border-amber-500/20',
    baixa: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20',
  };

  return (
    <a
      href={href || '#'}
      className="flex items-center gap-3 px-3 py-2.5 hover:bg-zinc-900/60 rounded-md transition-colors group border border-zinc-800/30 min-w-0"
    >
      <div className="flex-shrink-0 w-9 h-9 bg-zinc-800/30 rounded-md group-hover:bg-zinc-700/30 transition-colors flex items-center justify-center">
        <Icon className="w-4 h-4 text-zinc-400" strokeWidth={1.75} />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-zinc-100 truncate">{label}</p>
        <div className="flex items-center gap-2 text-xs text-zinc-500 mt-1 flex-wrap">
          <span className="whitespace-nowrap">{formattedDate}</span>
          {projectName && <span className="text-zinc-600">·</span>}
          {projectName && <span className="truncate max-w-[120px]">{projectName}</span>}
          {priority && (
            <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium ${priorityColors[priority as keyof typeof priorityColors] || 'text-zinc-400 bg-zinc-800/50 border-zinc-700/20'}`}>
              {priority}
            </span>
          )}
          {category && !priority && (
            <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium text-zinc-600 bg-zinc-800/50 border border-zinc-700/20">
              {category}
            </span>
          )}
        </div>
      </div>
      {amount !== undefined && (
        <span className={`tabular-nums text-sm font-medium flex-shrink-0 ${type === 'financeiro' && amount < 0 ? 'text-rose-400' : 'text-emerald-400'}`}>
          {amount > 0 ? '+' : ''}{amount.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 0 })}
        </span>
      )}
      <ChevronRight className="w-4 h-4 text-zinc-600 group-hover:text-zinc-400 transition-colors flex-shrink-0" />
    </a>
  );
}

export function Dashboard() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [kpis, setKpis] = useState({
    mrrTarget: 0,
    pendingTasks: 0,
    activePipeline: 0,
    upcomingCommissions: 0,
    currentBalance: 0,
    projectedBalance: 0,
  });
  const [upcoming, setUpcoming] = useState<{
    financeiro: Array<{ date: string; label: string; amount: number }>;
    drakkar: Array<{ date: string; label: string; amount: number }>;
    saas: Array<UpcomingTask>;
  }>({ financeiro: [], drakkar: [], saas: [] });

  useEffect(() => {
    if (!user) return;
    loadDashboardData();
  }, [user]);

  const loadDashboardData = async () => {
    if (!user) return;
    setLoading(true);
    try {
      const today = new Date();
      const sixtyDaysLater = addMonths(today, 2);
      const userId = user.id;

      // SaaS Projects & Tasks
      const [{ data: projects }, { data: tasks }] = await Promise.all([
        supabase.from('saas_projects').select('id, name, mrr_target, status').eq('user_id', userId),
        supabase.from('saas_tasks').select('id, title, project_id, due_date, is_done, category, priority').eq('user_id', userId).eq('is_done', false),
      ]);

      const mrrTarget = projects
        ?.filter(p => p.status !== 'pausado')
        .reduce((sum, p) => sum + (p.mrr_target || 0), 0) || 0;
      const pendingTasks = tasks?.length || 0;

      // Create project name map
      const projectMap = new Map(projects?.map(p => [p.id, p.name]) || []);

      // All pending SaaS tasks ordered by due date (earliest/overdue first, undated last)
      const upcomingSaaS: UpcomingTask[] = (tasks || [])
        .slice()
        .sort((a, b) => {
          const aDate = a.due_date ? parseISO(a.due_date) : null;
          const bDate = b.due_date ? parseISO(b.due_date) : null;
          const aValid = aDate !== null && isValid(aDate);
          const bValid = bDate !== null && isValid(bDate);

          if (aValid && bValid) return aDate.getTime() - bDate.getTime();
          if (aValid) return -1;
          if (bValid) return 1;
          return a.title.localeCompare(b.title, 'pt-BR');
        })
        .map(t => ({
          id: t.id,
          date: t.due_date,
          label: t.title,
          projectName: projectMap.get(t.project_id),
          priority: t.priority,
          category: t.category,
        }));

      // Drakkar Active Pipeline
      const { data: activeDeals } = await supabase
        .from('drakkar_deals')
        .select('deal_value, currency')
        .eq('user_id', userId)
        .in('stage', ['lead', 'proposta', 'negociacao']);

      const activePipeline = activeDeals?.reduce((sum, d) => sum + (d.deal_value || 0), 0) || 0;

      // Upcoming Commissions (next 60 days)
      const { data: commissions } = await supabase
        .from('drakkar_commissions')
        .select('commission_amount, currency, expected_payment_date, deal_id, status')
        .eq('user_id', userId)
        .in('status', ['prevista', 'faturada'])
        .lte('expected_payment_date', format(sixtyDaysLater, 'yyyy-MM-dd'))
        .gte('expected_payment_date', format(today, 'yyyy-MM-dd'))
        .order('expected_payment_date', { ascending: true });

      const upcomingCommissions = commissions?.reduce((sum, c) => sum + (c.commission_amount || 0), 0) || 0;

      const upcomingDrakkar = commissions
        ?.slice(0, 5)
        .map(c => ({
          date: c.expected_payment_date,
          label: `Comissão ${c.deal_id?.slice(0, 8)}`,
          amount: c.commission_amount
        })) || [];

      // Financial Settings & Transactions
      const [{ data: settings }, { data: transactions }] = await Promise.all([
        supabase.from('financial_settings').select('initial_balance, initial_balance_date').eq('user_id', userId).single(),
        supabase.from('financial_transactions').select('amount, type, due_date, is_paid, description, category').eq('user_id', userId),
      ]);

      const initialBalance = settings?.initial_balance || 0;

      // Calculate current realized balance
      const realizedTransactions = transactions?.filter(t => t.is_paid) || [];
      const currentRealized = realizedTransactions.reduce((sum, t) =>
        sum + (t.type === 'entrada' ? t.amount : -t.amount), initialBalance);

      // Calculate projected balance (all transactions up to end of current month)
      const endOfCurrentMonth = endOfMonth(today);
      const projectedTransactions = transactions?.filter(t =>
        isBefore(parseISO(t.due_date), endOfCurrentMonth) || isAfter(parseISO(t.due_date), endOfCurrentMonth) === false
      ) || [];
      const projectedBalance = projectedTransactions.reduce((sum, t) =>
        sum + (t.type === 'entrada' ? t.amount : -t.amount), initialBalance);

      // Upcoming financial transactions (next 5 unpaid)
      const upcomingFinanceiro = transactions
        ?.filter(t => !t.is_paid && isBefore(parseISO(t.due_date), sixtyDaysLater))
        .sort((a, b) => a.due_date.localeCompare(b.due_date))
        .slice(0, 5)
        .map(t => ({
          date: t.due_date,
          label: t.description,
          amount: t.type === 'entrada' ? t.amount : -t.amount
        })) || [];

      setKpis({
        mrrTarget,
        pendingTasks,
        activePipeline,
        upcomingCommissions,
        currentBalance: currentRealized,
        projectedBalance,
      });

      setUpcoming({
        financeiro: upcomingFinanceiro,
        drakkar: upcomingDrakkar,
        saas: upcomingSaaS,
      });
    } catch (error) {
      console.error('Error loading dashboard:', error);
    } finally {
      setLoading(false);
    }
  };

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

  return (
    <div className="space-y-6">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-zinc-100">Dashboard</h1>
          <p className="text-xs text-zinc-500 mt-0.5">Visão consolidada do seu Command Center</p>
        </div>
      </header>

      {/* KPIs Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KPICard
          label="MRR Alvo (Ativos)"
          value={kpis.mrrTarget.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 0 })}
          icon={Target}
          trend={`${kpis.pendingTasks} tarefas`}
          trendLabel="pendentes"
          iconColor="text-indigo-400"
        />
        <KPICard
          label="Funil Ativo Drakkar"
          value={kpis.activePipeline.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 0 })}
          icon={DollarSign}
          trend={`${kpis.upcomingCommissions.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 0 })}`}
          trendLabel="comissões 60d"
          iconColor="text-amber-400"
        />
        <KPICard
          label="Saldo Atual (Realizado)"
          value={kpis.currentBalance.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 0 })}
          icon={TrendingUp}
          color={kpis.currentBalance >= 0 ? 'text-emerald-400' : 'text-rose-400'}
          iconColor={kpis.currentBalance >= 0 ? 'text-emerald-400' : 'text-rose-400'}
        />
        <KPICard
          label="Saldo Projetado (Mês)"
          value={kpis.projectedBalance.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 0 })}
          icon={ArrowUpRight}
          color={kpis.projectedBalance >= 0 ? 'text-emerald-400' : 'text-rose-400'}
          iconColor={kpis.projectedBalance >= 0 ? 'text-emerald-400' : 'text-rose-400'}
        />
      </div>

      {/* Upcoming Sections */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Próximas Tarefas SaaS */}
        <div className="card min-w-0">
          <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
            <h2 className="text-sm font-semibold text-zinc-100 truncate">Próximas Tarefas SaaS</h2>
            <a href="/saas" className="text-xs text-zinc-500 hover:text-zinc-300 flex items-center gap-1 whitespace-nowrap">
              Ver todas <ChevronRight className="w-3 h-3" />
            </a>
          </div>
          <div className="divide-y divide-zinc-800/60 space-y-0 min-w-0">
            {upcoming.saas.length > 0 ? (
              upcoming.saas.map((item) => (
                <UpcomingItem key={item.id} {...item} type="saas" href="/saas" />
              ))
            ) : (
              <p className="text-sm text-zinc-500 py-4 text-center">Nenhuma tarefa pendente</p>
            )}
          </div>
        </div>

        {/* Próximos Vencimentos Financeiros */}
        <div className="card min-w-0">
          <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
            <h2 className="text-sm font-semibold text-zinc-100 truncate">Próximos Vencimentos</h2>
            <a href="/financeiro" className="text-xs text-zinc-500 hover:text-zinc-300 flex items-center gap-1 whitespace-nowrap">
              Ver todos <ChevronRight className="w-3 h-3" />
            </a>
          </div>
          <div className="divide-y divide-zinc-800/60 space-y-0 min-w-0">
            {upcoming.financeiro.length > 0 ? (
              upcoming.financeiro.map((item, i) => (
                <UpcomingItem key={i} {...item} type="financeiro" href="/financeiro" />
              ))
            ) : (
              <p className="text-sm text-zinc-500 py-4 text-center">Nenhum vencimento próximo</p>
            )}
          </div>
        </div>

        {/* Próximas Comissões Drakkar */}
        <div className="card min-w-0">
          <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
            <h2 className="text-sm font-semibold text-zinc-100 truncate">Próximas Comissões</h2>
            <a href="/drakkar" className="text-xs text-zinc-500 hover:text-zinc-300 flex items-center gap-1 whitespace-nowrap">
              Ver todas <ChevronRight className="w-3 h-3" />
            </a>
          </div>
          <div className="divide-y divide-zinc-800/60 space-y-0 min-w-0">
            {upcoming.drakkar.length > 0 ? (
              upcoming.drakkar.map((item, i) => (
                <UpcomingItem key={i} {...item} type="drakkar" href="/drakkar" />
              ))
            ) : (
              <p className="text-sm text-zinc-500 py-4 text-center">Nenhuma comissão prevista</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}