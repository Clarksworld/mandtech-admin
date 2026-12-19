import { useState, useEffect, useMemo } from 'react';
import {
  createWaybill,
  updateWaybill,
  fetchNextWaybillNumber,
  sendWaybillEmail,
  openWaybillPdf,
  type Waybill,
  type WaybillItem,
  type WaybillStatus,
} from '../services/waybillsService';
import type { Invoice } from '../services/invoicingService';
import { fetchSignatureSettings, type SignatureSettings } from '../services/settingsService';
import { MandtechLogo } from './Logo';
import { BrandLogosFooter, DEFAULT_PARTNERS } from './BrandLogosFooter';

interface WaybillModalProps {
  isOpen: boolean;
  onClose: () => void;
  sourceProposal?: Invoice | null;
  existingWaybill?: Waybill | null;
  onSaved?: (waybill: Waybill) => void;
}

const DEFAULT_TERMS =
  'T & C: Return of goods is only with 15% deduction, items being unused and undamaged. Only the original invoice/receipt is recognized.';

const STATUS_META: Record<WaybillStatus, { label: string; cls: string }> = {
  prepared: { label: 'Prepared', cls: 'bg-slate-100 text-slate-700 border-slate-300' },
  dispatched: { label: 'Dispatched', cls: 'bg-blue-100 text-blue-800 border-blue-300' },
  partially_delivered: { label: 'Part-Delivered', cls: 'bg-amber-100 text-amber-800 border-amber-300' },
  delivered: { label: 'Delivered / POD', cls: 'bg-emerald-100 text-emerald-800 border-emerald-300' },
  cancelled: { label: 'Cancelled', cls: 'bg-rose-100 text-rose-800 border-rose-300' },
};

function fallbackWaybillPreviewNo(): string {
  const now = new Date();
  const yy = String(now.getFullYear()).slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `MWB${yy}${mm}${dd}01`;
}

export default function WaybillModal({
  isOpen,
  onClose,
  sourceProposal,
  existingWaybill,
  onSaved,
}: WaybillModalProps) {
  const [savedWaybill, setSavedWaybill] = useState<Waybill | null>(null);
  const [waybillNumber, setWaybillNumber] = useState('');
  const [company, setCompany] = useState('');
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [email, setEmail] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [yourRef, setYourRef] = useState('');
  const [salesPerson, setSalesPerson] = useState('');
  const [introText, setIntroText] = useState('');
  const [subjectLine, setSubjectLine] = useState('');
  const [items, setItems] = useState<WaybillItem[]>([]);
  const [deliveredBy, setDeliveredBy] = useState('');
  const [receivedBy, setReceivedBy] = useState('');
  const [receivedDate, setReceivedDate] = useState('');
  const [deliveryStatus, setDeliveryStatus] = useState<WaybillStatus>('prepared');
  const [terms, setTerms] = useState(DEFAULT_TERMS);
  const [showSignature, setShowSignature] = useState(true);
  const [viewMode, setViewMode] = useState<'edit' | 'preview'>('edit');

  const [signature, setSignature] = useState<SignatureSettings | null>(null);
  const [saving, setSaving] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [emailing, setEmailing] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setFeedback(null);
    setViewMode('edit');

    fetchSignatureSettings()
      .then((r) => setSignature(r.data))
      .catch(() => {});

    if (existingWaybill) {
      setSavedWaybill(existingWaybill);
      setWaybillNumber(existingWaybill.waybill_number);
      setCompany(existingWaybill.company || '');
      setContactName(existingWaybill.contact_name || '');
      setContactPhone(existingWaybill.contact_phone || '');
      setEmail(existingWaybill.email || '');
      setDeliveryAddress(existingWaybill.delivery_address || '');
      setYourRef(existingWaybill.your_ref || existingWaybill.invoice_number || '');
      setSalesPerson(existingWaybill.sales_person || '');
      setIntroText(existingWaybill.intro_text || '');
      setSubjectLine(existingWaybill.subject_line || '');
      setItems(
        (existingWaybill.items || []).map((it, idx) => ({
          sn: it.sn || idx + 1,
          part_number: it.part_number || '',
          description: it.description || '',
          qty_needed: Number(it.qty_needed ?? 0),
          qty_supplied: Number(it.qty_supplied ?? 0),
          remarks: it.remarks || 'SUPPLIED',
        }))
      );
      setDeliveredBy(existingWaybill.delivered_by || '');
      setReceivedBy(existingWaybill.received_by || '');
      setReceivedDate(existingWaybill.received_date ? String(existingWaybill.received_date).slice(0, 10) : '');
      setDeliveryStatus(existingWaybill.delivery_status || 'prepared');
      setTerms(existingWaybill.terms || DEFAULT_TERMS);
      setShowSignature(existingWaybill.show_signature !== false);
      return;
    }

    if (sourceProposal) {
      setSavedWaybill(null);
      setCompany(sourceProposal.company || '');
      setContactName(sourceProposal.contact_name || '');
      setContactPhone(sourceProposal.contact_phone || '');
      setEmail(sourceProposal.email || '');
      setDeliveryAddress(sourceProposal.billing_address || '');
      setYourRef(sourceProposal.client_ref || sourceProposal.invoice_number || '');
      setSalesPerson(sourceProposal.sales_person || 'MANDTECH SALES DESK  08186538644  sales@mandtech.com.ng');
      setIntroText(
        `The items below listed, which were quoted under ${sourceProposal.invoice_number} for your equipment/spares requisition, are dispatched for delivery.`
      );
      setSubjectLine('');
      setItems(
        (sourceProposal.line_items || []).map((li, idx) => ({
          sn: idx + 1,
          part_number: li.part_number || '',
          description: li.description || li.product_name || 'Equipment / Spare Item',
          qty_needed: Number(li.qty || 1),
          qty_supplied: Number(li.qty || 1),
          remarks: 'SUPPLIED',
        }))
      );
      setDeliveredBy('');
      setReceivedBy('');
      setReceivedDate('');
      setDeliveryStatus('prepared');
      setTerms(DEFAULT_TERMS);
      setShowSignature(sourceProposal.show_signature !== false);

      fetchNextWaybillNumber()
        .then((res) => setWaybillNumber(res.data?.waybill_number || fallbackWaybillPreviewNo()))
        .catch(() => setWaybillNumber(fallbackWaybillPreviewNo()));
    }
  }, [isOpen, existingWaybill, sourceProposal]);

  const totalDelivered = useMemo(
    () => +items.reduce((sum, it) => sum + Number(it.qty_supplied || 0), 0).toFixed(2),
    [items]
  );

  if (!isOpen) return null;

  const updateItem = (idx: number, field: keyof WaybillItem, value: string | number) => {
    setItems((prev) =>
      prev.map((row, i) => {
        if (i !== idx) return row;
        const next = { ...row, [field]: value };
        if (field === 'qty_supplied') {
          const supplied = Number(value || 0);
          const needed = Number(next.qty_needed || 0);
          if (supplied === 0) next.remarks = 'BACKORDERED';
          else if (supplied < needed) next.remarks = 'PARTIAL';
          else if (next.remarks === 'PARTIAL' || next.remarks === 'BACKORDERED') next.remarks = 'SUPPLIED';
        }
        return next;
      })
    );
  };

  const addItemRow = () => {
    setItems((prev) => [
      ...prev,
      {
        sn: prev.length + 1,
        part_number: '',
        description: '',
        qty_needed: 1,
        qty_supplied: 1,
        remarks: 'SUPPLIED',
      },
    ]);
  };

  const removeItemRow = (idx: number) => {
    if (items.length <= 1) return;
    setItems((prev) => prev.filter((_, i) => i !== idx));
  };

  const persistWaybill = async (): Promise<Waybill | null> => {
    const cleanItems = items
      .filter((it) => it.description.trim())
      .map((it, idx) => ({
        sn: idx + 1,
        part_number: (it.part_number || '').trim(),
        description: it.description.trim(),
        qty_needed: Number(it.qty_needed || 0),
        qty_supplied: Number(it.qty_supplied || 0),
        remarks: (it.remarks || 'SUPPLIED').trim().toUpperCase(),
      }));

    if (cleanItems.length === 0) {
      setFeedback({ type: 'error', text: 'Please include at least one item line with a description.' });
      return null;
    }

    const payload = {
      waybill_number: waybillNumber.trim() || undefined,
      auto_assign: !savedWaybill,
      invoice_id: savedWaybill?.invoice_id ?? sourceProposal?.id ?? null,
      invoice_number: savedWaybill?.invoice_number ?? sourceProposal?.invoice_number ?? null,
      source_type: savedWaybill?.source_type ?? sourceProposal?.source_type ?? null,
      source_id: savedWaybill?.source_id ?? sourceProposal?.source_id ?? null,
      company: company.trim() || 'CLIENT',
      contact_name: contactName.trim() || 'Customer',
      contact_phone: contactPhone.trim(),
      email: email.trim(),
      delivery_address: deliveryAddress.trim(),
      your_ref: yourRef.trim(),
      sales_person: salesPerson.trim(),
      intro_text: introText.trim(),
      subject_line: subjectLine.trim(),
      items: cleanItems,
      delivered_by: deliveredBy.trim(),
      received_by: receivedBy.trim(),
      received_date: receivedDate || null,
      delivery_status: deliveryStatus,
      terms: terms.trim() || DEFAULT_TERMS,
      show_signature: showSignature,
    };

    const res = savedWaybill
      ? await updateWaybill(savedWaybill.id, payload)
      : await createWaybill(payload);

    setSavedWaybill(res.data);
    setWaybillNumber(res.data.waybill_number);
    onSaved?.(res.data);
    return res.data;
  };

  const handleSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const wb = await persistWaybill();
      if (wb) {
        setFeedback({ type: 'success', text: `Waybill ${wb.waybill_number} saved.` });
      }
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to save waybill.' });
    } finally {
      setSaving(false);
    }
  };

  const handlePrintPdf = async () => {
    setPrinting(true);
    setFeedback(null);
    try {
      const wb = savedWaybill ? await persistWaybill() : await persistWaybill();
      if (!wb) return;
      await openWaybillPdf(wb.id, wb.waybill_number);
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to open Waybill PDF.' });
    } finally {
      setPrinting(false);
    }
  };

  const handleEmailWaybill = async () => {
    if (!email.trim()) {
      setFeedback({ type: 'error', text: 'Customer email address is required to email the waybill.' });
      return;
    }
    setEmailing(true);
    setFeedback(null);
    try {
      const wb = await persistWaybill();
      if (!wb) return;
      const res = await sendWaybillEmail(wb.id);
      setSavedWaybill(res.data);
      setDeliveryStatus(res.data.delivery_status);
      onSaved?.(res.data);
      setFeedback({ type: 'success', text: res.message });
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to email Waybill.' });
    } finally {
      setEmailing(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-60 bg-black/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl max-w-5xl w-full max-h-[94vh] flex flex-col shadow-2xl border border-outline-variant overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Modal Header */}
        <div className="px-5 py-4 bg-deep-charcoal text-white flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 flex items-center justify-center">
              <span className="material-symbols-outlined">local_shipping</span>
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base sm:text-lg font-black">
                  {savedWaybill ? `Waybill ${savedWaybill.waybill_number}` : `Issue Waybill (${waybillNumber || 'MWB...'})`}
                </h2>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${STATUS_META[deliveryStatus].cls}`}>
                  {STATUS_META[deliveryStatus].label}
                </span>
              </div>
              <p className="text-xs text-white/70">
                Linked Proposal: {savedWaybill?.invoice_number || sourceProposal?.invoice_number || 'Direct'} • Print / Email Only (No Prices)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="bg-white/10 p-1 rounded-lg flex text-xs font-bold">
              <button
                type="button"
                onClick={() => setViewMode('edit')}
                className={`px-3 py-1 rounded cursor-pointer ${viewMode === 'edit' ? 'bg-white text-deep-charcoal' : 'text-white/80 hover:text-white'}`}
              >
                Edit Form
              </button>
              <button
                type="button"
                onClick={() => setViewMode('preview')}
                className={`px-3 py-1 rounded cursor-pointer ${viewMode === 'preview' ? 'bg-white text-deep-charcoal' : 'text-white/80 hover:text-white'}`}
              >
                Sheet Preview
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-full hover:bg-white/15 flex items-center justify-center text-white/80 cursor-pointer"
            >
              ✕
            </button>
          </div>
        </div>

        {feedback && (
          <div
            className={`px-5 py-2.5 text-xs font-bold border-b flex items-center justify-between ${
              feedback.type === 'success'
                ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                : 'bg-rose-50 text-rose-800 border-rose-200'
            }`}
          >
            <span>{feedback.text}</span>
            <button type="button" onClick={() => setFeedback(null)} className="underline text-[11px] cursor-pointer">
              Dismiss
            </button>
          </div>
        )}

        {/* Body */}
        <div className="p-5 overflow-y-auto flex-1 bg-slate-50/70">
          {viewMode === 'edit' ? (
            <form id="waybill-form" onSubmit={handleSave} className="space-y-5 text-xs">
              {/* Metadata Grid */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-white p-4 rounded-xl border border-slate-200">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Company *</label>
                  <input
                    required
                    value={company}
                    onChange={(e) => setCompany(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">ATTN / Contact Name *</label>
                  <input
                    required
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">YOUR REF (PO / Quote No)</label>
                  <input
                    value={yourRef}
                    onChange={(e) => setYourRef(e.target.value)}
                    placeholder="e.g. PO:4000263611"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Email (for PDF Dispatch)</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Phone</label>
                  <input
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Delivery Status</label>
                  <select
                    value={deliveryStatus}
                    onChange={(e) => setDeliveryStatus(e.target.value as WaybillStatus)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-bold bg-white"
                  >
                    <option value="prepared">Prepared</option>
                    <option value="dispatched">Dispatched</option>
                    <option value="partially_delivered">Partially Delivered</option>
                    <option value="delivered">Delivered (POD Confirmed)</option>
                  </select>
                </div>
                <div className="md:col-span-2">
                  <label className="font-bold text-slate-700 block mb-1">Factory / Site Delivery Address</label>
                  <input
                    value={deliveryAddress}
                    onChange={(e) => setDeliveryAddress(e.target.value)}
                    placeholder="Port Harcourt Factory, Rivers State"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Sales Person Contact Bar</label>
                  <input
                    value={salesPerson}
                    onChange={(e) => setSalesPerson(e.target.value)}
                    placeholder="Name  Phone  Email"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="font-bold text-slate-700 block mb-1">Introductory Line</label>
                  <input
                    value={introText}
                    onChange={(e) => setIntroText(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Table Sub-Header (Equipment / Scope)</label>
                  <input
                    value={subjectLine}
                    onChange={(e) => setSubjectLine(e.target.value)}
                    placeholder="e.g. SUPPLY SPARES FOR NK60.2 AIR COMPRESSOR"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg uppercase"
                  />
                </div>
              </div>

              {/* Dispatch Quantity Verification Table */}
              <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
                <div className="px-4 py-3 bg-slate-100 border-b border-slate-200 flex items-center justify-between">
                  <div>
                    <h3 className="font-black text-slate-800 uppercase tracking-wider">
                      Waybill Dispatch Items (No Pricing Shown)
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Adjust <strong>Qty Supplied</strong> &amp; <strong>Remarks</strong> for full or partial deliveries. Total supplied: <strong>{totalDelivered}</strong> item(s).
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={addItemRow}
                    className="px-3 py-1.5 rounded-lg bg-deep-charcoal text-white font-bold text-[11px] hover:bg-black cursor-pointer"
                  >
                    + Add Line
                  </button>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 text-[10px] font-black uppercase text-slate-500 bg-slate-50">
                        <th className="py-2 px-3 w-32">Product No.</th>
                        <th className="py-2 px-3">Description</th>
                        <th className="py-2 px-3 w-24 text-center">Qty Needed</th>
                        <th className="py-2 px-3 w-28 text-center">Qty Supplied</th>
                        <th className="py-2 px-3 w-36">Remarks</th>
                        <th className="py-2 px-2 w-10"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {items.map((it, idx) => (
                        <tr key={idx}>
                          <td className="p-2">
                            <input
                              value={it.part_number || ''}
                              onChange={(e) => updateItem(idx, 'part_number', e.target.value)}
                              placeholder="Part #"
                              className="w-full px-2 py-1.5 border border-slate-200 rounded font-mono text-xs"
                            />
                          </td>
                          <td className="p-2">
                            <input
                              required
                              value={it.description}
                              onChange={(e) => updateItem(idx, 'description', e.target.value)}
                              className="w-full px-2 py-1.5 border border-slate-200 rounded text-xs font-medium"
                            />
                          </td>
                          <td className="p-2">
                            <input
                              type="number"
                              min="0"
                              value={it.qty_needed}
                              onChange={(e) => updateItem(idx, 'qty_needed', Number(e.target.value))}
                              className="w-full px-2 py-1.5 border border-slate-200 rounded text-center font-bold"
                            />
                          </td>
                          <td className="p-2">
                            <input
                              type="number"
                              min="0"
                              value={it.qty_supplied}
                              onChange={(e) => updateItem(idx, 'qty_supplied', Number(e.target.value))}
                              className="w-full px-2 py-1.5 border border-emerald-300 bg-emerald-50/40 rounded text-center font-black text-emerald-800"
                            />
                          </td>
                          <td className="p-2">
                            <input
                              value={it.remarks || ''}
                              onChange={(e) => updateItem(idx, 'remarks', e.target.value)}
                              placeholder="SUPPLIED"
                              className="w-full px-2 py-1.5 border border-slate-200 rounded text-xs uppercase font-bold"
                            />
                          </td>
                          <td className="p-2 text-center">
                            <button
                              type="button"
                              onClick={() => removeItemRow(idx)}
                              disabled={items.length <= 1}
                              className="text-slate-400 hover:text-rose-600 disabled:opacity-30 cursor-pointer"
                            >
                              ✕
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Physical Handoff Sign-Off & Terms */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-white p-4 rounded-xl border border-slate-200">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Delivered By (Driver / Engineer)</label>
                  <input
                    value={deliveredBy}
                    onChange={(e) => setDeliveredBy(e.target.value)}
                    placeholder="Optional pre-fill name"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Received By (Client POD Name)</label>
                  <input
                    value={receivedBy}
                    onChange={(e) => setReceivedBy(e.target.value)}
                    placeholder="Record when signed copy returns"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Received Date</label>
                  <input
                    type="date"
                    value={receivedDate}
                    onChange={(e) => setReceivedDate(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="font-bold text-slate-700 block mb-1">Terms &amp; Conditions (Yellow Footer)</label>
                  <input
                    value={terms}
                    onChange={(e) => setTerms(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="flex items-end pb-1">
                  <label className="inline-flex items-center gap-2 font-bold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showSignature}
                      onChange={(e) => setShowSignature(e.target.checked)}
                    />
                    Include Authorized Signature
                  </label>
                </div>
              </div>
            </form>
          ) : (
            /* Live A4 Waybill Sheet Preview matching customer sample */
            <div className="bg-white border-2 border-black p-6 max-w-[780px] mx-auto shadow-md text-black text-xs">
              <div className="flex justify-between items-start gap-4 mb-2">
                <div>
                  <MandtechLogo height={28} />
                  <div className="text-[11px] font-bold mt-1">RC: - 9324886</div>
                  <div className="text-[10px] font-bold italic text-[#336699]">
                    DISTRIBUTORS OF <span className="text-[#00A859] not-italic">DENAIR</span> AIR COMPRESSORS IN NIGERIA
                  </div>
                </div>
                <div className="text-right text-[11px]">
                  <div className="font-black text-xs">MANDTECH SERVICES LIMITED</div>
                  <div>54 Old Refinery road, Elelenwo, Port-Harcourt</div>
                  <div>mandtechserviceslimited@gmail.com</div>
                  <div className="font-bold">Sales/Service: 08186538644</div>
                </div>
              </div>

              <div className="bg-[#d5f1da] border-2 border-black text-center font-black text-sm py-1 tracking-wider">
                WAYBILL
              </div>

              <div className="grid grid-cols-12 border-x-2 border-b-2 border-black">
                <div className="col-span-7 p-2.5 border-r-2 border-black space-y-0.5 uppercase">
                  <div className="font-bold">ATTN: {contactName}</div>
                  <div className="font-black text-xs">{company}</div>
                  <div className="text-[11px] whitespace-pre-line">{deliveryAddress || 'PORT HARCOURT, RIVERS STATE'}</div>
                </div>
                <div className="col-span-5 divide-y divide-black">
                  <div className="grid grid-cols-12">
                    <div className="col-span-5 bg-gray-100 px-2 py-1 font-bold border-r border-black">DOC. NO.:</div>
                    <div className="col-span-7 px-2 py-1 font-mono font-black">{waybillNumber}</div>
                  </div>
                  <div className="grid grid-cols-12">
                    <div className="col-span-5 bg-gray-100 px-2 py-1 font-bold border-r border-black">DATE:</div>
                    <div className="col-span-7 px-2 py-1">{new Date(savedWaybill?.created_at || Date.now()).toLocaleDateString('en-GB')}</div>
                  </div>
                  <div className="grid grid-cols-12">
                    <div className="col-span-5 bg-gray-100 px-2 py-1 font-bold border-r border-black">YOUR REF:</div>
                    <div className="col-span-7 px-2 py-1 font-bold">{yourRef || '—'}</div>
                  </div>
                </div>
              </div>

              <div className="border-x-2 border-b-2 border-black text-center italic font-bold py-1 text-[11px]">
                SALES PERSON : {salesPerson || 'MANDTECH SALES DESK  08186538644  sales@mandtech.com.ng'}
              </div>

              <div className="py-2 text-[11px] space-y-0.5">
                <div>Dear Sir,</div>
                <div>{introText}</div>
                <div>We look forward to offer the best of our Service.</div>
              </div>

              <table className="w-full border-2 border-black border-collapse text-[11px]">
                <thead>
                  <tr className="bg-gray-100 border-b-2 border-black text-center font-black">
                    <th className="border-r border-black py-1.5 px-2 w-24">Product No.</th>
                    <th className="border-r border-black py-1.5 px-2">Description</th>
                    <th className="border-r border-black py-1.5 px-2 w-20">Qty Needed</th>
                    <th className="border-r border-black py-1.5 px-2 w-20">Qty Supplied</th>
                    <th className="py-1.5 px-2 w-28">Remarks</th>
                  </tr>
                  {subjectLine.trim() && (
                    <tr className="border-b border-black bg-white">
                      <th colSpan={5} className="py-1 px-2 text-center font-black uppercase">
                        {subjectLine}
                      </th>
                    </tr>
                  )}
                </thead>
                <tbody>
                  {items.map((it, idx) => (
                    <tr key={idx} className="border-b border-gray-300">
                      <td className="border-r border-black py-1 px-2 text-center font-mono">{it.part_number}</td>
                      <td className="border-r border-black py-1 px-2 uppercase">{it.description}</td>
                      <td className="border-r border-black py-1 px-2 text-center">{it.qty_needed}</td>
                      <td className="border-r border-black py-1 px-2 text-center font-bold">{it.qty_supplied}</td>
                      <td className="py-1 px-2 text-center uppercase">{it.remarks || 'SUPPLIED'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="grid grid-cols-12 border-x-2 border-b-2 border-black">
                <div className="col-span-6 border-r-2 border-black p-3 flex items-center gap-3 min-h-[64px]">
                  <div className="font-bold leading-tight">
                    Authorized<br />Signature:
                  </div>
                  {showSignature && signature?.signature_data_url && (
                    <img src={signature.signature_data_url} alt="Authorized signature" className="h-11 object-contain" />
                  )}
                </div>
                <div className="col-span-6 p-3 flex items-center justify-center font-black text-xs text-center">
                  A total of {totalDelivered} Items has been delivered.
                </div>
              </div>

              <div className="grid grid-cols-2 border-x-2 border-b-2 border-black text-center">
                <div className="border-r-2 border-black p-3 pt-6">
                  <div className="font-bold mb-1 h-4">{deliveredBy}</div>
                  <div className="border-t border-black pt-1 font-bold text-[11px]">
                    Delivered by: Name, Signature &amp; Date
                  </div>
                </div>
                <div className="p-3 pt-6">
                  <div className="font-bold mb-1 h-4">
                    {receivedBy}{receivedDate ? ` (${new Date(receivedDate).toLocaleDateString('en-GB')})` : ''}
                  </div>
                  <div className="border-t border-black pt-1 font-bold text-[11px]">
                    Received by: Name, Signature &amp; Date
                  </div>
                </div>
              </div>

              <div className="bg-[#ffff00] border-x-2 border-b-2 border-black px-2 py-1 font-bold text-[10px] mb-2">
                {terms}
              </div>

              <BrandLogosFooter partners={DEFAULT_PARTNERS} />
            </div>
          )}
        </div>

        {/* Modal Footer Actions */}
        <div className="px-5 py-3.5 border-t border-outline-variant bg-white flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSave()}
              className="px-4 py-2 rounded-lg bg-deep-charcoal hover:bg-black text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-sm">save</span>
              {saving ? 'Saving...' : savedWaybill ? 'Update Waybill' : 'Save Waybill'}
            </button>

            <button
              type="button"
              disabled={printing}
              onClick={handlePrintPdf}
              className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-sm">picture_as_pdf</span>
              {printing ? 'Generating PDF...' : 'Print / Download PDF'}
            </button>

            <button
              type="button"
              disabled={emailing || !email.trim()}
              onClick={handleEmailWaybill}
              className="px-4 py-2 rounded-lg bg-primary hover:bg-black text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-sm">mail</span>
              {emailing ? 'Emailing PDF...' : 'Email Waybill to Client'}
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-bold cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
