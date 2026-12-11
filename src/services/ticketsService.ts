import { apiRequest } from './api';
import type { ServiceTicket, ServiceTicketStatus } from './types';

export interface ServiceTicketStats {
  total: number;
  active: number;
  received: number;
  parts_staged: number;
  assigned: number;
  in_dispatch: number;
  on_site_servicing: number;
  testing_commissioning: number;
  completed: number;
}

export const SERVICE_STAGE_META: Record<
  ServiceTicketStatus,
  { label: string; badgeClass: string; icon: string }
> = {
  received: {
    label: 'Job Logged',
    badgeClass: 'bg-slate-100 text-slate-800 border-slate-200',
    icon: 'inbox',
  },
  parts_staged: {
    label: 'Parts Staged',
    badgeClass: 'bg-purple-100 text-purple-800 border-purple-200',
    icon: 'inventory_2',
  },
  assigned: {
    label: 'Engineer Assigned',
    badgeClass: 'bg-blue-100 text-blue-800 border-blue-200',
    icon: 'engineering',
  },
  in_dispatch: {
    label: 'En Route / Mobilized',
    badgeClass: 'bg-amber-100 text-amber-900 border-amber-200',
    icon: 'directions_car',
  },
  on_site_servicing: {
    label: 'On-Site Servicing',
    badgeClass: 'bg-orange-100 text-orange-900 border-orange-300',
    icon: 'build',
  },
  testing_commissioning: {
    label: 'Testing & Commissioning',
    badgeClass: 'bg-indigo-100 text-indigo-800 border-indigo-200',
    icon: 'verified',
  },
  completed: {
    label: 'Completed',
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    icon: 'check_circle',
  },
  cancelled: {
    label: 'Cancelled',
    badgeClass: 'bg-rose-100 text-rose-800 border-rose-200',
    icon: 'cancel',
  },
};

export async function fetchServiceTicketStats(): Promise<{ data: ServiceTicketStats }> {
  return apiRequest<{ data: ServiceTicketStats }>('/api/admin/tickets/stats');
}

export async function fetchServiceTickets(params: {
  status?: string;
  source_type?: string;
  search?: string;
  page?: number;
  limit?: number;
} = {}): Promise<{ data: ServiceTicket[]; total: number; page: number; limit: number; pages: number }> {
  const query = new URLSearchParams();
  if (params.status && params.status !== 'all') query.append('status', params.status);
  if (params.source_type && params.source_type !== 'all') query.append('source_type', params.source_type);
  if (params.search) query.append('search', params.search);
  if (params.page) query.append('page', String(params.page));
  if (params.limit) query.append('limit', String(params.limit));
  const qs = query.toString();
  return apiRequest(`/api/admin/tickets${qs ? `?${qs}` : ''}`);
}

export async function createServiceTicket(payload: {
  source_type?: 'spare_parts' | 'order' | 'enquiry' | 'direct';
  source_id?: string | null;
  company_name?: string;
  contact_name?: string;
  email?: string;
  phone?: string;
  site_address?: string;
  asset_serial_id?: string;
  service_type?: string;
  description: string;
  urgency?: 'Standard Route' | 'High Priority' | 'Emergency Site Breakdown';
  status?: ServiceTicketStatus;
  assigned_engineer?: string;
  eta?: string;
  quoted_invoice_number?: string | null;
  requires_parts?: boolean;
  initial_note?: string;
}): Promise<{ already_exists?: boolean; message: string; data: ServiceTicket }> {
  return apiRequest('/api/admin/tickets', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateServiceTicket(
  id: string,
  payload: {
    status?: ServiceTicketStatus;
    assigned_engineer?: string;
    eta?: string;
    service_type?: string;
    site_address?: string;
    quoted_invoice_number?: string;
    log_note?: string;
  }
): Promise<{ data: ServiceTicket }> {
  return apiRequest(`/api/admin/tickets/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function addServiceTicketLog(id: string, logText: string): Promise<{ data: any }> {
  return apiRequest(`/api/admin/tickets/${encodeURIComponent(id)}/logs`, {
    method: 'POST',
    body: JSON.stringify({ log_text: logText }),
  });
}

export async function deleteServiceTicket(id: string): Promise<void> {
  await apiRequest(`/api/admin/tickets/${encodeURIComponent(id)}`, { method: 'DELETE' });
}
