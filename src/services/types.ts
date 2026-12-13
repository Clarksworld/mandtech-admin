export interface ProductSpec {
  label: string;
  icon_name?: string;
}

export interface Product {
  id: string;
  title: string;
  category: 'Air Compressors' | 'Generators' | 'Pumps' | 'Air Dryers' | string;
  brand: string;
  driven_type?: 'Electric' | 'Diesel Driven' | string;
  capacity?: number;
  badge?: string | null;
  specs?: ProductSpec[];
  image_url?: string;
  is_active?: boolean;
  created_at?: string;
}

export interface Part {
  id: string;
  title: string;
  category: 'Air Filtration' | 'Control Systems' | 'Electrical Spares' | 'Mechanical Gaskets' | string;
  brand: string;
  sku: string;
  compatibility?: string;
  condition?: 'New OEM' | 'Refurbished' | string;
  badge?: string | null;
  image_url?: string;
  is_active?: boolean;
  created_at?: string;
}

export interface TechnicalDocument {
  id: string;
  title: string;
  file_url: string;
  file_size?: string;
  read_duration?: string;
  icon_emoji?: string;
}

export interface Inquiry {
  id?: string;
  name: string;
  company: string;
  email: string;
  phone?: string;
  message: string;
  equipment_interests?: string[];
  newsletter_opt_in?: boolean;
  status?: 'new' | 'in_review' | 'responded' | 'closed';
  requires_servicing?: boolean;
  assigned_to?: string | null;
  assigned_name?: string | null;
  assigned_at?: string | null;
  quoted_invoice_id?: string | null;
  quoted_invoice_number?: string | null;
  service_ticket_id?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface InquiryStats {
  total: number;
  new: number;
  in_review: number;
  responded: number;
  closed: number;
  by_class?: {
    new_purchase: number;
    rental: number;
    spare_parts: number;
    service_request: number;
  };
}

export interface ServiceTicketLog {
  time: string;
  text: string;
  created_at?: string;
}

export type ServiceTicketStatus =
  | 'received'
  | 'parts_staged'
  | 'assigned'
  | 'in_dispatch'
  | 'on_site_servicing'
  | 'testing_commissioning'
  | 'completed'
  | 'cancelled';

export interface InvoiceSummary {
  id: string;
  invoice_number: string;
  doc_type: 'quotation' | 'invoice';
  status: 'draft' | 'sent' | 'partial' | 'paid' | 'overdue' | 'cancelled';
  total: number;
  amount_paid: number;
  balance_due: number;
  due_date?: string | null;
  currency?: string;
}

export interface ServiceTicket {
  id: string;
  asset_serial_id: string;
  service_type: string;
  description: string;
  urgency: 'Standard Route' | 'High Priority' | 'Emergency Site Breakdown';
  status: ServiceTicketStatus;
  assigned_engineer?: string | null;
  eta?: string | null;
  authorize_dispatch?: boolean;
  source_type?: 'spare_parts' | 'order' | 'enquiry' | 'direct' | null;
  source_id?: string | null;
  company_name?: string | null;
  contact_name?: string | null;
  email?: string | null;
  phone?: string | null;
  site_address?: string | null;
  quoted_invoice_number?: string | null;
  requires_parts?: boolean;
  completed_at?: string | null;
  invoice_summary?: InvoiceSummary | null;
  logs?: ServiceTicketLog[];
  created_at?: string;
  updated_at?: string;
}

export interface User {
  id: string;
  email: string;
  role: 'admin' | 'staff';
  created_at?: string;
}

export interface AuthResponse {
  token: string;
  user: User;
  message?: string;
}

export interface CompressorRequest {
  id: string;
  compressor_type: 'ELECTRIC AIR COMPRESSOR' | 'DIESEL AIR COMPRESSOR';
  brand: 'ATLAS COPCO' | 'SULLAIR' | 'INGERSOLL RAND' | 'DENAIR';
  condition?: 'NEW' | 'USED';
  company_name: string;
  email: string;
  phone: string;
  status: 'new' | 'contacted' | 'quoted' | 'closed';
  notes?: string | null;
  assigned_to?: string | null;
  assigned_name?: string | null;
  assigned_at?: string | null;
  quoted_invoice_id?: string | null;
  quoted_invoice_number?: string | null;
  created_at: string;
  updated_at: string;
}

export interface CompressorRequestStats {
  total: number;
  new: number;
  contacted: number;
  quoted: number;
  closed: number;
  types: {
    electric: number;
    diesel: number;
  };
  brands: {
    atlas_copco: number;
    sullair: number;
    ingersoll_rand: number;
    denair: number;
  };
}

export interface SparePartsRequest {
  id: string;
  brand: "ATLAS COPCO" | "SULLAIR" | "INGERSOLL RAND" | "DENAIR" | string;
  part_name: string;
  company_name: string;
  email: string;
  phone: string;
  requires_servicing?: boolean;
  status: "new" | "contacted" | "quoted" | "closed";
  notes?: string | null;
  assigned_to?: string | null;
  assigned_name?: string | null;
  assigned_at?: string | null;
  quoted_invoice_id?: string | null;
  quoted_invoice_number?: string | null;
  service_ticket_id?: string | null;
  invoice_summary?: InvoiceSummary | null;
  created_at: string;
  updated_at: string;
}

export interface SparePartsRequestStats {
  total: number;
  new: number;
  contacted: number;
  quoted: number;
  closed: number;
  servicing_requested?: number;
  brands: {
    atlas_copco: number;
    sullair: number;
    ingersoll_rand: number;
    denair: number;
  };
}


export interface LeasingRequest {
  id: string;
  compressor_type: string;
  brand: string;
  duration: string;
  hub: string;
  company_name: string;
  email: string;
  phone: string;
  status: 'new' | 'contacted' | 'quoted' | 'closed';
  notes?: string | null;
  contact_name?: string | null;
  delivery_address?: string | null;
  equipment_needed?: string | null;
  flow_rate_cfm?: string | null;
  desired_pressure?: string | null;
  assigned_to?: string | null;
  assigned_name?: string | null;
  assigned_at?: string | null;
  quoted_invoice_id?: string | null;
  quoted_invoice_number?: string | null;
  created_at: string;
  updated_at: string;
}

export interface LeasingRequestStats {
  total: number;
  new: number;
  contacted: number;
  quoted: number;
  closed: number;
  brands: {
    atlas_copco: number;
    sullair: number;
    ingersoll_rand: number;
    denair: number;
  };
  types: {
    electric: number;
    diesel: number;
  };
}

export interface LubricantRequest {
  id: string;
  brand: string;
  fluid_type: string;
  volume: string;
  hub: string;
  company_name: string;
  email: string;
  phone: string;
  status: 'new' | 'contacted' | 'quoted' | 'closed';
  notes?: string | null;
  assigned_to?: string | null;
  assigned_name?: string | null;
  assigned_at?: string | null;
  quoted_invoice_id?: string | null;
  quoted_invoice_number?: string | null;
  created_at: string;
  updated_at: string;
}

export interface LubricantRequestStats {
  total: number;
  new: number;
  contacted: number;
  quoted: number;
  closed: number;
  brands: {
    atlas_copco: number;
    sullair: number;
    ingersoll_rand: number;
    denair: number;
    others: number;
  };
}

export interface OrderItem {
  id: string;
  name?: string;
  title?: string;
  specSummary?: string;
  category?: string;
  brand?: string;
  quantity?: number;
  price?: number;
}

export interface TrackingStep {
  status: string;
  title: string;
  description: string;
  timestamp: string;
  location?: string;
}

export type OrderStatus = 'order_placed' | 'confirmed' | 'processing' | 'in_transit' | 'delivered' | 'cancelled';

export interface OrderRecord {
  id: string;
  user_id?: string | null;
  customer_name: string;
  company?: string;
  email: string;
  phone: string;
  delivery_address: string;
  fulfillment_hub: string;
  items: OrderItem[];
  subtotal: number;
  status: OrderStatus;
  tracking_history: TrackingStep[];
  notes?: string | null;
  assigned_to?: string | null;
  assigned_name?: string | null;
  assigned_at?: string | null;
  quoted_invoice_id?: string | null;
  quoted_invoice_number?: string | null;
  service_ticket_id?: string | null;
  invoice_summary?: InvoiceSummary | null;
  created_at: string;
  updated_at: string;
}

export interface OrderStats {
  total: number;
  order_placed: number;
  confirmed: number;
  processing: number;
  in_transit: number;
  delivered: number;
  cancelled: number;
}

export interface InitialQuotationItem {
  partNumber?: string;
  productName: string;
  qty: number;
  unitPrice?: number;
  isService?: boolean;
}

export interface InitialQuotationData {
  companyName?: string;
  contactPerson?: string;
  contactNumber?: string;
  companyEmail?: string;
  companyAddress?: string;
  yourRef?: string;
  salesPerson?: string;
  products?: InitialQuotationItem[];
  notes?: string;
  sourceRequestId?: string;
  sourceType?: 'compressor' | 'spare_parts' | 'leasing' | 'lubricants' | 'order' | 'enquiry';
  existingInvoiceId?: string;
  existingInvoiceNumber?: string;
  docType?: 'quotation' | 'invoice';
}
