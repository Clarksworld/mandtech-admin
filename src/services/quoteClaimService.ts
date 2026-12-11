import { API_BASE_URL, getStoredToken } from './api';
import type { Invoice } from './invoicingService';
import type { InitialQuotationData } from './types';

export type QuoteSourceType =
  | 'spare_parts'
  | 'compressor'
  | 'leasing'
  | 'lubricants'
  | 'order'
  | 'enquiry';

const ENDPOINT_MAP: Record<QuoteSourceType, string> = {
  spare_parts: '/api/admin/spare-parts-requests',
  compressor:  '/api/admin/compressor-requests',
  leasing:     '/api/admin/leasing-requests',
  lubricants:  '/api/admin/lubricant-requests',
  order:       '/api/admin/orders',
  enquiry:     '/api/admin/inquiries',
};

export interface ClaimSuccessResult {
  status: 'claimed';
  data: any;
  existing_invoice: Invoice | null;
}

export interface ClaimConflictResult {
  status: 'conflict';
  sourceType: QuoteSourceType;
  recordId: string;
  conflict_type: 'claimed_by_other' | 'existing_invoice';
  error: string;
  claimed_by: string | null;
  claimed_at: string | null;
  existing_invoice: Invoice | null;
  data: any;
  pendingDraft: InitialQuotationData;
}

export type ClaimResult = ClaimSuccessResult | ClaimConflictResult;

export async function claimQuoteRequest(
  sourceType: QuoteSourceType,
  recordId: string,
  pendingDraft: InitialQuotationData,
  force = false
): Promise<ClaimResult> {
  const token = getStoredToken();
  const basePath = ENDPOINT_MAP[sourceType];
  const response = await fetch(`${API_BASE_URL}${basePath}/${encodeURIComponent(recordId)}/claim`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ force }),
  });

  const payload = await response.json().catch(() => ({}));

  if (response.status === 409) {
    return {
      status: 'conflict',
      sourceType,
      recordId,
      conflict_type: payload.conflict_type || 'claimed_by_other',
      error: payload.error || 'This request is already being quoted or has an existing quotation.',
      claimed_by: payload.claimed_by || null,
      claimed_at: payload.claimed_at || null,
      existing_invoice: payload.existing_invoice || null,
      data: payload.data,
      pendingDraft,
    };
  }

  if (!response.ok) {
    throw new Error(payload.error || payload.message || `HTTP Error ${response.status}`);
  }

  return {
    status: 'claimed',
    data: payload.data,
    existing_invoice: payload.existing_invoice || null,
  };
}

export async function releaseQuoteRequest(
  sourceType: QuoteSourceType,
  recordId: string,
  force = false
): Promise<void> {
  const token = getStoredToken();
  const basePath = ENDPOINT_MAP[sourceType];
  const response = await fetch(`${API_BASE_URL}${basePath}/${encodeURIComponent(recordId)}/release`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ force }),
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    throw new Error(payload.error || `HTTP Error ${response.status}`);
  }
}

export function invoiceToInitialQuotationData(
  invoice: Invoice,
  fallbackSourceType?: QuoteSourceType,
  fallbackSourceId?: string
): InitialQuotationData {
  const resolvedSourceType =
    (invoice.source_type as QuoteSourceType | undefined) ||
    fallbackSourceType ||
    (invoice.doc_type === 'quotation' ? 'leasing' : 'spare_parts');

  return {
    companyName: invoice.company,
    contactPerson: invoice.contact_name,
    contactNumber: invoice.contact_phone || '',
    companyEmail: invoice.email,
    companyAddress: invoice.billing_address || '',
    yourRef: invoice.client_ref || invoice.invoice_number,
    sourceType: resolvedSourceType,
    sourceRequestId: invoice.source_id || fallbackSourceId,
    existingInvoiceId: invoice.id,
    existingInvoiceNumber: invoice.invoice_number,
    docType: invoice.doc_type || 'quotation',
    products: (invoice.line_items || []).map((li) => ({
      partNumber: li.part_number,
      productName: li.description || li.product_name || '',
      qty: li.qty || 1,
      unitPrice: li.unit_price || 0,
      isService:
        (li.description || li.product_name || '').toUpperCase().includes('SERVICE CHARGE') ||
        (li.description || li.product_name || '').toUpperCase().includes('OUTSTATION') ||
        (li.description || li.product_name || '').toUpperCase().includes('LOGISTICS'),
    })),
    notes: invoice.notes || '',
  };
}
