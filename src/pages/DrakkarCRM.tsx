import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import type { DrakkarDeal, DrakkarCommission, DrakkarDealContact } from '../types';
import {
  Plus, Trash2, Edit, X,
  Anchor, DollarSign, GripVertical,
  ArrowUpDown, CreditCard, CheckCircle2,
  FileText, Send, XCircle,
  User, Mail, Phone, Link,
} from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { DatePicker } from '../components/DatePicker';

const STAGES = [
  { value: 'lead', label: 'Lead', icon: Anchor },
  { value: 'proposta', label: 'Proposta', icon: FileText },
  { value: 'negociacao', label: 'Negociação', icon: Send },
  { value: 'pedido_fechado', label: 'Pedido Fechado', icon: CheckCircle2 },
  { value: 'perdido', label: 'Perdido', icon: XCircle },
] as const;

const CURRENCIES = ['BRL', 'USD', 'EUR'] as const;

function Badge({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  const baseClasses = 'inline-flex items-center px-2 py-0.5 rounded text-xs font-medium border';
  const statusColors: Record<string, string> = {
    lead: 'bg-zinc-800/50 text-zinc-400 border-zinc-700/50',
    proposta: 'bg-blue-500/10 text-blue-400 border-blue-500/20',
    negociacao: 'bg-amber-500/10 text-amber-400 border-amber-500/20',
    pedido_fechado: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
    perdido: 'bg-rose-500/10 text-rose-500 border-rose-500/20',
    prevista: 'bg-zinc-800/50 text-zinc-400 border-zinc-700/50',
    faturada: 'bg-blue-500/10 text-blue-400 border-blue-500/20',
    paga: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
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
      <div className={`${sizes[size]} w-full zinc-900 border border-zinc-800 rounded-lg shadow-[0_4px_12px_rgba(0,0,0,0.4)] overflow-hidden`}>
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

function Textarea({ label, error, className, ...props }: React.TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string; error?: string }) {
  return (
    <div className="space-y-1.5">
      <label className="label">{label}</label>
      <textarea className={`input ${error ? 'border-rose-500/50 focus:ring-rose-500' : ''} ${className || ''}`} {...props} />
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

// Sortable Deal Card - moved outside DrakkarCRM to avoid hook issues
interface SortableDealCardProps {
  deal: DrakkarDeal;
  onEdit: (deal: DrakkarDeal) => void;
  onDelete: (deal: DrakkarDeal) => void;
}

function SortableDealCard({ deal, onEdit, onDelete }: SortableDealCardProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: deal.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  // We use the id from props since we're NOT using SortableContext for this component
  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`elevated p-3.5 transition-colors hover:border-zinc-950-800 drag-item ${isDragging ? 'shadow-2xl shadow-black/80 scale-[1.02] border-indigo-500/50' : ''}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <h3 className="font-medium text-zinc-100 truncate">{deal.client_name}</h3>
            <Badge>{deal.boat_model}</Badge>
          </div>
          {deal.country_region && (
            <p className="text-xs text-zinc-500 mb-1">{deal.country_region}</p>
          )}
          {deal.notes && (
            <p className="text-xs text-zinc-400 line-clamp-2 mb-2">{deal.notes}</p>
          )}
          <div className="flex items-center gap-3 text-xs text-zinc-500">
            {deal.deal_value && (
              <span className="tabular-nums font-medium text-zinc-50">
                {deal.deal_value.toLocaleString('pt-BR', { style: 'currency', currency: deal.currency, minimumFractionDigits: 0 })}
              </span>
            )}
            {deal.commission_rate && (
              <span className="flex items-center gap-1">
                <DollarSign className="w-3 h-3" />
                {deal.commission_rate}% comissão
              </span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-1 flex-shrink-0">
          <button
            onClick={() => onEdit(deal)}
            className="p-1 text-zinc-500 hover:text-zinc-300 rounded hover:bg-zinc-800"
            aria-label="Editar"
          >
            <Edit className="w-3 h-3" />
          </button>
          <button
            onClick={() => onDelete(deal)}
            className="p-1 text-zinc-500 hover:text-rose-400 rounded hover:bg-zinc-800"
            aria-label="Excluir"
          >
            <Trash2 className="w-3 h-3" />
          </button>
        </div>
      </div>
      <div
        {...attributes}
        {...listeners}
        className="w-6 h-6 flex items-center justify-center text-zinc-600 hover:text-zinc-400 rounded hover:bg-zinc-800 cursor-grab active:cursor-grabbing"
        aria-label="Arrastar para reordenar"
      >
        <GripVertical className="w-4 h-4" />
      </div>
    </div>
  );
}

export function DrakkarCRM() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [deals, setDeals] = useState<DrakkarDeal[]>([]);
  const [commissions, setCommissions] = useState<DrakkarCommission[]>([]);
  const [dealModal, setDealModal] = useState<DrakkarDeal | null>(null);
  const [commissionModal, setCommissionModal] = useState<DrakkarCommission | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<{ type: string; id: string; name: string } | null>(null);
  const [launchToFinance, setLaunchToFinance] = useState<DrakkarCommission | null>(null);
  const [commissionFilters, setCommissionFilters] = useState({
    currency: '',
    status: '',
    month: '',
  });
  const [leadContacts, setLeadContacts] = useState<DrakkarDealContact[]>([]);
  const [contactForm, setContactForm] = useState<{ contact: DrakkarDealContact | null; dealId: string } | null>(null);

  // DRAG AND DROP SENSORS - Must be called at the top level
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  useEffect(() => {
    if (!user) return;
    loadData();
  }, [user]);

  const loadData = async () => {
    if (!user) return;
    setLoading(true);
    try {
      const userId = user.id;
      const [{ data: dealsData }, { data: commissionsData }, { data: contactsData }] = await Promise.all([
        supabase.from('drakkar_deals').select('*').eq('user_id', userId).order('created_at', { ascending: false }),
        supabase.from('drakkar_commissions').select('*').eq('user_id', userId).order('expected_payment_date', { ascending: true }),
        supabase.from('drakkar_deal_contacts').select('*').eq('user_id', userId).order('created_at', { ascending: false }),
      ]);

      setDeals(dealsData || []);
      setCommissions(commissionsData || []);
      setLeadContacts(contactsData || []);
    } catch (error) {
      console.error('Error loading data:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const oldIndex = deals.findIndex(d => d.id === active.id);
    const newIndex = deals.findIndex(d => d.id === over.id);

    if (oldIndex === -1 || newIndex === -1) return;

    const newDeals = arrayMove(deals, oldIndex, newIndex);
    setDeals(newDeals);

    // Update stages based on column position
    const stageColumns = STAGES.map(s => s.value);
    const targetStage = stageColumns[newIndex];

    if (deals[oldIndex].stage !== targetStage) {
      const updatedDeal = { ...deals[oldIndex], stage: targetStage };
      if (targetStage === 'pedido_fechado' && !updatedDeal.closed_at) {
        updatedDeal.closed_at = new Date().toISOString().split('T')[0];
      }

      const { error } = await supabase.from('drakkar_deals').update(updatedDeal).eq('id', active.id);
      if (error) {
        console.error('Error updating deal stage:', error);
        loadData();
      }
    }
  };

  // Deal actions
  const handleCreateDeal = async (data: Partial<DrakkarDeal>) => {
    if ('_cancel' in data) { setDealModal(null); return; }
    if (!user) return;
    const { error } = await supabase.from('drakkar_deals').insert({
      ...data,
      user_id: user.id,
      stage: data.stage || 'lead',
      commission_rate: data.commission_rate ?? 5,
      expected_payment_days: data.expected_payment_days ?? 30,
      currency: data.currency || 'BRL',
    } as any);
    if (!error) { loadData(); setDealModal(null); }
  };

  const handleUpdateDeal = async (id: string, data: Partial<DrakkarDeal>) => {
    if ('_cancel' in data) { setDealModal(null); return; }
    const { error } = await supabase.from('drakkar_deals').update(data).eq('id', id);
    if (!error) { loadData(); setDealModal(null); }
  };

  const handleDeleteDeal = async (id: string) => {
    await supabase.from('drakkar_deals').delete().eq('id', id);
    loadData();
    setConfirmDelete(null);
  };

  // Commission actions
  const handleUpdateCommission = async (id: string, data: Partial<DrakkarCommission>) => {
    if ('_cancel' in data) { setCommissionModal(null); return; }
    const { error } = await supabase.from('drakkar_commissions').update(data).eq('id', id);
    if (!error) { loadData(); setCommissionModal(null); }
  };

  // Launch commission to financial
  const handleLaunchToFinance = async (commission: DrakkarCommission, amountBRL: number, category: string) => {
    if (!user) return;
    const { error } = await supabase.from('financial_transactions').insert({
      user_id: user.id,
      description: `Comissão Drakkar - ${commission.deal_id?.slice(0, 8)}`,
      type: 'entrada',
      category,
      amount: amountBRL,
      due_date: commission.expected_payment_date,
      is_recurring: false,
      is_paid: false,
      commission_id: commission.id,
    } as any);

    if (!error) {
      setLaunchToFinance(null);
      loadData();
    }
  };

  // Contact actions
  const handleCreateContact = async (data: Partial<DrakkarDealContact>) => {
    if ('_cancel' in data) { if (contactForm) setContactForm(null); return; }
    if (!user) return;
    const { error } = await supabase.from('drakkar_deal_contacts').insert({
      ...data,
      user_id: user.id,
    } as any);
    if (!error) { loadData(); if (contactForm) setContactForm(null); }
  };


  // Grouped deals by stage
  const dealsByStage = STAGES.reduce((acc, stage) => {
    acc[stage.value] = deals.filter(d => d.stage === stage.value);
    return acc;
  }, {} as Record<string, DrakkarDeal[]>);

  // Commission totals by currency and month
  const commissionTotals = commissions.reduce((acc, c) => {
    const month = c.expected_payment_date.slice(0, 7); // YYYY-MM
    const key = `${c.currency}-${month}`;
    if (!acc[key]) acc[key] = { currency: c.currency, month, prevista: 0, faturada: 0, paga: 0 };
    acc[key][c.status] += c.commission_amount;
    return acc;
  }, {} as Record<string, { currency: string; month: string; prevista: number; faturada: number; paga: number }>);

  const filteredCommissions = commissions.filter(c => {
    if (commissionFilters.currency && c.currency !== commissionFilters.currency) return false;
    if (commissionFilters.status && c.status !== commissionFilters.status) return false;
    if (commissionFilters.month && !c.expected_payment_date.startsWith(commissionFilters.month)) return false;
    return true;
  });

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
      {/* Header */}
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-zinc-100">Drakkar CRM</h1>
          <p className="text-xs text-zinc-500 mt-0.5">Funil de vendas e comissões</p>
        </div>
        <button
          onClick={() => setDealModal({ id: '', client_name: '', country_region: '', boat_model: '190', stage: 'lead', deal_value: null, currency: 'BRL', commission_rate: 5, expected_payment_days: 30, closed_at: null, notes: '', created_at: '', user_id: '' })}
          className="btn-primary gap-2"
        >
          <Plus className="w-4 h-4" />
          Novo Negócio
        </button>
      </header>

      {/* Kanban Funnel */}
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={handleDragEnd}
      >
        <div className="flex gap-4 overflow-x-auto pb-4 -mx-4 px-4 scrollbar-thin">
          {STAGES.map((stage) => (
            <div key={stage.value} className="flex-shrink-0 w-80">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <stage.icon className="w-4 h-4 text-zinc-400" strokeWidth={1.75} />
                  <Badge>{stage.label}</Badge>
                </div>
                <span className="text-xs text-zinc-500 tabular-nums">{dealsByStage[stage.value]?.length || 0}</span>
              </div>
              <div
                className={`min-h-[400px] rounded-md p-2 space-y-3 ${
                  stage.value === 'lead' ? 'bg-zinc-800/30' :
                  stage.value === 'proposta' ? 'bg-blue-500/10 border border-blue-500/20' :
                  stage.value === 'negociacao' ? 'bg-amber-500/10 border border-amber-500/20' :
                  stage.value === 'pedido_fechado' ? 'bg-emerald-500/10 border border-emerald-500/20' :
                  stage.value === 'perdido' ? 'bg-rose-500/10 border border-rose-500/20' :
                  'bg-zinc-800/30'
                }`}
                role="list"
                aria-label={`Coluna ${stage.label}`}
              >
                {dealsByStage[stage.value]?.map((deal) => (
                  <SortableDealCard
                    key={deal.id}
                    deal={deal}
                    onEdit={setDealModal}
                    onDelete={d => setConfirmDelete({ type: 'deal', id: d.id, name: d.client_name })}
                  />
                ))}
                {dealsByStage[stage.value]?.length === 0 && (
                  <p className="text-xs text-zinc-500 text-center py-8">Arraste negócios para cá</p>
                )}
              </div>
            </div>
          ))}
        </div>
      </DndContext>

      {/* LeadContacts Section */}
      <div className="elevated pt-4">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-semibold text-zinc-100">Contatos do Negócio</h2>
          <button
            onClick={() => setContactForm({ contact: null, dealId: '' })}
            className="btn-secondary text-sm gap-1 hover:text-zinc-300"
          >
            <User className="w-3 h-3" />
            Adicionar Contato
          </button>
        </div>

        {leadContacts.length === 0 ? (
          <p className="text-sm text-zinc-500 text-center py-4">Nenhum contato cadastrado para este negócio</p>
        ) : (
          <div className="space-y-2">
            {leadContacts.map((contact) => (
              <div key={contact.id} className="flex items-center gap-3 px-3 py-2 rounded-md zinc-900/80 text-sm">
                <div className="flex items-center gap-2">
                  <User className="w-3 h-3 text-zinc-400" />
                  <span className="font-medium text-zinc-100">{contact.contact_name}</span>
                </div>
                {contact.contact_email && (
                  <span className="text-zinc-400 text-xs ml-2">
                    <Mail className="w-3 h-3 align-middle" /> {contact.contact_email}
                  </span>
                )}
                {contact.contact_phone && (
                  <span className="text-zinc-400 text-xs ml-2">
                    <Phone className="w-3 h-3 align-middle" /> {contact.contact_phone}
                  </span>
                )}
                {contact.role_title && (
                  <span className="text-zinc-500 text-xs ml-2">
                    <Link className="w-3 h-3 align-middle" /> {contact.role_title}
                  </span>
                )}
                {contact.notes && (
                  <span className="text-zinc-500 text-xs ml-2">
                    <FileText className="w-3 h-3 align-middle" /> {contact.notes}
                  </span>
                )}
              </div>
            ))}
          </div>
        )}

        <div className="mt-3 pt-3 border-t border-zinc-950">
          <p className="text-xs text-zinc-500">Adicione contatos para manter o histórico de relacionamento com cada negócio.</p>
        </div>
      </div>

      {/* Commissions Panel */}
      <div className="elevated">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-semibold text-zinc-100 flex items-center gap-2">
            <CreditCard className="w-4 h-4" />
            Painel de Comissões
          </h2>
        </div>

        {/* Totals by Currency/Month */}
        <div className="overflow-x-auto mb-4">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-zinc-800">
                <th className="table-header">Moeda</th>
                <th className="table-header">Mês</th>
                <th className="table-header text-right tabular-nums">Prevista</th>
                <th className="table-header text-right tabular-nums">Faturada</th>
                <th className="table-header text-right tabular-nums">Paga</th>
                <th className="table-header text-right tabular-nums">Total</th>
              </tr>
            </thead>
            <tbody>
              {Object.values(commissionTotals)
                .sort((a, b) => b.month.localeCompare(a.month) || a.currency.localeCompare(b.currency))
                .map((totals, i) => (
                  <tr key={i} className="border-t border-zinc-800/50 hover:bg-zinc-800/30">
                    <td className="table-cell font-medium">{totals.currency}</td>
                    <td className="table-cell text-zinc-400">{format(parseISO(totals.month + '-01'), 'MMM/yyyy', { locale: ptBR })}</td>
                    <td className="table-cell text-right text-amber-400 tabular-nums">{totals.prevista.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</td>
                    <td className="table-cell text-right text-blue-400 tabular-nums">{totals.faturada.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</td>
                    <td className="table-cell text-right text-emerald-400 tabular-nums">{totals.paga.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</td>
                    <td className="table-cell text-right font-medium tabular-nums">
                      {(totals.prevista + totals.faturada + totals.paga).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap gap-3 mb-4 p-3 zinc-900/30 rounded-md">
          <Select
            label="Moeda"
            options={[{ value: '', label: 'Todas' }, ...CURRENCIES.map(c => ({ value: c, label: c }))]}
            value={commissionFilters.currency}
            onValueChange={(v: string) => setCommissionFilters({ ...commissionFilters, currency: v })}
          />
          <Select
            label="Status"
            options={[{ value: '', label: 'Todos' }, { value: 'prevista', label: 'Prevista' }, { value: 'faturada', label: 'Faturada' }, { value: 'paga', label: 'Paga' }]}
            value={commissionFilters.status}
            onValueChange={(v: string) => setCommissionFilters({ ...commissionFilters, status: v })}
          />
          <Select
            label="Mês"
            options={[
              { value: '', label: 'Todos' },
              ...Array.from(new Set(commissions.map(c => c.expected_payment_date.slice(0, 7))))
                .sort()
                .reverse()
                .map(m => ({ value: m, label: format(parseISO(m + '-01'), 'MMM/yyyy', { locale: ptBR }) }))
            ]}
            value={commissionFilters.month}
            onValueChange={(v: string) => setCommissionFilters({ ...commissionFilters, month: v })}
          />
        </div>

        {/* Commissions Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-zinc-800">
                <th className="table-header">Negócio</th>
                <th className="table-header hidden md:table-cell">Cliente</th>
                <th className="table-header hidden lg:table-cell">Modelo</th>
                <th className="table-header text-right tabular-nums">Valor</th>
                <th className="table-header hidden lg:table-cell">Moeda</th>
                <th className="table-header text-right tabular-nums">% Comissão</th>
                <th className="table-header text-right tabular-nums">Comissão</th>
                <th className="table-header hidden xl:table-cell">Pagamento Previsto</th>
                <th className="table-header">Status</th>
                <th className="table-header w-32">Ações</th>
              </tr>
            </thead>
            <tbody>
              {filteredCommissions.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-8 text-center text-zinc-500 text-sm">Nenhuma comissão encontrada</td>
                </tr>
              ) : (
                filteredCommissions.map((commission) => (
                  <tr key={commission.id} className="border-t border-zinc-800/50 hover:bg-zinc-800/30">
                    <td className="table-cell font-medium text-zinc-100">#{commission.deal_id?.slice(0, 8)}</td>
                    <td className="table-cell hidden md:table-cell text-zinc-400">
                      {deals.find(d => d.id === commission.deal_id)?.client_name || '-'}
                    </td>
                    <td className="table-cell hidden lg:table-cell text-zinc-400">
                      {deals.find(d => d.id === commission.deal_id)?.boat_model || '-'}
                    </td>
                    <td className="table-cell text-right tabular-nums text-zinc-400">
                      {deals.find(d => d.id === commission.deal_id)?.deal_value?.toLocaleString('pt-BR', {
                        style: 'currency',
                        currency: deals.find(d => d.id === commission.deal_id)?.currency || 'BRL',
                        minimumFractionDigits: 0
                      }) || '-'}
                    </td>
                    <td className="table-cell hidden lg:table-cell text-center">
                      <Badge>{commission.currency}</Badge>
                    </td>
                    <td className="table-cell text-right tabular-nums text-zinc-400">
                      {deals.find(d => d.id === commission.deal_id)?.commission_rate || 5}%
                    </td>
                    <td className="table-cell text-right font-medium tabular-nums text-emerald-400">
                      {commission.commission_amount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                    </td>
                    <td className="table-cell hidden xl:table-cell text-center tabular-nums text-zinc-400">
                      {format(parseISO(commission.expected_payment_date), 'dd/MM/yyyy', { locale: ptBR })}
                    </td>
                    <td className="table-cell"><Badge>{commission.status}</Badge></td>
                    <td className="table-cell">
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => setCommissionModal(commission)}
                          className="p-1 text-zinc-500 hover:text-zinc-300 rounded hover:bg-zinc-800"
                          aria-label="Editar"
                        >
                          <Edit className="w-3 h-3" />
                        </button>
                        {commission.status !== 'paga' && (
                          <button
                            onClick={() => setLaunchToFinance(commission)}
                            className="p-1 text-zinc-500 hover:text-emerald-400 rounded hover:bg-zinc-800"
                            aria-label="Lançar no Financeiro"
                          >
                            <ArrowUpDown className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Deal Modal */}
      <Modal
        isOpen={!!dealModal}
        onClose={() => setDealModal(null)}
        title={dealModal ? (dealModal.id ? 'Editar Negócio' : 'Novo Negócio') : ''}
        size="lg"
      >
        {dealModal && <DealForm deal={dealModal} onSubmit={(data: Partial<DrakkarDeal>) => dealModal.id ? handleUpdateDeal(dealModal.id, data) : handleCreateDeal(data)} />}
      </Modal>

      {/* Commission Modal */}
      <Modal
        isOpen={!!commissionModal}
        onClose={() => setCommissionModal(null)}
        title="Editar Comissão"
        size="md"
      >
        {commissionModal && <CommissionForm commission={commissionModal} onSubmit={handleUpdateCommission} onCancel={() => setCommissionModal(null)} />}
      </Modal>

      {/* Launch to Finance Modal */}
      <Modal
        isOpen={!!launchToFinance}
        onClose={() => setLaunchToFinance(null)}
        title="Lançar Comissão no Financeiro Pessoal"
        size="md"
      >
        {launchToFinance && <LaunchToFinanceForm commission={launchToFinance} onSubmit={handleLaunchToFinance} onCancel={() => setLaunchToFinance(null)} />}
      </Modal>

      {/* Contact Modal */}
      <Modal
        isOpen={!!contactForm?.contact}
        onClose={() => setContactForm(null)}
        title={contactForm?.contact ? (contactForm.contact.id ? 'Editar Contato' : 'Novo Contato') : ''}
        size="md"
      >
        {contactForm && <ContactForm contact={contactForm.contact} onSubmit={handleCreateContact} />}
      </Modal>

      {/* Confirm Delete Modal */}
      <Modal
        isOpen={!!confirmDelete}
        onClose={() => setConfirmDelete(null)}
        title="Confirmar Exclusão"
        size="sm"
      >
        {confirmDelete && (
          <div className="space-y-4">
            <p className="text-zinc-300">Tem certeza que deseja excluir <strong className="text-zinc-100">{confirmDelete.name}</strong>?</p>
            <p className="text-xs text-zinc-500">Esta ação não pode ser desfeita.</p>
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setConfirmDelete(null)} className="btn-secondary">Cancelar</button>
              <button
                onClick={() => handleDeleteDeal(confirmDelete.id)}
                className="btn-primary bg-rose-500 text-white hover:bg-rose-600"
              >
                Excluir
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

// Deal Form
function DealForm({ deal, onSubmit }: { deal: DrakkarDeal; onSubmit: (data: Partial<DrakkarDeal>) => void }) {
  const [form, setForm] = useState({
    client_name: deal.client_name || '',
    country_region: deal.country_region || '',
    boat_model: deal.boat_model || '190',
    stage: deal.stage || 'lead',
    deal_value: deal.deal_value?.toString() || '',
    currency: deal.currency || 'BRL',
    commission_rate: deal.commission_rate?.toString() || '5',
    expected_payment_days: deal.expected_payment_days?.toString() || '30',
    notes: deal.notes || '',
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit({
      client_name: form.client_name,
      country_region: form.country_region || null,
      boat_model: form.boat_model,
      stage: form.stage as any,
      deal_value: form.deal_value ? parseFloat(form.deal_value) : null,
      currency: form.currency as any,
      commission_rate: form.commission_rate ? parseFloat(form.commission_rate) : null,
      expected_payment_days: form.expected_payment_days ? parseInt(form.expected_payment_days) : null,
      notes: form.notes || null,
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <Input label="Nome do Cliente" value={form.client_name} onChange={e => setForm({...form, client_name: e.target.value})} required />
      <Input label="País/Região" value={form.country_region} onChange={e => setForm({...form, country_region: e.target.value})} placeholder="Ex: Brasil, EUA, Europa" />

      <div className="grid grid-cols-2 gap-4">
        <Select<string>
          label="Modelo do Barco"
          options={['190', '255 CC', '300 CC'].map(m => ({ value: m, label: m }))}
          value={form.boat_model}
          onValueChange={(v: string) => setForm({...form, boat_model: v})}
        />
        <Select<DrakkarDeal['stage']>
          label="Estágio"
          options={STAGES.map(s => ({ value: s.value, label: s.label }))}
          value={form.stage}
          onValueChange={(v: DrakkarDeal['stage']) => setForm({...form, stage: v})}
        />
      </div>

      <div className="grid grid-cols-3 gap-4">
        <Input label="Valor do Negócio" type="number" step="0.01" value={form.deal_value} onChange={e => setForm({...form, deal_value: e.target.value})} placeholder="0.00" />
        <Select<DrakkarDeal['currency']>
          label="Moeda"
          options={CURRENCIES.map(c => ({ value: c, label: c }))}
          value={form.currency}
          onValueChange={(v: DrakkarDeal['currency']) => setForm({...form, currency: v})}
        />
        <Input label="% Comissão" type="number" step="0.01" value={form.commission_rate} onChange={e => setForm({...form, commission_rate: e.target.value})} />
      </div>

      <Input label="Prazo Estimado de Recebimento (dias)" type="number" value={form.expected_payment_days} onChange={e => setForm({...form, expected_payment_days: e.target.value})} />
      <Textarea label="Observações" value={form.notes} onChange={e => setForm({...form, notes: e.target.value})} rows={3} />

      <div className="flex justify-end gap-2 pt-4 border-t border-zinc-800">
        <button type="button" onClick={() => onSubmit({ _cancel: true } as any)} className="btn-secondary">Cancelar</button>
        <button type="submit" className="btn-primary">{deal.id ? 'Salvar' : 'Criar'}</button>
      </div>
    </form>
  );
}

// Commission Form
function CommissionForm({ commission, onSubmit, onCancel }: { commission: DrakkarCommission; onSubmit: (id: string, data: Partial<DrakkarCommission>) => void; onCancel: () => void }) {
  const [form, setForm] = useState({
    status: commission.status,
    expected_payment_date: commission.expected_payment_date,
    paid_at: commission.paid_at || '',
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit(commission.id, {
      status: form.status as any,
      expected_payment_date: form.expected_payment_date,
      paid_at: form.paid_at || null,
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <Select<DrakkarCommission['status']>
        label="Status"
        options={[
          { value: 'prevista', label: 'Prevista' },
          { value: 'faturada', label: 'Faturada' },
          { value: 'paga', label: 'Paga' },
        ]}
        value={form.status}
        onValueChange={(v: DrakkarCommission['status']) => setForm({...form, status: v})}
      />
      <DatePicker label="Data Prevista de Pagamento" value={form.expected_payment_date} onChange={v => setForm({...form, expected_payment_date: v})} required />
      {form.status === 'paga' && (
        <DatePicker label="Data Real do Pagamento" value={form.paid_at} onChange={v => setForm({...form, paid_at: v})} />
      )}
      <div className="flex justify-end gap-2 pt-4 border-t border-zinc-800">
        <button type="button" onClick={onCancel} className="btn-secondary">Cancelar</button>
        <button type="submit" className="btn-primary">Salvar</button>
      </div>
    </form>
  );
}

// Launch to Finance Form
function LaunchToFinanceForm({ commission, onSubmit, onCancel }: { commission: DrakkarCommission; onSubmit: (commission: DrakkarCommission, amountBRL: number, category: string) => void; onCancel: () => void }) {
  const [form, setForm] = useState({
    amount_brl: commission.commission_amount.toString(),
    due_date: commission.expected_payment_date,
    category: 'Comissão Drakkar',
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit(commission, parseFloat(form.amount_brl), form.category);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="p-3 zinc-900/80 rounded-md">
        <p className="text-xs text-zinc-500">Comissão Original</p>
        <p className="font-medium text-emerald-400 tabular-nums">
          {commission.commission_amount.toLocaleString('pt-BR', { style: 'currency', currency: commission.currency, minimumFractionDigits: 2 })}
        </p>
        <p className="text-xs text-zinc-500 mt-1">Data prevista: {format(parseISO(commission.expected_payment_date), 'dd/MM/yyyy', { locale: ptBR })}</p>
      </div>

      <Input label="Valor em BRL" type="number" step="0.01" value={form.amount_brl} onChange={e => setForm({...form, amount_brl: e.target.value})} required />
      <DatePicker label="Data de Vencimento" value={form.due_date} onChange={v => setForm({...form, due_date: v})} required />
      <Input label="Categoria" value={form.category} onChange={e => setForm({...form, category: e.target.value})} />

      <p className="text-xs text-zinc-500">
        Isso criará uma entrada no Financeiro Pessoal vinculada a esta comissão, impedindo lançamentos duplicados.
      </p>

      <div className="flex justify-end gap-2 pt-4 border-t border-zinc-800">
        <button type="button" onClick={onCancel} className="btn-secondary">Cancelar</button>
        <button type="submit" className="btn-primary">
          <ArrowUpDown className="w-3 h-3" />
          Lançar no Financeiro
        </button>
      </div>
    </form>
  );
}

// Contact Form
function ContactForm({ contact, onSubmit }: { contact: DrakkarDealContact | null; onSubmit: (data: Partial<DrakkarDealContact>) => void }) {
  const [form, setForm] = useState({
    contact_name: contact?.contact_name || '',
    contact_email: contact?.contact_email || '',
    contact_phone: contact?.contact_phone || '',
    role_title: contact?.role_title || '',
    notes: contact?.notes || '',
    deal_id: contact?.deal_id || '',
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit({
      contact_name: form.contact_name,
      contact_email: form.contact_email || null,
      contact_phone: form.contact_phone || null,
      role_title: form.role_title || null,
      notes: form.notes || null,
      deal_id: form.deal_id,
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <Input label="Nome do Contato" value={form.contact_name} onChange={e => setForm({...form, contact_name: e.target.value})} required />
      <Input label="Email" value={form.contact_email} onChange={e => setForm({...form, contact_email: e.target.value})} placeholder="Ex: joao@exemplo.com" />
      <Input label="Telefone" value={form.contact_phone} onChange={e => setForm({...form, contact_phone: e.target.value})} placeholder="Ex: +55 11 99999-9999" />
      <Input label="Cargo/Função" value={form.role_title} onChange={e => setForm({...form, role_title: e.target.value})} placeholder="Ex: Gerente Comercial" />
      <Textarea label="Observações" value={form.notes} onChange={e => setForm({...form, notes: e.target.value})} rows={3} />
      <div className="flex justify-end gap-2 pt-4 border-t border-zinc-800">
        <button type="button" onClick={() => onSubmit({ _cancel: true } as any)} className="btn-secondary">Cancelar</button>
        <button type="submit" className="btn-primary">{contact?.id ? 'Atualizar' : 'Salvar'}</button>
      </div>
    </form>
  );
}