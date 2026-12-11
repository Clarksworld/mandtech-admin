import { apiRequest } from './api';

export interface LineItem {
  id?: string;
  sn?: number;
  part_number?: string;
  product_name?: string;
  description?: string;
  qty: number;
  unit_price: number;
  total?: number;
}

export interface Invoice {
  id: string;
  invoice_number: string;
  doc_type?: 'quotation' | 'invoice';
  company: string;
  contact_name: string;
  contact_phone?: string;
  email: string;
  billing_address?: string;
  sales_person?: string;
  client_ref?: string;
  bank_details?: string;
  amount_in_words?: string;
  terms?: string;
  line_items: LineItem[];
  discount_pct: number;
  vat_rate_pct: number;
  delivery_terms: string;
  subtotal: number;
  discount_amount: number;
  vat_amount: number;
  total: number;
  currency: string;
  status: 'draft' | 'sent' | 'paid' | 'cancelled';
  show_signature?: boolean;
  source_type?: string | null;
  source_id?: string | null;
  created_by?: string | null;
  created_by_email?: string | null;
  notes?: string;
  created_at: string;
  updated_at?: string;
}

export interface InvoicesResponse {
  data: Invoice[];
  total: number;
  page: number;
  limit: number;
  pages: number;
}

export async function fetchInvoices(params: {
  status?: string;
  page?: number;
  limit?: number;
} = {}): Promise<InvoicesResponse> {
  const query = new URLSearchParams();
  if (params.status) query.append('status', params.status);
  if (params.page) query.append('page', String(params.page));
  if (params.limit) query.append('limit', String(params.limit));

  const qs = query.toString();
  return apiRequest<InvoicesResponse>(`/api/admin/invoices${qs ? `?${qs}` : ''}`);
}

export async function fetchNextInvoiceNumber(
  docType: 'quotation' | 'invoice' = 'quotation',
  templateMode?: 'parts' | 'leasing'
): Promise<{ data: { invoice_number: string; prefix: string } }> {
  const query = new URLSearchParams({ doc_type: docType });
  if (templateMode) query.append('template_mode', templateMode);
  return apiRequest<{ data: { invoice_number: string; prefix: string } }>(
    `/api/admin/invoices/next-number?${query.toString()}`
  );
}

export async function fetchInvoicesBySource(
  sourceType: string,
  sourceId: string
): Promise<{ data: Invoice[] }> {
  const query = new URLSearchParams({
    source_type: sourceType,
    source_id: sourceId,
  });
  return apiRequest<{ data: Invoice[] }>(`/api/admin/invoices/by-source?${query.toString()}`);
}

export async function createInvoice(payload: {
  invoice_id?: string | null;
  doc_type?: 'quotation' | 'invoice';
  template_mode?: 'parts' | 'leasing';
  invoice_number?: string;
  auto_assign_number?: boolean;
  allow_auto_bump?: boolean;
  source_type?: string | null;
  source_id?: string | null;
  company: string;
  contact_name: string;
  contact_phone?: string;
  email: string;
  billing_address?: string;
  sales_person?: string;
  client_ref?: string;
  bank_details?: string;
  amount_in_words?: string;
  terms?: string;
  line_items: LineItem[];
  discount_pct?: number;
  vat_rate_pct?: number;
  delivery_terms?: string;
  currency?: string;
  notes?: string;
  status?: string;
  show_signature?: boolean;
}): Promise<{ data: Invoice }> {
  return apiRequest<{ data: Invoice }>('/api/admin/invoices', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateInvoiceStatus(id: string, status: string): Promise<{ data: Invoice }> {
  return apiRequest<{ data: Invoice }>(`/api/admin/invoices/${id}/status`, {
    method: 'PUT',
    body: JSON.stringify({ status }),
  });
}

export async function fetchInvoiceById(id: string): Promise<{ data: Invoice }> {
  return apiRequest<{ data: Invoice }>(`/api/admin/invoices/${id}`);
}

export async function sendInvoiceEmail(id: string): Promise<{
  success: boolean;
  message: string;
  pdf_url: string;
  data: Invoice;
}> {
  return apiRequest<{ success: boolean; message: string; pdf_url: string; data: Invoice }>(
    `/api/admin/invoices/${id}/send-email`,
    { method: 'POST' }
  );
}
