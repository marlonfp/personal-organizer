import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import type { DrakkarDeal, DrakkarCommission, DrakkarDealContact } from '../types';
import {
  Plus, Trash2, Edit,
  Anchor, DollarSign, GripVertical,
  ArrowUpDown, CreditCard, CheckCircle2,
  FileText, Send, XCircle,
  User, Mail, Phone, Link,
  Search, X, Globe
} from 'lucide-react';
import { format, isValid, parseISO } from 'date-fns';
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
import { Modal } from '../components/Modal';
import { FormField } from '../components/FormField';
import { FormSection, FormGrid, FormActions } from '../components/FormSection';
import { CountrySelect } from '../components/CountrySelect';
import { WorldHeatmap } from '../components/WorldHeatmap';
import { getCountryFlag, resolveCountry } from '../data/countries';
import { useFormPersistence, createFormStorageKey } from '../hooks/useFormPersistence';

const STAGES = [
  { value: 'lead', label: 'Lead', icon: Anchor },
  { value: 'proposta', label: 'Proposta', icon: FileText },
  { value: 'negociacao', label: 'Negociação', icon: Send },
  { value: 'pedido_fechado', label: 'Pedido Fechado', icon: CheckCircle2 },
  { value: 'perdido', label: 'Perdido', icon: XCircle },
] as const;

const CURRENCIES = ['BRL', 'USD', 'EUR'] as const;

interface DealFormData {
  client_name: string;
  country_region: string;
  boat_model: string;
  stage: string;
  deal_value: string;
  currency: string;
  commission_rate: string;
  expected_payment_days: string;
  notes: string;
  [key: string]: unknown;
}

interface ContactFormData {
  contact_name: string;
  contact_email: string;
  contact_phone: string;
  role_title: string;
  notes: string;
  deal_id: string;
  [key: string]: unknown;
}

interface CommissionFormData {
  status: string;
  expected_payment_date: string;
  paid_at: string;
  [key: string]: unknown;
}

interface LaunchToFinanceFormData {
  originalAmount: number;
  originalCurrency: string;
  expected_payment_date: string;
  amount_brl: string;
  due_date: string;
  category: string;
  [key: string]: unknown;
}

// Memoized initial data to prevent new object references on each render
const DEAL_INITIAL_DATA: DealFormData = {
  client_name: '',
  country_region: '',
  boat_model: '190',
  stage: 'lead',
  deal_value: '',
  currency: 'BRL',
  commission_rate: '5',
  expected_payment_days: '30',
  notes: '',
};

const CONTACT_INITIAL_DATA: ContactFormData = {
  contact_name: '',
  contact_email: '',
  contact_phone: '',
  role_title: '',
  notes: '',
  deal_id: '',
};

const COMMISSION_INITIAL_DATA: CommissionFormData = {
  status: 'prevista',
  expected_payment_date: '',
  paid_at: '',
};

const LAUNCH_TO_FINANCE_INITIAL_DATA: LaunchToFinanceFormData = {
  originalAmount: 0,
  originalCurrency: 'BRL',
  expected_payment_date: '',
  amount_brl: '',
  due_date: '',
  category: 'Comissão Drakkar',
};

function formatCommissionDate(value: string | null | undefined, pattern = 'dd/MM/yyyy') {
  const date = value && parseISO(value);
  return date && isValid(date) ? format(date, pattern, { locale: ptBR }) : 'Sem data';
}

function commissionMonth(value: string | null | undefined) {
  return value && isValid(parseISO(value)) ? value.slice(0, 7) : '';
}

function normalizeSearchText(value: string | null | undefined) {
  return (value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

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

const STAGE_CARD_STYLES: Record<DrakkarDeal['stage'], string> = {
  lead: 'bg-zinc-900 border-zinc-700/70 hover:border-zinc-500/70',
  proposta: 'bg-blue-500/10 border-blue-500/30 hover:border-blue-400/50',
  negociacao: 'bg-amber-500/10 border-amber-500/30 hover:border-amber-400/50',
  pedido_fechado: 'bg-emerald-500/10 border-emerald-500/30 hover:border-emerald-400/50',
  perdido: 'bg-rose-500/10 border-rose-500/30 hover:border-rose-400/50',
};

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

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`border rounded-xl shadow-xl p-3.5 transition-colors drag-item ${STAGE_CARD_STYLES[deal.stage] || STAGE_CARD_STYLES.lead} ${isDragging ? 'shadow-2xl shadow-black/80 scale-[1.02] ring-1 ring-indigo-500/50' : ''}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <h3 className="font-medium text-zinc-100 truncate">{deal.client_name}</h3>
            <Badge>{deal.boat_model}</Badge>
          </div>
          {deal.country_region && (() => {
            const country = resolveCountry(deal.country_region);
            return (
              <p className="text-xs text-zinc-400 mb-1 flex items-center gap-1.5 min-w-0">
                {country ? (
                  <>
                    <span className="text-sm leading-none flex-shrink-0" aria-hidden="true">
                      {getCountryFlag(country.code)}
                    </span>
                    <span className="truncate">{country.name}</span>
                  </>
                ) : (
                  <>
                    <Globe className="w-3 h-3 text-zinc-500 flex-shrink-0" />
                    <span className="truncate">{deal.country_region}</span>
                  </>
                )}
              </p>
            );
          })()}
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
  const [dealSearch, setDealSearch] = useState('');
  const [selectedCountryCode, setSelectedCountryCode] = useState<string | null>(null);

  const normalizedDealSearch = normalizeSearchText(dealSearch.trim());

  const searchFilteredDeals = useMemo(() => {
    if (!normalizedDealSearch) return deals;

    return deals.filter((deal) => {
      const stageLabel = STAGES.find((s) => s.value === deal.stage)?.label || '';
      const resolved = resolveCountry(deal.country_region);
      const searchableFields = [
        deal.client_name,
        deal.country_region,
        resolved?.name,
        resolved?.en,
        resolved?.code,
        deal.boat_model,
        deal.notes,
        deal.currency,
        deal.deal_value !== null ? String(deal.deal_value) : '',
        stageLabel,
      ];

      return searchableFields.some((field) =>
        normalizeSearchText(field).includes(normalizedDealSearch)
      );
    });
  }, [deals, normalizedDealSearch]);

  const filteredDeals = useMemo(() => {
    if (!selectedCountryCode) return searchFilteredDeals;
    return searchFilteredDeals.filter(
      (deal) => resolveCountry(deal.country_region)?.code === selectedCountryCode
    );
  }, [searchFilteredDeals, selectedCountryCode]);

  const dealsByStage = useMemo(() => {
    return STAGES.reduce((acc, stage) => {
      acc[stage.value] = filteredDeals.filter(d => d.stage === stage.value);
      return acc;
    }, {} as Record<string, DrakkarDeal[]>);
  }, [filteredDeals]);

  // Persistence hooks
  const dealStorageKey = createFormStorageKey('drakkar', 'deal');
  const {
    formData: dealFormData,
    updateField: updateDealField,
    clear: clearDealForm,
    reset: resetDealForm,
  } = useFormPersistence<DealFormData>({
    storageKey: dealStorageKey,
    initialData: DEAL_INITIAL_DATA,
  });

  const contactStorageKey = createFormStorageKey('drakkar', 'contact');
  const {
    formData: contactFormData,
    updateField: updateContactField,
    clear: clearContactForm,
    reset: resetContactForm,
  } = useFormPersistence<ContactFormData>({
    storageKey: contactStorageKey,
    initialData: CONTACT_INITIAL_DATA,
  });

  const commissionStorageKey = createFormStorageKey('drakkar', 'commission');
  const {
    formData: commissionFormData,
    updateField: updateCommissionField,
    clear: clearCommissionForm,
    reset: resetCommissionForm,
  } = useFormPersistence<CommissionFormData>({
    storageKey: commissionStorageKey,
    initialData: COMMISSION_INITIAL_DATA,
  });

  const launchToFinanceStorageKey = createFormStorageKey('drakkar', 'launchToFinance');
  const {
    formData: launchToFinanceFormData,
    updateField: updateLaunchToFinanceField,
    clear: clearLaunchToFinanceForm,
    reset: resetLaunchToFinanceForm,
  } = useFormPersistence<LaunchToFinanceFormData>({
    storageKey: launchToFinanceStorageKey,
    initialData: LAUNCH_TO_FINANCE_INITIAL_DATA,
  });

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
  const openDealModal = (deal?: DrakkarDeal | null) => {
    if (deal && deal.id) {
      resetDealForm();
      const resolvedCountry = resolveCountry(deal.country_region);
      Object.entries({
        client_name: deal.client_name || '',
        country_region: resolvedCountry ? resolvedCountry.name : (deal.country_region || ''),
        boat_model: deal.boat_model || '190',
        stage: deal.stage || 'lead',
        deal_value: deal.deal_value?.toString() || '',
        currency: deal.currency || 'BRL',
        commission_rate: deal.commission_rate?.toString() || '5',
        expected_payment_days: deal.expected_payment_days?.toString() || '30',
        notes: deal.notes || '',
      }).forEach(([key, value]) => {
        updateDealField(key as keyof DealFormData, value);
      });
      setDealModal(deal);
    } else {
      clearDealForm();
      setDealModal({ id: '', client_name: '', country_region: '', boat_model: '190', stage: 'lead', deal_value: null, currency: 'BRL', commission_rate: 5, expected_payment_days: 30, closed_at: null, notes: '', created_at: '', user_id: '' });
    }
  };

  const handleDealSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    const data = {
      client_name: dealFormData.client_name,
      country_region: dealFormData.country_region || null,
      boat_model: dealFormData.boat_model,
      stage: dealFormData.stage as any,
      deal_value: dealFormData.deal_value ? parseFloat(dealFormData.deal_value) : null,
      currency: dealFormData.currency as any,
      commission_rate: dealFormData.commission_rate ? parseFloat(dealFormData.commission_rate) : null,
      expected_payment_days: dealFormData.expected_payment_days ? parseInt(dealFormData.expected_payment_days) : null,
      notes: dealFormData.notes || null,
    };

    if (dealModal?.id) {
      const { error } = await supabase.from('drakkar_deals').update(data).eq('id', dealModal.id);
      if (!error) { loadData(); setDealModal(null); clearDealForm(); }
    } else {
      const { error } = await supabase.from('drakkar_deals').insert({
        ...data,
        user_id: user.id,
      } as any);
      if (!error) { loadData(); setDealModal(null); clearDealForm(); }
    }
  };

  const handleDeleteDeal = async (id: string) => {
    await supabase.from('drakkar_deals').delete().eq('id', id);
    loadData();
    setConfirmDelete(null);
  };

  // Commission actions
  const handleUpdateCommission = async (id: string, data: Partial<DrakkarCommission>) => {
    const { error } = await supabase.from('drakkar_commissions').update(data).eq('id', id);
    if (!error) { loadData(); setCommissionModal(null); }
  };

  const openCommissionModal = (commission: DrakkarCommission) => {
    resetCommissionForm();
    Object.entries({
      status: commission.status,
      expected_payment_date: commission.expected_payment_date,
      paid_at: commission.paid_at || '',
    }).forEach(([key, value]) => {
      updateCommissionField(key as keyof CommissionFormData, value);
    });
    setCommissionModal(commission);
  };

  const handleCommissionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commissionModal) return;

    const data = {
      status: commissionFormData.status as any,
      expected_payment_date: commissionFormData.expected_payment_date,
      paid_at: commissionFormData.paid_at || null,
    };

    await handleUpdateCommission(commissionModal.id, data);
    clearCommissionForm();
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

  const openLaunchToFinanceModal = (commission: DrakkarCommission) => {
    resetLaunchToFinanceForm();
    Object.entries({
      originalAmount: commission.commission_amount,
      originalCurrency: commission.currency,
      expected_payment_date: commission.expected_payment_date,
      amount_brl: commission.commission_amount.toString(),
      due_date: commission.expected_payment_date,
      category: 'Comissão Drakkar',
    }).forEach(([key, value]) => {
      updateLaunchToFinanceField(key as keyof LaunchToFinanceFormData, value as string);
    });
    setLaunchToFinance(commission);
  };

  const handleLaunchToFinanceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!launchToFinance) return;

    await handleLaunchToFinance(
      launchToFinance,
      parseFloat(launchToFinanceFormData.amount_brl),
      launchToFinanceFormData.category
    );
    clearLaunchToFinanceForm();
  };

  // Contact actions
  const openContactModal = (contact?: DrakkarDealContact | null, dealId?: string) => {
    if (contact && contact.id) {
      resetContactForm();
      Object.entries({
        contact_name: contact.contact_name || '',
        contact_email: contact.contact_email || '',
        contact_phone: contact.contact_phone || '',
        role_title: contact.role_title || '',
        notes: contact.notes || '',
        deal_id: contact.deal_id || '',
      }).forEach(([key, value]) => {
        updateContactField(key as keyof ContactFormData, value);
      });
      setContactForm({ contact, dealId: contact.deal_id });
    } else {
      clearContactForm();
      if (dealId) updateContactField('deal_id', dealId);
      setContactForm({ contact: { id: '', contact_name: '', contact_email: '', contact_phone: '', role_title: '', notes: '', deal_id: dealId || '', user_id: '', created_at: '' }, dealId: dealId || '' });
    }
  };

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    const data = {
      contact_name: contactFormData.contact_name,
      contact_email: contactFormData.contact_email || null,
      contact_phone: contactFormData.contact_phone || null,
      role_title: contactFormData.role_title || null,
      notes: contactFormData.notes || null,
      deal_id: contactFormData.deal_id,
    };

    if (contactForm?.contact?.id) {
      const { error } = await supabase.from('drakkar_deal_contacts').update(data).eq('id', contactForm.contact.id);
      if (!error) { loadData(); setContactForm(null); clearContactForm(); }
    } else {
      const { error } = await supabase.from('drakkar_deal_contacts').insert({
        ...data,
        user_id: user.id,
      } as any);
      if (!error) { loadData(); setContactForm(null); clearContactForm(); }
    }
  };


  // Commission totals by currency and month
  const commissionTotals = commissions.reduce((acc, c) => {
    const month = commissionMonth(c.expected_payment_date); // YYYY-MM
    const key = `${c.currency}-${month}`;
    if (!acc[key]) acc[key] = { currency: c.currency, month, prevista: 0, faturada: 0, paga: 0 };
    acc[key][c.status] += c.commission_amount;
    return acc;
  }, {} as Record<string, { currency: string; month: string; prevista: number; faturada: number; paga: number }>);

  const filteredCommissions = commissions.filter(c => {
    if (commissionFilters.currency && c.currency !== commissionFilters.currency) return false;
    if (commissionFilters.status && c.status !== commissionFilters.status) return false;
    if (commissionFilters.month && commissionMonth(c.expected_payment_date) !== commissionFilters.month) return false;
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
          onClick={() => openDealModal()}
          className="btn-primary gap-2"
        >
          <Plus className="w-4 h-4" />
          Novo Negócio
        </button>
      </header>

      {/* Deal Search */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={dealSearch}
            onChange={(e) => setDealSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape' && dealSearch) {
                setDealSearch('');
              }
            }}
            placeholder="Pesquisar cards em todas as etapas..."
            aria-label="Pesquisar cards em todas as etapas"
            className="input pl-10 pr-10"
          />
          {dealSearch && (
            <button
              type="button"
              onClick={() => setDealSearch('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-zinc-500 hover:text-zinc-200 rounded hover:bg-zinc-800 transition-colors"
              aria-label="Limpar pesquisa"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
        {(normalizedDealSearch || selectedCountryCode) && (
          <p className="text-xs text-zinc-400 tabular-nums">
            {filteredDeals.length} {filteredDeals.length === 1 ? 'card encontrado' : 'cards encontrados'} de {deals.length}
          </p>
        )}
      </div>

      {/* World Heatmap */}
      <WorldHeatmap
        deals={searchFilteredDeals}
        selectedCountryCode={selectedCountryCode}
        onSelectCountry={setSelectedCountryCode}
        isFilteredBySearch={Boolean(normalizedDealSearch)}
      />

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
                className="min-h-[400px] rounded-md p-2 space-y-3 bg-zinc-900/40 border border-zinc-800/60"
                role="list"
                aria-label={`Coluna ${stage.label}`}
              >
                {dealsByStage[stage.value]?.map((deal) => (
                  <SortableDealCard
                    key={deal.id}
                    deal={deal}
                    onEdit={openDealModal}
                    onDelete={d => setConfirmDelete({ type: 'deal', id: d.id, name: d.client_name })}
                  />
                ))}
                {dealsByStage[stage.value]?.length === 0 && (
                  <p className="text-xs text-zinc-500 text-center py-8">
                    {normalizedDealSearch || selectedCountryCode ? 'Nenhum card encontrado' : 'Arraste negócios para cá'}
                  </p>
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
            onClick={() => openContactModal()}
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
                    <td className="table-cell text-zinc-400">{formatCommissionDate(totals.month, 'MMM/yyyy')}</td>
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
          <FormField
            label="Moeda"
            type="select"
            value={commissionFilters.currency}
            onChange={(v: string) => setCommissionFilters({ ...commissionFilters, currency: v })}
            options={[{ value: '', label: 'Todas' }, ...CURRENCIES.map(c => ({ value: c, label: c }))]}
          />
          <FormField
            label="Status"
            type="select"
            value={commissionFilters.status}
            onChange={(v: string) => setCommissionFilters({ ...commissionFilters, status: v })}
            options={[{ value: '', label: 'Todos' }, { value: 'prevista', label: 'Prevista' }, { value: 'faturada', label: 'Faturada' }, { value: 'paga', label: 'Paga' }]}
          />
          <FormField
            label="Mês"
            type="select"
            value={commissionFilters.month}
            onChange={(v: string) => setCommissionFilters({ ...commissionFilters, month: v })}
            options={[
              { value: '', label: 'Todos' },
              ...Array.from(new Set(Object.values(commissionTotals).map(t => t.month).filter(Boolean)))
                .sort()
                .reverse()
                .map(m => ({ value: m, label: formatCommissionDate(m, 'MMM/yyyy') }))
            ]}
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
                      {formatCommissionDate(commission.expected_payment_date)}
                    </td>
                    <td className="table-cell"><Badge>{commission.status}</Badge></td>
                    <td className="table-cell">
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => openCommissionModal(commission)}
                          className="p-1 text-zinc-500 hover:text-zinc-300 rounded hover:bg-zinc-800"
                          aria-label="Editar"
                        >
                          <Edit className="w-3 h-3" />
                        </button>
                        {commission.status !== 'paga' && (
                          <button
                            onClick={() => openLaunchToFinanceModal(commission)}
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
        onClose={() => {
          setDealModal(null);
          clearDealForm();
        }}
        title={dealModal ? (dealModal.id ? 'Editar Negócio' : 'Novo Negócio') : ''}
        size="lg"
      >
        <form onSubmit={handleDealSubmit} className="space-y-4">
          <FormSection title="Informações do Cliente">
            <FormField
              label="Nome do Cliente"
              value={dealFormData.client_name}
              onChange={(v: string) => updateDealField('client_name', v)}
              required
            />
            <CountrySelect
              label="País"
              value={dealFormData.country_region}
              onChange={(v: string) => updateDealField('country_region', v)}
              placeholder="Selecione um país..."
              hint="Usado no mapa mundi heatmap de cards por país."
            />
          </FormSection>

          <FormSection title="Detalhes do Negócio">
            <FormGrid cols={2}>
              <FormField
                label="Modelo do Barco"
                type="select"
                value={dealFormData.boat_model}
                onChange={(v: string) => updateDealField('boat_model', v)}
                options={['190', '255 CC', '300 CC'].map(m => ({ value: m, label: m }))}
              />
              <FormField
                label="Estágio"
                type="select"
                value={dealFormData.stage}
                onChange={(v: string) => updateDealField('stage', v as any)}
                options={STAGES.map(s => ({ value: s.value, label: s.label }))}
                required
              />
            </FormGrid>
            <FormGrid cols={3}>
              <FormField
                label="Valor do Negócio (BRL)"
                type="number"
                step="0.01"
                value={dealFormData.deal_value}
                onChange={(v: string) => updateDealField('deal_value', v)}
                placeholder="0.00"
                required
              />
              <FormField
                label="Moeda"
                type="select"
                value={dealFormData.currency}
                onChange={(v: string) => updateDealField('currency', v as any)}
                options={CURRENCIES.map(c => ({ value: c, label: c }))}
                required
              />
              <FormField
                label="% Comissão"
                type="number"
                step="0.01"
                value={dealFormData.commission_rate}
                onChange={(v: string) => updateDealField('commission_rate', v)}
                required
              />
            </FormGrid>
            <FormField
              label="Prazo Estimado de Recebimento (dias)"
              type="number"
              value={dealFormData.expected_payment_days}
              onChange={(v: string) => updateDealField('expected_payment_days', v)}
              required
            />
            <FormField
              label="Observações"
              type="textarea"
              value={dealFormData.notes}
              onChange={(v: string) => updateDealField('notes', v)}
              rows={3}
            />
          </FormSection>

          <FormActions>
            <button type="button" onClick={() => {
              setDealModal(null);
              clearDealForm();
            }} className="btn-secondary">Cancelar</button>
            <button type="submit" className="btn-primary">{dealModal?.id ? 'Salvar' : 'Criar'}</button>
          </FormActions>
        </form>
      </Modal>

      {/* Commission Modal */}
      <Modal
        isOpen={!!commissionModal}
        onClose={() => {
          setCommissionModal(null);
          clearCommissionForm();
        }}
        title="Editar Comissão"
        size="md"
      >
        <form onSubmit={handleCommissionSubmit} className="space-y-4">
          <FormSection title="Dados da Comissão">
            <FormField
              label="Status"
              type="select"
              value={commissionFormData.status}
              onChange={(v: string) => updateCommissionField('status', v as any)}
              options={[
                { value: 'prevista', label: 'Prevista' },
                { value: 'faturada', label: 'Faturada' },
                { value: 'paga', label: 'Paga' },
              ]}
              required
            />
            <DatePicker
              label="Data Prevista de Pagamento"
              value={commissionFormData.expected_payment_date}
              onChange={v => updateCommissionField('expected_payment_date', v)}
              required
            />
            {commissionFormData.status === 'paga' && (
              <DatePicker
                label="Data Real do Pagamento"
                value={commissionFormData.paid_at}
                onChange={v => updateCommissionField('paid_at', v)}
              />
            )}
          </FormSection>

          <FormActions>
            <button type="button" onClick={() => {
              setCommissionModal(null);
              clearCommissionForm();
            }} className="btn-secondary">Cancelar</button>
            <button type="submit" className="btn-primary">Salvar</button>
          </FormActions>
        </form>
      </Modal>

      {/* Launch to Finance Modal */}
      <Modal
        isOpen={!!launchToFinance}
        onClose={() => {
          setLaunchToFinance(null);
          clearLaunchToFinanceForm();
        }}
        title="Lançar Comissão no Financeiro Pessoal"
        size="md"
      >
        <form onSubmit={handleLaunchToFinanceSubmit} className="space-y-4">
          <FormSection title="Detalhes da Comissão">
            <div className="p-3 zinc-900/80 rounded-md">
              <p className="text-xs text-zinc-500">Comissão Original</p>
              <p className="font-medium text-emerald-400 tabular-nums">
                {launchToFinanceFormData.originalAmount.toLocaleString('pt-BR', { style: 'currency', currency: launchToFinanceFormData.originalCurrency, minimumFractionDigits: 2 })}
              </p>
              <p className="text-xs text-zinc-500 mt-1">
                Data prevista: {formatCommissionDate(launchToFinance?.expected_payment_date)}
              </p>
            </div>
          </FormSection>

          <FormSection title="Lançar no Financeiro">
            <FormField
              label="Valor em BRL"
              type="number"
              step="0.01"
              value={launchToFinanceFormData.amount_brl}
              onChange={(v: string) => updateLaunchToFinanceField('amount_brl', v)}
              required
            />
            <DatePicker
              label="Data de Vencimento"
              value={launchToFinanceFormData.due_date}
              onChange={v => updateLaunchToFinanceField('due_date', v)}
              required
            />
            <FormField
              label="Categoria"
              value={launchToFinanceFormData.category}
              onChange={(v: string) => updateLaunchToFinanceField('category', v)}
              required
            />
            <p className="text-xs text-zinc-500">
              Isso criará uma entrada no Financeiro Pessoal vinculada a esta comissão, impedindo lançamentos duplicados.
            </p>
          </FormSection>

          <FormActions>
            <button type="button" onClick={() => {
              setLaunchToFinance(null);
              clearLaunchToFinanceForm();
            }} className="btn-secondary">Cancelar</button>
            <button type="submit" className="btn-primary">
              <ArrowUpDown className="w-3 h-3" />
              Lançar no Financeiro
            </button>
          </FormActions>
        </form>
      </Modal>

      {/* Contact Modal */}
      <Modal
        isOpen={!!contactForm?.contact}
        onClose={() => {
          setContactForm(null);
          clearContactForm();
        }}
        title={contactForm?.contact ? (contactForm.contact.id ? 'Editar Contato' : 'Novo Contato') : ''}
        size="md"
      >
        <form onSubmit={handleContactSubmit} className="space-y-4">
          <FormSection title="Dados do Contato">
            <FormField
              label="Nome do Contato"
              value={contactFormData.contact_name}
              onChange={(v: string) => updateContactField('contact_name', v)}
              required
            />
            <FormField
              label="Email"
              value={contactFormData.contact_email}
              onChange={(v: string) => updateContactField('contact_email', v)}
              placeholder="Ex: joao@exemplo.com"
            />
            <FormField
              label="Telefone"
              value={contactFormData.contact_phone}
              onChange={(v: string) => updateContactField('contact_phone', v)}
              placeholder="Ex: +55 11 99999-9999"
            />
            <FormField
              label="Cargo/Função"
              value={contactFormData.role_title}
              onChange={(v: string) => updateContactField('role_title', v)}
              placeholder="Ex: Gerente Comercial"
            />
            <FormField
              label="Observações"
              type="textarea"
              value={contactFormData.notes}
              onChange={(v: string) => updateContactField('notes', v)}
              rows={3}
            />
          </FormSection>

          <FormActions>
            <button type="button" onClick={() => {
              setContactForm(null);
              clearContactForm();
            }} className="btn-secondary">Cancelar</button>
            <button type="submit" className="btn-primary">{contactForm?.contact?.id ? 'Atualizar' : 'Salvar'}</button>
          </FormActions>
        </form>
      </Modal>

      {/* Confirm Delete Modal */}
      <Modal
        isOpen={!!confirmDelete}
        onClose={() => {
          setConfirmDelete(null);
        }}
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