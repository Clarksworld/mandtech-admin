import { useState, useEffect, useCallback } from 'react';
import {
  fetchReceivables,
  type ReceivableItem,
  type ReceivablesSummary,
} from '../services/receivablesService';
import {
  fetchInvoicePayments,
  recordInvoicePayment,
  deleteInvoicePayment,
  updateInvoicePaymentTerms,
  convertQuotationToInvoice,
  sendPaymentReminder,
  type Invoice,
  type InvoicePayment,
} from '../services/invoicingService';
import { API_BASE_URL } from '../services/api';
import type { TabType } from '../components/Layout';
import type { InitialQuotationData } from '../services/types';

interface ReceivablesPageProps {
  searchQuery?: string;
  onNavigate?: (tab: TabType) => void;
  onPrepareQuotation?: (data: InitialQuotationData) => void;
}

const FILTER_TABS: { key: string; label: string; icon: string }[] = [
  { key: 'all_debt', label: 'All Open Debt', icon: 'account_balance_wallet' },
  { key: 'unpaid_invoice', label: 'Unpaid Invoices', icon: 'receipt_long' },
  { key: 'partial', label: 'Part-Paid', icon: 'pie_chart' },
  { key: 'overdue', label: 'Overdue', icon: 'warning' },
  { key: 'quote_only', label: 'Quoted (Not Invoiced)', icon: 'request_quote' },
  { key: 'unbilled', label: 'Completed & Unbilled', icon: 'pending_actions' },
  { key: 'settled', label: 'Settled History', icon: 'verified' },
];

export default function ReceivablesPage({
  searchQuery: externalSearch = '',
  onPrepareQuotation,
}: ReceivablesPageProps) {
  const [items, setItems] = useState<ReceivableItem[]>([]);
  const [summary, setSummary] = useState<ReceivablesSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [activeFilter, setActiveFilter] = useState<string>('all_debt');
  const [localSearch, setLocalSearch] = useState('');
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Payment Ledger Modal state
  const [paymentModalItem, setPaymentModalItem] = useState<ReceivableItem | null>(null);
  const [ledgerInvoice, setLedgerInvoice] = useState<Invoice | null>(null);
  const [payments, setPayments] = useState<InvoicePayment[]>([]);
  const [loadingPayments, setLoadingPayments] = useState(false);

  const [payAmount, setPayAmount] = useState('');
  const [payDate, setPayDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [payMethod, setPayMethod] = useState('Bank Transfer');
  const [payRef, setPayRef] = useState('');
  const [payNotes, setPayNotes] = useState('');
  const [submittingPay, setSubmittingPay] = useState(false);

  // Due Date / Terms inside Ledger Modal
  const [editDueDate, setEditDueDate] = useState('');
  const [editPayTerms, setEditPayTerms] = useState('');
  const [savingTerms, setSavingTerms] = useState(false);

  // Convert Quote to Invoice Modal
  const [convertItem, setConvertItem] = useState<ReceivableItem | null>(null);
  const [convertDueDate, setConvertDueDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 14);
    return d.toISOString().slice(0, 10);
  });
  const [convertTerms, setConvertTerms] = useState('Net 14 Days — Upon Job Completion');
  const [converting, setConverting] = useState(false);

  // Payment Reminder Modal
  const [reminderItem, setReminderItem] = useState<ReceivableItem | null>(null);
  const [reminderNote, setReminderNote] = useState('');
  const [sendingReminder, setSendingReminder] = useState(false);

  const effectiveSearch = externalSearch || localSearch;

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 4500);
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchReceivables({
        filter: activeFilter,
        search: effectiveSearch,
      });
      setItems(res.data || []);
      setSummary(res.summary);
    } catch (err: any) {
      setError(err.message || 'Failed to load completed jobs & receivables.');
    } finally {
      setLoading(false);
    }
  }, [activeFilter, effectiveSearch]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const fmt = (val: number | undefined | null, currency = 'NGN') => {
    const symbol = currency === 'USD' ? '$' : '₦';
    return `${symbol}${new Intl.NumberFormat('en-NG', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(Number(val || 0))}`;
  };

  const openPaymentModal = async (item: ReceivableItem) => {
    if (!item.invoice_id) return;
    setPaymentModalItem(item);
    setPayAmount(item.balance_due > 0 ? String(item.balance_due) : '');
    setPayDate(new Date().toISOString().slice(0, 10));
    setPayMethod('Bank Transfer');
    setPayRef('');
    setPayNotes('');
    setEditDueDate(item.due_date ? String(item.due_date).slice(0, 10) : '');
    setEditPayTerms(item.payment_terms || '');
    setLoadingPayments(true);
    try {
      const res = await fetchInvoicePayments(item.invoice_id);
      setPayments(res.data || []);
      setLedgerInvoice(res.invoice);
      setEditDueDate(res.invoice?.due_date ? String(res.invoice.due_date).slice(0, 10) : '');
      setEditPayTerms(res.invoice?.payment_terms || '');
    } catch (err: any) {
      alert(err.message || 'Could not load payment history');
    } finally {
      setLoadingPayments(false);
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentModalItem?.invoice_id) return;
    const amt = parseFloat(payAmount);
    if (!amt || amt <= 0) {
      alert('Please enter a valid positive payment amount.');
      return;
    }
    setSubmittingPay(true);
    try {
      const res = await recordInvoicePayment(paymentModalItem.invoice_id, {
        amount: amt,
        payment_date: payDate,
        payment_method: payMethod,
        reference_no: payRef.trim(),
        notes: payNotes.trim(),
      });
      setPayments(res.payments || []);
      setLedgerInvoice(res.data);
      const nextBal = Number(res.data.balance_due || 0);
      setPayAmount(nextBal > 0 ? String(nextBal) : '');
      setPayRef('');
      setPayNotes('');
      showToast(res.message || 'Payment recorded successfully.');
      loadData();
    } catch (err: any) {
      alert(err.message || 'Failed to record payment');
    } finally {
      setSubmittingPay(false);
    }
  };

  const handleDeletePayment = async (paymentId: string) => {
    if (!paymentModalItem?.invoice_id) return;
    if (!window.confirm('Remove this payment entry and recalculate outstanding balance?')) return;
    try {
      const res = await deleteInvoicePayment(paymentModalItem.invoice_id, paymentId);
      setPayments(res.payments || []);
      setLedgerInvoice(res.data);
      const nextBal = Number(res.data.balance_due || 0);
      setPayAmount(nextBal > 0 ? String(nextBal) : '');
      showToast('Payment entry removed and balance updated.');
      loadData();
    } catch (err: any) {
      alert(err.message || 'Failed to delete payment entry');
    }
  };

  const handleSaveTerms = async () => {
    if (!paymentModalItem?.invoice_id) return;
    setSavingTerms(true);
    try {
      const res = await updateInvoicePaymentTerms(paymentModalItem.invoice_id, {
        due_date: editDueDate || null,
        payment_terms: editPayTerms.trim() || null,
      });
      setLedgerInvoice(res.data);
      showToast('Due date & payment terms updated.');
      loadData();
    } catch (err: any) {
      alert(err.message || 'Failed to update terms');
    } finally {
      setSavingTerms(false);
    }
  };

  const handleConvertToFinalInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!convertItem?.invoice_id) return;
    setConverting(true);
    try {
      const res = await convertQuotationToInvoice(convertItem.invoice_id, {
        due_date: convertDueDate || null,
        payment_terms: convertTerms.trim() || null,
      });
      setConvertItem(null);
      showToast(res.message || 'Final Commercial Invoice issued.');
      loadData();
    } catch (err: any) {
      alert(err.message || 'Failed to convert quotation to invoice');
    } finally {
      setConverting(false);
    }
  };

  const handleSendReminder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reminderItem?.invoice_id) return;
    setSendingReminder(true);
    try {
      const res = await sendPaymentReminder(reminderItem.invoice_id, reminderNote.trim() || undefined);
      setReminderItem(null);
      setReminderNote('');
      showToast(res.message || 'Payment reminder email sent.');
      loadData();
    } catch (err: any) {
      alert(err.message || 'Failed to send reminder email');
    } finally {
      setSendingReminder(false);
    }
  };

  const handleCreateInvoiceForUnbilled = (item: ReceivableItem) => {
    if (!onPrepareQuotation) return;
    const mappedSource =
      item.source_type === 'order' ||
      item.source_type === 'spare_parts' ||
      item.source_type === 'compressor' ||
      item.source_type === 'leasing' ||
      item.source_type === 'lubricants' ||
      item.source_type === 'enquiry'
        ? item.source_type
        : undefined;

    onPrepareQuotation({
      companyName: item.company,
      contactPerson: item.contact_name,
      contactNumber: item.phone,
      companyEmail: item.email,
      yourRef: item.job_ref,
      docType: 'invoice',
      sourceType: mappedSource,
      sourceRequestId: item.source_id || undefined,
      notes: `Final Invoice for Completed Job ${item.job_ref} (${item.job_title})`,
      products: [
        {
          partNumber: item.job_ref,
          productName: item.job_title,
          qty: 1,
          unitPrice: item.estimated_value > 0 ? item.estimated_value : 0,
        },
      ],
    });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-black text-deep-charcoal tracking-tight">
              Completed Jobs &amp; Debt Tracker
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black bg-red-100 text-red-700 border border-red-200 uppercase tracking-wider">
              Accounts Receivable
            </span>
          </div>
          <p className="text-sm text-slate-600 mt-1">
            Track completed field jobs and delivered orders with unpaid balances, installment ledgers, overdue invoices, or unbilled work.
          </p>
        </div>

        <button
          onClick={loadData}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-slate-300 text-slate-700 font-bold text-sm hover:bg-slate-50 shadow-sm cursor-pointer"
        >
          <span className="material-symbols-outlined text-lg">refresh</span>
          Refresh Ledger
        </button>
      </div>

      {toastMsg && (
        <div className="bg-emerald-50 border border-emerald-300 text-emerald-900 px-4 py-3 rounded-xl flex items-center justify-between shadow-sm">
          <div className="flex items-center gap-2 text-sm font-bold">
            <span className="material-symbols-outlined text-emerald-600">check_circle</span>
            {toastMsg}
          </div>
          <button onClick={() => setToastMsg(null)} className="text-emerald-700 font-bold text-xs cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {/* Summary KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl p-5 border border-red-200 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-black uppercase tracking-wider text-red-700">
              Total Unpaid Debt (Completed)
            </span>
            <span className="material-symbols-outlined text-red-600">account_balance_wallet</span>
          </div>
          <div className="text-2xl font-black text-red-700 mt-2 font-mono">
            {fmt(summary?.total_debt || 0)}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {(summary?.unpaid_invoices_count || 0) + (summary?.quote_only_count || 0)} billed job(s) awaiting full payment
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-orange-200 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-black uppercase tracking-wider text-orange-700">
              Overdue Past Due Date
            </span>
            <span className="material-symbols-outlined text-orange-600">schedule</span>
          </div>
          <div className="text-2xl font-black text-orange-700 mt-2 font-mono">
            {fmt(summary?.overdue_total || 0)}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {summary?.overdue_count || 0} job(s) past due date
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-blue-200 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-black uppercase tracking-wider text-blue-700">
              Part-Paid / Installments
            </span>
            <span className="material-symbols-outlined text-blue-600">pie_chart</span>
          </div>
          <div className="text-2xl font-black text-blue-800 mt-2">
            {summary?.partial_count || 0} <span className="text-sm font-bold text-slate-500">jobs</span>
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Deposit received, balance still owed
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-amber-300 shadow-sm bg-amber-50/40">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-black uppercase tracking-wider text-amber-800">
              Completed &amp; Unbilled
            </span>
            <span className="material-symbols-outlined text-amber-700">pending_actions</span>
          </div>
          <div className="text-2xl font-black text-amber-900 mt-2">
            {summary?.unbilled_count || 0} <span className="text-sm font-bold text-amber-700">jobs</span>
          </div>
          <div className="text-xs text-amber-800/80 mt-1">
            No invoice issued yet ({summary?.quote_only_count || 0} quote-only)
          </div>
        </div>
      </div>

      {/* Aging Strip */}
      {summary && (
        <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm flex flex-wrap items-center justify-between gap-4">
          <div className="text-xs font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
            <span className="material-symbols-outlined text-base text-slate-600">analytics</span>
            Debt Aging Breakdown:
          </div>
          <div className="flex flex-wrap items-center gap-6 text-sm">
            <div>
              <span className="text-slate-500 font-semibold mr-2">0–30 Days:</span>
              <span className="font-black text-slate-900 font-mono">{fmt(summary.aging.current_0_30)}</span>
            </div>
            <div>
              <span className="text-amber-700 font-semibold mr-2">31–60 Days:</span>
              <span className="font-black text-amber-800 font-mono">{fmt(summary.aging.days_31_60)}</span>
            </div>
            <div>
              <span className="text-red-700 font-semibold mr-2">60+ Days:</span>
              <span className="font-black text-red-700 font-mono">{fmt(summary.aging.days_60_plus)}</span>
            </div>
          </div>
        </div>
      )}

      {/* Filter Tabs + Search */}
      <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm space-y-3">
        <div className="flex flex-wrap gap-2">
          {FILTER_TABS.map((tab) => {
            const active = activeFilter === tab.key;
            return (
              <button
                key={tab.key}
                onClick={() => setActiveFilter(tab.key)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                  active
                    ? 'bg-deep-charcoal text-white border-deep-charcoal shadow-sm'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <span className="material-symbols-outlined text-sm">{tab.icon}</span>
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="relative">
          <span className="material-symbols-outlined absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-lg">
            search
          </span>
          <input
            type="text"
            value={localSearch}
            onChange={(e) => setLocalSearch(e.target.value)}
            placeholder="Filter by job ref (MT-..., ORD-...), invoice no (IV.../MI-...), company, or email..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
          />
        </div>
      </div>

      {/* Main Receivables Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-slate-500 font-medium">
            Loading completed jobs &amp; payment ledger...
          </div>
        ) : error ? (
          <div className="p-10 text-center text-red-600 font-semibold">{error}</div>
        ) : items.length === 0 ? (
          <div className="p-12 text-center">
            <span className="material-symbols-outlined text-4xl text-emerald-500 mb-2">task_alt</span>
            <p className="text-base font-bold text-slate-800">No jobs match this debt filter</p>
            <p className="text-xs text-slate-500 mt-1">All completed work in this view is settled.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-black uppercase tracking-wider text-slate-500">
                  <th className="py-3.5 px-4">Completed Job</th>
                  <th className="py-3.5 px-4">Customer / Company</th>
                  <th className="py-3.5 px-4">Billing Document</th>
                  <th className="py-3.5 px-4">Paid vs Balance</th>
                  <th className="py-3.5 px-4">Due / Aging</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {items.map((item) => {
                  const pctPaid =
                    item.total > 0 ? Math.min(100, Math.round((item.amount_paid / item.total) * 100)) : 0;

                  const kindBadge =
                    item.job_kind === 'service_ticket'
                      ? { label: 'Field Service', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' }
                      : item.job_kind === 'yard_order'
                      ? { label: 'Yard Order', cls: 'bg-blue-50 text-blue-800 border-blue-200' }
                      : { label: 'Final Invoice', cls: 'bg-purple-50 text-purple-800 border-purple-200' };

                  return (
                    <tr key={item.row_key} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3.5 px-4 align-top">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono font-black text-deep-charcoal text-xs bg-slate-100 px-2 py-0.5 rounded">
                            {item.job_ref}
                          </span>
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded border ${kindBadge.cls}`}>
                            {kindBadge.label}
                          </span>
                        </div>
                        <div className="text-xs font-semibold text-slate-700 mt-1 max-w-[240px] truncate" title={item.job_title}>
                          {item.job_title}
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          Completed {new Date(item.completed_at).toLocaleDateString()} ({item.days_since_completed}d ago)
                        </div>
                      </td>

                      <td className="py-3.5 px-4 align-top">
                        <div className="font-bold text-slate-900">{item.company}</div>
                        {item.contact_name && (
                          <div className="text-xs text-slate-600">{item.contact_name}</div>
                        )}
                        <div className="text-[11px] text-slate-400">{item.email || item.phone || '—'}</div>
                      </td>

                      <td className="py-3.5 px-4 align-top">
                        {item.debt_category === 'unbilled' ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-100 text-amber-900 border border-amber-300 text-xs font-black">
                            <span className="material-symbols-outlined text-sm">warning</span>
                            NOT INVOICED
                          </span>
                        ) : (
                          <div>
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono font-bold text-xs text-slate-900">
                                {item.invoice_number}
                              </span>
                              {item.debt_category === 'quote_only' && (
                                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-300">
                                  QUOTE ONLY
                                </span>
                              )}
                              {item.invoice_status === 'partial' && (
                                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-blue-50 text-blue-800 border border-blue-200">
                                  PART-PAID
                                </span>
                              )}
                              {item.debt_category === 'settled' && (
                                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                                  PAID
                                </span>
                              )}
                            </div>
                            {item.invoice_id && (
                              <a
                                href={`${API_BASE_URL}/api/public/invoices/${item.invoice_id}/pdf`}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 text-[11px] font-bold text-primary hover:underline mt-1"
                              >
                                <span className="material-symbols-outlined text-xs">picture_as_pdf</span>
                                View PDF
                              </a>
                            )}
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 px-4 align-top min-w-[200px]">
                        {item.debt_category === 'unbilled' ? (
                          <div className="text-xs text-slate-500">
                            {item.estimated_value > 0
                              ? `Est. Order Value: ${fmt(item.estimated_value, item.currency)}`
                              : 'Pending quotation / final bill'}
                          </div>
                        ) : (
                          <div>
                            <div className="flex justify-between text-xs mb-1">
                              <span className="text-slate-500">Total: {fmt(item.total, item.currency)}</span>
                              <span className="font-bold text-emerald-700">Paid: {fmt(item.amount_paid, item.currency)}</span>
                            </div>
                            <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                              <div
                                className={`h-full ${pctPaid >= 100 ? 'bg-emerald-500' : pctPaid > 0 ? 'bg-blue-600' : 'bg-red-400'}`}
                                style={{ width: `${pctPaid}%` }}
                              />
                            </div>
                            <div className="mt-1 flex justify-between items-center">
                              <span className="text-[11px] font-semibold text-slate-400">{pctPaid}% collected</span>
                              <span
                                className={`text-xs font-black font-mono ${
                                  item.balance_due > 0 ? 'text-red-700' : 'text-emerald-700'
                                }`}
                              >
                                Owed: {fmt(item.balance_due, item.currency)}
                              </span>
                            </div>
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 px-4 align-top">
                        {item.due_date ? (
                          <div>
                            <div className="text-xs font-bold text-slate-800">
                              Due {new Date(item.due_date).toLocaleDateString()}
                            </div>
                            {item.is_overdue ? (
                              <span className="inline-block mt-1 px-2 py-0.5 rounded bg-red-100 text-red-800 text-[10px] font-black">
                                {item.days_overdue}d OVERDUE
                              </span>
                            ) : item.balance_due > 0 ? (
                              <span className="text-[11px] text-slate-500">Within terms</span>
                            ) : null}
                          </div>
                        ) : item.debt_category !== 'settled' ? (
                          <span className="text-xs text-slate-400">
                            No due date ({item.days_since_completed}d open)
                          </span>
                        ) : (
                          <span className="text-xs text-emerald-700 font-bold">Settled</span>
                        )}
                        {item.last_reminder_at && (
                          <div className="text-[10px] text-slate-400 mt-1">
                            Reminded {new Date(item.last_reminder_at).toLocaleDateString()}
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 px-4 align-top text-right">
                        <div className="flex items-center justify-end gap-1.5 flex-wrap">
                          {item.debt_category === 'unbilled' ? (
                            <button
                              onClick={() => handleCreateInvoiceForUnbilled(item)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-bold hover:bg-amber-700 cursor-pointer"
                            >
                              <span className="material-symbols-outlined text-sm">receipt_long</span>
                              Issue Final Invoice
                            </button>
                          ) : (
                            <>
                              {item.debt_category === 'quote_only' && item.invoice_id && (
                                <button
                                  onClick={() => setConvertItem(item)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 cursor-pointer"
                                  title="Convert Quotation to Commercial Invoice (IV...)"
                                >
                                  <span className="material-symbols-outlined text-sm">swap_horiz</span>
                                  To Invoice
                                </button>
                              )}

                              {item.invoice_id && (
                                <button
                                  onClick={() => openPaymentModal(item)}
                                  className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                                    item.balance_due > 0
                                      ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                                  }`}
                                >
                                  <span className="material-symbols-outlined text-sm">payments</span>
                                  {item.balance_due > 0 ? 'Log Payment' : 'Ledger'}
                                </button>
                              )}

                              {item.invoice_id && item.balance_due > 0 && item.email && (
                                <button
                                  onClick={() => {
                                    setReminderItem(item);
                                    setReminderNote('');
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-orange-50 text-orange-800 border border-orange-200 text-xs font-bold hover:bg-orange-100 cursor-pointer"
                                  title="Email payment reminder to customer"
                                >
                                  <span className="material-symbols-outlined text-sm">mail</span>
                                  Remind
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Payment Ledger & Installment Modal */}
      {paymentModalItem && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto border border-slate-200">
            <div className="px-6 py-4 bg-deep-charcoal text-white flex items-center justify-between sticky top-0 z-10">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-primary-light">
                  Payment Ledger — {paymentModalItem.job_ref}
                </div>
                <h2 className="text-lg font-black">
                  {ledgerInvoice?.invoice_number || paymentModalItem.invoice_number} • {paymentModalItem.company}
                </h2>
              </div>
              <button
                onClick={() => setPaymentModalItem(null)}
                className="text-white/70 hover:text-white cursor-pointer"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <div className="p-6 space-y-6">
              {/* Live Balance Summary */}
              {ledgerInvoice && (
                <div className="grid grid-cols-3 gap-3">
                  <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200">
                    <div className="text-[11px] font-bold text-slate-500 uppercase">Invoice Total</div>
                    <div className="text-base font-black font-mono text-slate-900 mt-0.5">
                      {fmt(ledgerInvoice.total, ledgerInvoice.currency)}
                    </div>
                  </div>
                  <div className="bg-emerald-50 p-3.5 rounded-xl border border-emerald-200">
                    <div className="text-[11px] font-bold text-emerald-700 uppercase">Paid to Date</div>
                    <div className="text-base font-black font-mono text-emerald-800 mt-0.5">
                      {fmt(ledgerInvoice.amount_paid || 0, ledgerInvoice.currency)}
                    </div>
                  </div>
                  <div className="bg-red-50 p-3.5 rounded-xl border border-red-200">
                    <div className="text-[11px] font-bold text-red-700 uppercase">Balance Due</div>
                    <div className="text-base font-black font-mono text-red-700 mt-0.5">
                      {fmt(ledgerInvoice.balance_due ?? Math.max(Number(ledgerInvoice.total) - Number(ledgerInvoice.amount_paid || 0), 0), ledgerInvoice.currency)}
                    </div>
                  </div>
                </div>
              )}

              {/* Due Date & Terms */}
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3">
                <div className="text-xs font-black uppercase tracking-wider text-slate-600">
                  Due Date &amp; Payment Terms
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">Due Date</label>
                    <input
                      type="date"
                      value={editDueDate}
                      onChange={(e) => setEditDueDate(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">Terms</label>
                    <input
                      type="text"
                      value={editPayTerms}
                      onChange={(e) => setEditPayTerms(e.target.value)}
                      placeholder="e.g. Net 14 / 50% Balance"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleSaveTerms}
                    disabled={savingTerms}
                    className="px-4 py-2 rounded-lg bg-slate-800 text-white text-xs font-bold hover:bg-slate-900 cursor-pointer disabled:opacity-50"
                  >
                    {savingTerms ? 'Saving...' : 'Save Terms'}
                  </button>
                </div>
              </div>

              {/* Record New Payment Form */}
              <form onSubmit={handleRecordPayment} className="bg-emerald-50/50 p-4 rounded-xl border border-emerald-200 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black uppercase tracking-wider text-emerald-900">
                    Record New Payment / Installment
                  </span>
                  {ledgerInvoice && Number(ledgerInvoice.balance_due || 0) > 0 && (
                    <button
                      type="button"
                      onClick={() => setPayAmount(String(ledgerInvoice.balance_due))}
                      className="text-[11px] font-bold text-emerald-700 hover:underline cursor-pointer"
                    >
                      Fill Full Balance ({fmt(ledgerInvoice.balance_due, ledgerInvoice.currency)})
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Amount Paid *</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      required
                      value={payAmount}
                      onChange={(e) => setPayAmount(e.target.value)}
                      placeholder="0.00"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Payment Date</label>
                    <input
                      type="date"
                      value={payDate}
                      onChange={(e) => setPayDate(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Method</label>
                    <select
                      value={payMethod}
                      onChange={(e) => setPayMethod(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                    >
                      <option value="Bank Transfer">Bank Transfer (Sterling / NGN)</option>
                      <option value="Cheque">Cheque</option>
                      <option value="POS / Card">POS / Card</option>
                      <option value="Cash">Cash</option>
                      <option value="Withholding Tax Credit">Withholding Tax Credit (WHT)</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Transfer Ref / Receipt No</label>
                    <input
                      type="text"
                      value={payRef}
                      onChange={(e) => setPayRef(e.target.value)}
                      placeholder="e.g. NIP-20261212-8832"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Notes</label>
                    <input
                      type="text"
                      value={payNotes}
                      onChange={(e) => setPayNotes(e.target.value)}
                      placeholder="e.g. 60% mobilization / final balance"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                    />
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={submittingPay}
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-black hover:bg-emerald-700 cursor-pointer disabled:opacity-50"
                  >
                    <span className="material-symbols-outlined text-base">add_card</span>
                    {submittingPay ? 'Recording...' : 'Record Payment'}
                  </button>
                </div>
              </form>

              {/* Installment History */}
              <div>
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-500 mb-2">
                  Recorded Payments ({payments.length})
                </h3>
                {loadingPayments ? (
                  <p className="text-xs text-slate-500">Loading payment history...</p>
                ) : payments.length === 0 ? (
                  <p className="text-xs text-slate-400 italic bg-slate-50 p-3 rounded-lg border border-slate-200">
                    No payments recorded yet for this document.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {payments.map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between p-3 rounded-xl bg-white border border-slate-200 text-xs"
                      >
                        <div>
                          <div className="font-black text-emerald-700 font-mono text-sm">
                            {fmt(p.amount, ledgerInvoice?.currency || 'NGN')}
                            <span className="ml-2 font-sans font-bold text-slate-700 text-xs">
                              via {p.payment_method}
                            </span>
                          </div>
                          <div className="text-slate-500 mt-0.5">
                            Date: {new Date(p.payment_date).toLocaleDateString()}
                            {p.reference_no && ` • Ref: ${p.reference_no}`}
                            {p.notes && ` • ${p.notes}`}
                          </div>
                          {p.recorded_by_email && (
                            <div className="text-[10px] text-slate-400 mt-0.5">
                              Logged by {p.recorded_by_email}
                            </div>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeletePayment(p.id)}
                          className="p-1.5 rounded-lg text-red-500 hover:bg-red-50 cursor-pointer"
                          title="Reverse / delete payment entry"
                        >
                          <span className="material-symbols-outlined text-base">delete</span>
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Convert Quotation to Final Invoice Modal */}
      {convertItem && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleConvertToFinalInvoice}
            className="bg-white rounded-2xl shadow-2xl max-w-md w-full border border-slate-200 overflow-hidden"
          >
            <div className="px-6 py-4 bg-indigo-900 text-white flex items-center justify-between">
              <h2 className="text-base font-black">Issue Final Commercial Invoice</h2>
              <button type="button" onClick={() => setConvertItem(null)} className="text-white/70 hover:text-white cursor-pointer">
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <div className="p-6 space-y-4 text-sm">
              <p className="text-slate-600">
                Convert Quotation <strong className="font-mono">{convertItem.invoice_number}</strong> for{' '}
                <strong>{convertItem.company}</strong> ({fmt(convertItem.total, convertItem.currency)}) into a numbered{' '}
                <strong>Final Commercial Invoice (IV...)</strong> linked to job <strong>{convertItem.job_ref}</strong>.
              </p>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Payment Due Date</label>
                <input
                  type="date"
                  value={convertDueDate}
                  onChange={(e) => setConvertDueDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Payment Terms</label>
                <input
                  type="text"
                  value={convertTerms}
                  onChange={(e) => setConvertTerms(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setConvertItem(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 font-bold text-xs cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={converting}
                  className="px-5 py-2 rounded-lg bg-indigo-600 text-white font-bold text-xs hover:bg-indigo-700 cursor-pointer disabled:opacity-50"
                >
                  {converting ? 'Issuing Invoice...' : 'Issue Final Invoice'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Payment Reminder Modal */}
      {reminderItem && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSendReminder}
            className="bg-white rounded-2xl shadow-2xl max-w-md w-full border border-slate-200 overflow-hidden"
          >
            <div className="px-6 py-4 bg-orange-700 text-white flex items-center justify-between">
              <h2 className="text-base font-black">Send Payment Reminder</h2>
              <button type="button" onClick={() => setReminderItem(null)} className="text-white/70 hover:text-white cursor-pointer">
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <div className="p-6 space-y-4 text-sm">
              <p className="text-slate-600">
                Email outstanding balance notice ({fmt(reminderItem.balance_due, reminderItem.currency)}) with attached PDF for{' '}
                <strong className="font-mono">{reminderItem.invoice_number}</strong> to <strong>{reminderItem.email}</strong>.
              </p>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Optional Note to Client</label>
                <textarea
                  rows={3}
                  value={reminderNote}
                  onChange={(e) => setReminderNote(e.target.value)}
                  placeholder="e.g. Kindly confirm remittance schedule for completed compressor overhaul on ticket MT-..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setReminderItem(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 font-bold text-xs cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={sendingReminder}
                  className="px-5 py-2 rounded-lg bg-orange-600 text-white font-bold text-xs hover:bg-orange-700 cursor-pointer disabled:opacity-50"
                >
                  {sendingReminder ? 'Sending...' : 'Send Reminder Email'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
