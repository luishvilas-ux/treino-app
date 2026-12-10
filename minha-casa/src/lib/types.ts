/** Tipos de domínio (espelham as tabelas em supabase/migrations). */
export type Uuid = string;
export type Money = string | number; // numeric(14,2) chega como string ou number

export type Profile = {
  id: Uuid; full_name: string; email: string | null; active_family_id: Uuid | null;
  theme: "system" | "light" | "dark"; hide_values: boolean;
};
export type Family = { id: Uuid; name: string; created_at: string };
export type Member = {
  id: Uuid; family_id: Uuid; user_id: Uuid | null; display_name: string; role: "admin" | "member";
  permissions: Record<string, boolean>; color: string; active: boolean; created_at: string;
};
export type Category = {
  id: Uuid; family_id: Uuid; parent_id: Uuid | null; kind: "income" | "expense"; name: string;
  icon: string | null; color: string | null; system_key: string | null; archived: boolean;
};
export type AccountType = "checking" | "savings" | "wallet" | "cash" | "investment";
export type Account = {
  id: Uuid; family_id: Uuid; name: string; type: AccountType; institution: string | null;
  initial_balance: Money; initial_balance_date: string; color: string | null; archived: boolean;
  include_in_total: boolean; visibility: "shared" | "private"; owner_member_id: Uuid | null;
};
export type AccountBalance = Account & { balance: Money };
export type CreditCard = {
  id: Uuid; family_id: Uuid; name: string; institution: string | null; holder_member_id: Uuid | null;
  credit_limit: Money; closing_day: number; due_day: number; default_account_id: Uuid | null;
  color: string | null; archived: boolean;
};
export type CardSummary = CreditCard & { limit_used: Money; limit_available: Money };
export type InvoiceStatus = "open" | "closed" | "overdue" | "paid";
export type Invoice = {
  id: Uuid; family_id: Uuid; card_id: Uuid; card_name: string; reference_month: string; closing_date: string;
  due_date: string; paid_at: string | null; total: Money; paid_amount: Money; status: InvoiceStatus;
};
export const INVOICE_STATUS_LABEL: Record<InvoiceStatus, string> = { open: "Aberta", closed: "Fechada", overdue: "Vencida", paid: "Paga" };
export type TransactionKind = "income" | "expense" | "refund";
export type TransactionStatus = "pending" | "paid" | "canceled";
export type Transaction = {
  id: Uuid; family_id: Uuid; kind: TransactionKind; description: string; amount: Money;
  category_id: Uuid | null; account_id: Uuid | null; card_id: Uuid | null; invoice_id: Uuid | null;
  member_id: Uuid | null; payment_method: string | null; launch_date: string; competence_date: string;
  due_date: string | null; paid_date: string | null; status: TransactionStatus; is_fixed: boolean;
  is_essential: boolean; installment_group_id: Uuid | null; installment_number: number | null;
  installment_total: number | null; recurrence_id: Uuid | null; occurrence_date: string | null; source_type: string; source_id: Uuid | null;
  vehicle_id: Uuid | null; notes: string | null; visibility: "shared" | "private";
  created_by: Uuid | null; updated_by: Uuid | null; created_at: string; updated_at: string;
};
export type Notification = {
  id: Uuid; family_id: Uuid; type: string; severity: "info" | "warning" | "danger"; title: string;
  body: string | null; link: string | null; due_date: string | null; read_at: string | null; created_at: string;
};
export type DashboardSummary = {
  period: { start: string; end: string; prev_start: string; prev_end: string };
  income: number; expense: number; balance: number; prev_income: number; prev_expense: number;
  cash_in: number; cash_out: number; accounts_total: number;
  accounts: Array<{ id: Uuid; name: string; type: AccountType; balance: number; color: string | null }>;
  payable: number; receivable: number; overdue_total: number; overdue_count: number;
  upcoming: Array<{ id: Uuid; description: string; amount: number; due_date: string; kind: TransactionKind }>;
  invoices: Array<{ id: Uuid; card: string; due_date: string; total: number; paid: number; status: string }>;
  by_category: Array<{ category: string; color: string; amount: number }>;
  monthly: Array<{ month: string; income: number; expense: number }>;
  vehicles_month: number;
  tasks: { pending: number; overdue: number; today: number };
  events: Array<{ id: Uuid; title: string; starts_at: string; category: string }>;
  goals: Array<{ id: Uuid; name: string; target: number; saved: number }>;
  budgets: Array<{ category: string; planned: number; spent: number }>;
};

export const ACCOUNT_TYPE_LABEL: Record<AccountType, string> = {
  checking: "Conta corrente", savings: "Poupança", wallet: "Carteira digital", cash: "Dinheiro", investment: "Investimentos",
};
export const PAYMENT_METHOD_LABEL: Record<string, string> = {
  pix: "Pix", debit: "Débito", credit: "Crédito", cash: "Dinheiro", boleto: "Boleto",
  transfer: "Transferência", auto_debit: "Débito automático", other: "Outro",
};
export const STATUS_LABEL: Record<TransactionStatus, string> = { pending: "Pendente", paid: "Pago", canceled: "Cancelado" };
export const MODULES: Record<string, string> = {
  finance: "Financeiro", vehicles: "Veículos", home: "Rotinas", agenda: "Agenda", shopping: "Compras",
  assets: "Patrimônio", goals: "Metas", documents: "Documentos", reports: "Relatórios",
};

// ------------------------------- Veículos ----------------------------------
export type Vehicle = {
  id: Uuid; family_id: Uuid; nickname: string; vehicle_type: string; brand: string | null; model: string | null;
  version: string | null; manufacture_year: number | null; model_year: number | null; plate: string | null;
  renavam: string | null; color: string | null; fuel_type: string; tank_capacity: Money | null;
  acquisition_date: string | null; acquisition_value: Money | null; acquisition_odometer: Money; current_odometer: Money;
  market_value: Money | null; owner_member_id: Uuid | null; status: "active" | "sold" | "inactive"; notes: string | null;
};
export type FuelLogRow = {
  id: Uuid; vehicle_id: Uuid; filled_at: string; odometer: Money; fuel_type: string; liters: Money; price_per_liter: Money;
  total_amount: Money; full_tank: boolean; station: string | null; payment_method: string | null; account_id: Uuid | null;
  card_id: Uuid | null; member_id: Uuid | null; notes: string | null;
};
export type MaintenanceRow = {
  id: Uuid; vehicle_id: Uuid; service_date: string; odometer: Money | null; maintenance_type: string; kind: "preventive" | "corrective";
  description: string | null; parts: string | null; parts_cost: Money; labor_cost: Money; total_cost: Money; provider: string | null;
  warranty_until: string | null; payment_method: string | null; account_id: Uuid | null; card_id: Uuid | null; paid: boolean; notes: string | null;
};
export type PlanStatus = {
  id: Uuid; vehicle_id: Uuid; maintenance_type: string; label: string; interval_km: Money | null; interval_months: number | null;
  alert_km_before: Money; alert_days_before: number; last_done_date: string | null; last_done_odometer: Money | null;
  current_odometer: Money; next_date: string | null; next_odometer: Money | null; plan_status: "unknown" | "overdue" | "due_soon" | "ok";
};
export type VehicleExpenseRow = {
  id: Uuid; vehicle_id: Uuid; expense_type: string; description: string | null; amount: Money; expense_date: string;
  due_date: string | null; paid_date: string | null; status: TransactionStatus; payment_method: string | null;
  account_id: Uuid | null; card_id: Uuid | null; document_number: string | null; valid_until: string | null; notes: string | null;
};

export const VEHICLE_TYPE_LABEL: Record<string, string> = { car: "Carro", motorcycle: "Moto", truck: "Caminhão", van: "Van/Utilitário", other: "Outro" };
export const VEHICLE_FUEL_LABEL: Record<string, string> = {
  gasoline: "Gasolina", ethanol: "Etanol", flex: "Flex", diesel: "Diesel", gnv: "GNV", electric: "Elétrico", hybrid: "Híbrido",
};
export const FUEL_LABEL: Record<string, string> = {
  gasoline: "Gasolina comum", gasoline_premium: "Gasolina aditivada/premium", ethanol: "Etanol", diesel: "Diesel",
  gnv: "GNV", electric: "Elétrico (kWh)", other: "Outro",
};
export const MAINTENANCE_TYPE_LABEL: Record<string, string> = {
  oil_change: "Troca de óleo", oil_filter: "Filtro de óleo", air_filter: "Filtro de ar", fuel_filter: "Filtro de combustível",
  tires: "Pneus", alignment: "Alinhamento e balanceamento", brakes: "Freios", battery: "Bateria", suspension: "Suspensão",
  belts: "Correias", spark_plugs: "Velas", brake_fluid: "Fluido de freio", coolant: "Arrefecimento", revision: "Revisão",
  wash: "Lavagem/estética", mechanical: "Mecânica geral", other: "Outro",
};
export const VEHICLE_EXPENSE_LABEL: Record<string, string> = {
  ipva: "IPVA", licensing: "Licenciamento", insurance: "Seguro", assistance: "Assistência 24h", financing: "Financiamento",
  fine: "Multa", toll: "Pedágio", parking: "Estacionamento", wash: "Lavagem", accessory: "Acessório", other: "Outro",
};
