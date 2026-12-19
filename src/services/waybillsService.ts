import { API_BASE_URL, apiRequest, getStoredToken } from './api';

export type WaybillStatus =
  | 'prepared'
  | 'dispatched'
  | 'partially_delivered'
  | 'delivered'
  | 'cancelled';

export interface WaybillItem {
  sn?: number;
  part_number?: string;
  description: string;
  qty_needed: number;
  qty_supplied: number;
  remarks?: string;
}

export interface Waybill {
  id: string;
  waybill_number: string;
  invoice_id?: string | null;
  invoice_number?: string | null;
  source_type?: string | null;
  source_id?: string | null;
  company: string;
  contact_name: string;
  contact_phone?: string;
  email?: string;
  delivery_address?: string;
  your_ref?: string;
  sales_person?: string;
  intro_text?: string;
  subject_line?: string;
  items: WaybillItem[];
  total_qty_delivered: number;
  delivered_by?: string;
  received_by?: string;
  received_date?: string | null;
  delivery_status: WaybillStatus;
  terms?: string;
  show_signature?: boolean;
  notes?: string;
  created_by_email?: string | null;
  last_emailed_at?: string | null;
  created_at: string;
  updated_at?: string;
}

export interface WaybillPayload {
  waybill_number?: string;
  auto_assign?: boolean;
  invoice_id?: string | null;
  invoice_number?: string | null;
  source_type?: string | null;
  source_id?: string | null;
  company: string;
  contact_name: string;
  contact_phone?: string;
  email?: string;
  delivery_address?: string;
  your_ref?: string;
  sales_person?: string;
  intro_text?: string;
  subject_line?: string;
  items: WaybillItem[];
  delivered_by?: string;
  received_by?: string;
  received_date?: string | null;
  delivery_status?: WaybillStatus;
  terms?: string;
  show_signature?: boolean;
  notes?: string;
}

export async function fetchNextWaybillNumber(): Promise<{
  data: { waybill_number: string; prefix: string };
}> {
  return apiRequest<{ data: { waybill_number: string; prefix: string } }>(
    '/api/admin/waybills/next-number'
  );
}

export async function fetchWaybills(params: {
  invoice_id?: string;
  status?: string;
  search?: string;
} = {}): Promise<{ data: Waybill[] }> {
  const qs = new URLSearchParams();
  if (params.invoice_id) qs.append('invoice_id', params.invoice_id);
  if (params.status) qs.append('status', params.status);
  if (params.search?.trim()) qs.append('search', params.search.trim());
  const q = qs.toString();
  return apiRequest<{ data: Waybill[] }>(`/api/admin/waybills${q ? `?${q}` : ''}`);
}

export async function createWaybill(
  payload: WaybillPayload
): Promise<{ data: Waybill; message: string }> {
  return apiRequest<{ data: Waybill; message: string }>('/api/admin/waybills', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateWaybill(
  id: string,
  payload: WaybillPayload
): Promise<{ data: Waybill; message: string }> {
  return apiRequest<{ data: Waybill; message: string }>(`/api/admin/waybills/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function sendWaybillEmail(
  id: string
): Promise<{ success: boolean; message: string; data: Waybill }> {
  return apiRequest<{ success: boolean; message: string; data: Waybill }>(
    `/api/admin/waybills/${id}/send-email`,
    { method: 'POST' }
  );
}

export async function openWaybillPdf(id: string, waybillNumber?: string): Promise<void> {
  const token = getStoredToken();
  const res = await fetch(`${API_BASE_URL}/api/admin/waybills/${id}/pdf`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) {
    throw new Error('Failed to generate Waybill PDF');
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const tab = window.open(url, '_blank', 'noopener');
  if (!tab) {
    const a = document.createElement('a');
    a.href = url;
    a.download = `Mandtech-Waybill-${waybillNumber || id}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
