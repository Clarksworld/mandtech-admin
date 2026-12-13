import { apiRequest } from './api';

export type DebtCategory = 'unpaid_invoice' | 'quote_only' | 'unbilled' | 'settled';

export interface ReceivableItem {
  row_key: string;
  job_kind: 'service_ticket' | 'yard_order' | 'final_invoice';
  job_ref: string;
  job_title: string;
  job_status: string;
  completed_at: string;
  company: string;
  contact_name: string;
  email: string;
  phone: string;
  source_type: string | null;
  source_id: string | null;
  service_ticket_id: string | null;
  debt_category: DebtCategory;
  invoice_id: string | null;
  invoice_number: string | null;
  doc_type: 'invoice' | 'quotation' | null;
  invoice_status: string | null;
  currency: string;
  total: number;
  amount_paid: number;
  balance_due: number;
  estimated_value: number;
  due_date: string | null;
  payment_terms: string | null;
  last_payment_at: string | null;
  last_reminder_at: string | null;
  days_since_completed: number;
  days_overdue: number;
  is_overdue: boolean;
}

export interface ReceivablesSummary {
  total_debt: number;
  overdue_total: number;
  overdue_count: number;
  unpaid_invoices_count: number;
  quote_only_count: number;
  partial_count: number;
  unbilled_count: number;
  unbilled_estimated_value: number;
  total_open_debt_jobs: number;
  settled_count: number;
  aging: {
    current_0_30: number;
    days_31_60: number;
    days_60_plus: number;
  };
}

export interface ReceivablesResponse {
  summary: ReceivablesSummary;
  data: ReceivableItem[];
}

export async function fetchReceivables(params: {
  filter?: string;
  search?: string;
} = {}): Promise<ReceivablesResponse> {
  const qs = new URLSearchParams();
  if (params.filter) qs.append('filter', params.filter);
  if (params.search?.trim()) qs.append('search', params.search.trim());
  const q = qs.toString();
  return apiRequest<ReceivablesResponse>(`/api/admin/receivables${q ? `?${q}` : ''}`);
}
