// SaaS & Ideias
export interface SaasIdea {
  id: string;
  user_id: string;
  title: string;
  problem_statement: string;
  target_audience: string;
  monetization_model: string;
  potential_score: number; // 1-5
  effort_score: number; // 1-5
  status: 'nova' | 'validando' | 'descartada' | 'promovida';
  promoted_project_id: string | null;
  created_at: string;
}

export interface SaasProject {
  id: string;
  user_id: string;
  name: string;
  description: string | null;
  status: 'ideia' | 'mvp' | 'em_desenvolvimento' | 'producao' | 'pausado';
  repo_url: string | null;
  deploy_url: string | null;
  mrr_target: number | null;
  priority: number; // 1-3
  created_at: string;
  updated_at: string;
}

export interface SaasTask {
  id: string;
  user_id: string;
  project_id: string;
  title: string;
  category: 'feature' | 'bug' | 'infra' | 'marketing';
  priority: 'alta' | 'media' | 'baixa';
  is_done: boolean;
  due_date: string | null;
  notes: string | null;
  created_at: string;
}

// Drakkar CRM
export interface DrakkarDealContact {
  id: string;
  user_id: string;
  deal_id: string;
  contact_name: string;
  contact_email: string | null;
  contact_phone: string | null;
  role_title: string | null;
  notes: string | null;
  created_at: string;
}

export interface DrakkarDeal {
  id: string;
  user_id: string;
  client_name: string;
  country_region: string | null;
  boat_model: string;
  stage: 'lead' | 'proposta' | 'negociacao' | 'pedido_fechado' | 'perdido';
  deal_value: number | null;
  currency: 'BRL' | 'USD' | 'EUR';
  commission_rate: number | null;
  expected_payment_days: number | null;
  closed_at: string | null;
  notes: string | null;
  created_at: string;
}

export interface DrakkarCommission {
  id: string;
  user_id: string;
  deal_id: string;
  commission_amount: number;
  currency: 'BRL' | 'USD' | 'EUR';
  expected_payment_date: string;
  status: 'prevista' | 'faturada' | 'paga';
  paid_at: string | null;
  created_at: string;
}

// Financeiro Pessoal
export interface FinancialSettings {
  user_id: string;
  initial_balance: number;
  initial_balance_date: string;
}

export interface FinancialTransaction {
  id: string;
  user_id: string;
  description: string;
  type: 'entrada' | 'saida';
  category: string;
  amount: number;
  due_date: string;
  is_recurring: boolean;
  recurrence_group_id: string | null;
  recurrence_months: number | null;
  is_paid: boolean;
  commission_id: string | null;
  created_at: string;
}

// UI Types
export interface CashflowMonth {
  month: number;
  year: number;
  initial_balance: number;
  entries: number;
  recurring_exits: number;
  non_recurring_exits: number;
  monthly_result: number;
  final_balance: number;
}

export interface CashflowMatrix {
  months: CashflowMonth[];
  initial_balance: number;
  initial_balance_date: string;
}
