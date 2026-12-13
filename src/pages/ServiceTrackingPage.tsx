import { useState, useEffect, useCallback } from 'react';
import {
  fetchServiceTickets,
  fetchServiceTicketStats,
  createServiceTicket,
  updateServiceTicket,
  addServiceTicketLog,
  deleteServiceTicket,
  SERVICE_STAGE_META,
  type ServiceTicketStats,
} from '../services/ticketsService';
import type { ServiceTicket, ServiceTicketStatus } from '../services/types';
import type { TabType } from '../components/Layout';

interface ServiceTrackingPageProps {
  searchQuery?: string;
  onNavigate?: (tab: TabType) => void;
}

const ORDERED_STAGES: ServiceTicketStatus[] = [
  'received',
  'parts_staged',
  'assigned',
  'in_dispatch',
  'on_site_servicing',
  'testing_commissioning',
  'completed',
  'cancelled',
];

export default function ServiceTrackingPage({ searchQuery: externalSearch, onNavigate }: ServiceTrackingPageProps) {
  const [tickets, setTickets] = useState<ServiceTicket[]>([]);
  const [stats, setStats] = useState<ServiceTicketStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [sourceFilter, setSourceFilter] = useState<string>('all');
  const [localSearch, setLocalSearch] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  // Selected Ticket Manage Modal
  const [selectedTicket, setSelectedTicket] = useState<ServiceTicket | null>(null);
  const [editStatus, setEditStatus] = useState<ServiceTicketStatus>('received');
  const [editEngineer, setEditEngineer] = useState('');
  const [editEta, setEditEta] = useState('');
  const [editSiteAddress, setEditSiteAddress] = useState('');
  const [editNote, setEditNote] = useState('');
  const [saving, setSaving] = useState(false);

  // Quick Field Log input
  const [quickLog, setQuickLog] = useState('');
  const [addingLog, setAddingLog] = useState(false);

  // New Direct Service Job Modal
  const [showNewModal, setShowNewModal] = useState(false);
  const [newCompany, setNewCompany] = useState('');
  const [newContact, setNewContact] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newAddress, setNewAddress] = useState('');
  const [newAsset, setNewAsset] = useState('');
  const [newServiceType, setNewServiceType] = useState('Parts Replacement & On-Site Servicing');
  const [newUrgency, setNewUrgency] = useState<'Standard Route' | 'High Priority' | 'Emergency Site Breakdown'>('Standard Route');
  const [newEngineer, setNewEngineer] = useState('');
  const [newEta, setNewEta] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [creating, setCreating] = useState(false);

  const effectiveSearch = externalSearch || localSearch;

  const loadStats = useCallback(async () => {
    try {
      const res = await fetchServiceTicketStats();
      setStats(res.data);
    } catch {
      // non-blocking
    }
  }, []);

  const loadTickets = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchServiceTickets({
        status: statusFilter,
        source_type: sourceFilter,
        search: effectiveSearch,
        page,
        limit: 20,
      });
      setTickets(res.data || []);
      setTotalPages(res.pages || 1);
    } catch (err: any) {
      setError(err.message || 'Failed to load service jobs.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, sourceFilter, effectiveSearch, page]);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  useEffect(() => {
    loadTickets();
  }, [loadTickets]);

  const openManageModal = (t: ServiceTicket) => {
    setSelectedTicket(t);
    setEditStatus(t.status || 'received');
    setEditEngineer(t.assigned_engineer || '');
    setEditEta(t.eta || '');
    setEditSiteAddress(t.site_address || '');
    setEditNote('');
    setQuickLog('');
  };

  const handleSaveTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicket) return;
    setSaving(true);
    try {
      const res = await updateServiceTicket(selectedTicket.id, {
        status: editStatus,
        assigned_engineer: editEngineer,
        eta: editEta,
        site_address: editSiteAddress,
        log_note: editNote.trim() || undefined,
      });
      setSelectedTicket(res.data);
      setTickets((prev) => prev.map((t) => (t.id === selectedTicket.id ? res.data : t)));
      setEditNote('');
      loadStats();
    } catch (err: any) {
      alert(err.message || 'Failed to update service ticket');
    } finally {
      setSaving(false);
    }
  };

  const handleAddQuickLog = async () => {
    if (!selectedTicket || !quickLog.trim()) return;
    setAddingLog(true);
    try {
      await addServiceTicketLog(selectedTicket.id, quickLog.trim());
      setQuickLog('');
      await loadTickets();
      const updated = (await fetchServiceTickets({ search: selectedTicket.id, limit: 1 })).data?.[0];
      if (updated) setSelectedTicket(updated);
    } catch (err: any) {
      alert(err.message || 'Failed to append field log');
    } finally {
      setAddingLog(false);
    }
  };

  const handleCreateNewJob = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDesc.trim()) return;
    setCreating(true);
    try {
      const res = await createServiceTicket({
        source_type: 'direct',
        company_name: newCompany.trim(),
        contact_name: newContact.trim(),
        phone: newPhone.trim(),
        email: newEmail.trim(),
        site_address: newAddress.trim(),
        asset_serial_id: newAsset.trim() || 'COMPRESSOR / FIELD UNIT',
        service_type: newServiceType,
        urgency: newUrgency,
        assigned_engineer: newEngineer.trim() || undefined,
        eta: newEta.trim() || undefined,
        description: newDesc.trim(),
      });
      setShowNewModal(false);
      setNewCompany('');
      setNewContact('');
      setNewPhone('');
      setNewEmail('');
      setNewAddress('');
      setNewAsset('');
      setNewEngineer('');
      setNewEta('');
      setNewDesc('');
      await Promise.all([loadTickets(), loadStats()]);
      if (res?.data) openManageModal(res.data);
    } catch (err: any) {
      alert(err.message || 'Failed to create service job');
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm(`Delete service job ${id} permanently?`)) return;
    try {
      await deleteServiceTicket(id);
      if (selectedTicket?.id === id) setSelectedTicket(null);
      await Promise.all([loadTickets(), loadStats()]);
    } catch (err: any) {
      alert(err.message || 'Failed to delete ticket');
    }
  };

  return (
    <div className="space-y-6 pb-16">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-outline-variant pb-6">
        <div className="flex items-center gap-3">
          <span className="material-symbols-outlined text-primary text-3xl p-2 bg-primary/10 rounded-xl">
            engineering
          </span>
          <div>
            <h1 className="text-2xl font-black text-gray-900 tracking-tight">
              Field Servicing &amp; Dispatch Tracking
            </h1>
            <p className="text-secondary text-sm mt-0.5">
              Track engineer mobilization, parts staging, and on-site servicing milestones across spare parts requests, yard orders, and enquiries.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => { loadTickets(); loadStats(); }}
            className="px-3.5 py-2 bg-white border border-outline-variant rounded-lg text-xs font-bold text-gray-700 hover:bg-gray-50 flex items-center gap-1.5"
          >
            <span className="material-symbols-outlined text-base">refresh</span>
            <span>Refresh</span>
          </button>
          <button
            onClick={() => setShowNewModal(true)}
            className="px-4 py-2 bg-primary hover:bg-black text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-sm"
          >
            <span className="material-symbols-outlined text-base">add</span>
            <span>New Service Job</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-outline-variant rounded-xl p-4 shadow-2xs">
          <span className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">Active Service Jobs</span>
          <div className="text-2xl font-black text-primary mt-1">{stats?.active ?? '—'}</div>
          <span className="text-[11px] text-gray-400">Open field executions</span>
        </div>
        <div className="bg-white border border-outline-variant rounded-xl p-4 shadow-2xs">
          <span className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">Assigned / In Dispatch</span>
          <div className="text-2xl font-black text-amber-700 mt-1">
            {stats ? stats.assigned + stats.in_dispatch : '—'}
          </div>
          <span className="text-[11px] text-gray-400">Engineers mobilized</span>
        </div>
        <div className="bg-white border border-outline-variant rounded-xl p-4 shadow-2xs">
          <span className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">On-Site / Commissioning</span>
          <div className="text-2xl font-black text-indigo-700 mt-1">
            {stats ? stats.on_site_servicing + stats.testing_commissioning : '—'}
          </div>
          <span className="text-[11px] text-gray-400">Active site installation</span>
        </div>
        <div className="bg-white border border-outline-variant rounded-xl p-4 shadow-2xs">
          <span className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">Completed Jobs</span>
          <div className="text-2xl font-black text-emerald-700 mt-1">{stats?.completed ?? '—'}</div>
          <span className="text-[11px] text-gray-400">Signed off &amp; verified</span>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white border border-outline-variant rounded-xl p-4 flex flex-wrap items-center gap-3 shadow-2xs">
        <div className="relative flex-1 min-w-[220px]">
          <span className="material-symbols-outlined absolute left-3 top-2.5 text-gray-400 text-lg">search</span>
          <input
            type="text"
            placeholder="Search MT-ticket, company, engineer, order/request ref, quote..."
            value={localSearch}
            onChange={(e) => { setLocalSearch(e.target.value); setPage(1); }}
            className="w-full pl-9 pr-4 py-2 bg-surface-container-low border border-outline-variant rounded-lg text-sm outline-none focus:border-primary"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
          className="px-3 py-2 bg-surface-container-low border border-outline-variant rounded-lg text-xs font-bold outline-none"
        >
          <option value="all">All Stages</option>
          <option value="active">Active Only</option>
          {ORDERED_STAGES.map((st) => (
            <option key={st} value={st}>
              {SERVICE_STAGE_META[st].label}
            </option>
          ))}
        </select>

        <select
          value={sourceFilter}
          onChange={(e) => { setSourceFilter(e.target.value); setPage(1); }}
          className="px-3 py-2 bg-surface-container-low border border-outline-variant rounded-lg text-xs font-bold outline-none"
        >
          <option value="all">All Sources</option>
          <option value="spare_parts">Spare Parts Requests</option>
          <option value="order">Yard Cart Orders</option>
          <option value="enquiry">Get Enquiry / Support</option>
          <option value="direct">Direct Service Intake</option>
        </select>
      </div>

      {/* Table */}
      <div className="bg-white border border-outline-variant rounded-xl shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-14 text-center text-gray-400">
            <span className="material-symbols-outlined animate-spin text-3xl text-primary mb-2">sync</span>
            <p className="text-sm font-medium">Loading service dispatch tickets...</p>
          </div>
        ) : error ? (
          <div className="p-12 text-center text-rose-600 font-semibold">{error}</div>
        ) : tickets.length === 0 ? (
          <div className="p-14 text-center text-gray-400">
            <span className="material-symbols-outlined text-4xl mb-2">engineering</span>
            <p className="text-base font-bold text-gray-700">No service jobs match this filter</p>
            <p className="text-xs mt-1">
              Click <strong>Start Service Job</strong> on any Spare Parts Request, Order, or Enquiry requiring servicing — or create a new job above.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-gray-50 border-b border-outline-variant text-[11px] font-bold text-gray-500 uppercase tracking-wider">
                  <th className="py-3.5 px-4">Service Ticket</th>
                  <th className="py-3.5 px-4">Client &amp; Site</th>
                  <th className="py-3.5 px-4">Service Scope &amp; Source</th>
                  <th className="py-3.5 px-4">Engineer &amp; ETA</th>
                  <th className="py-3.5 px-4">Stage</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/60">
                {tickets.map((t) => {
                  const cfg = SERVICE_STAGE_META[t.status] || SERVICE_STAGE_META.received;
                  return (
                    <tr key={t.id} className="hover:bg-gray-50/70 transition-colors">
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className="font-mono font-black text-xs text-primary bg-primary/10 border border-primary/25 px-2 py-0.5 rounded">
                          {t.id}
                        </span>
                        <div className="text-[10px] text-gray-400 mt-1">
                          {t.created_at ? new Date(t.created_at).toLocaleDateString('en-GB') : ''}
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="font-bold text-gray-900">{t.company_name || 'Mandtech Client'}</div>
                        {(t.contact_name || t.phone) && (
                          <div className="text-xs text-gray-500">
                            {t.contact_name ? `${t.contact_name} • ` : ''}{t.phone}
                          </div>
                        )}
                        {t.site_address && (
                          <div className="text-[11px] text-gray-500 truncate max-w-xs">{t.site_address}</div>
                        )}
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="font-bold text-xs text-gray-800">{t.service_type}</div>
                        <div className="text-xs text-gray-500 truncate max-w-xs">{t.asset_serial_id}</div>
                        <div className="flex flex-wrap gap-1 mt-1">
                          {t.source_type && t.source_type !== 'direct' && (
                            <span className="text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200 px-1.5 py-0.5 rounded uppercase">
                              {t.source_type.replace('_', ' ')}
                              {t.source_id ? `: ${t.source_id.slice(0, 10).toUpperCase()}` : ''}
                            </span>
                          )}
                          {t.quoted_invoice_number && (
                            <span className="text-[10px] font-mono font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 px-1.5 py-0.5 rounded">
                              {t.quoted_invoice_number}
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 text-xs">
                        <div className="font-bold text-gray-800">
                          {t.assigned_engineer || <span className="text-gray-400 italic font-normal">Unassigned</span>}
                        </div>
                        {t.eta && (
                          <div className="text-[11px] text-gray-500 mt-0.5">ETA: {t.eta}</div>
                        )}
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="flex flex-col items-start gap-1">
                          <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold border ${cfg.badgeClass}`}>
                            <span className="material-symbols-outlined text-sm">{cfg.icon}</span>
                            {cfg.label}
                          </span>
                          {t.status === 'completed' && !t.invoice_summary && (
                            <button
                              type="button"
                              onClick={() => onNavigate?.('receivables')}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-black hover:bg-amber-200 cursor-pointer"
                            >
                              <span className="material-symbols-outlined text-[12px]">warning</span>
                              Unbilled Job
                            </button>
                          )}
                          {t.invoice_summary && Number(t.invoice_summary.balance_due || 0) > 0.01 && (
                            <button
                              type="button"
                              onClick={() => onNavigate?.('receivables')}
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-black border cursor-pointer ${
                                t.status === 'completed'
                                  ? 'bg-red-100 text-red-800 border-red-300 hover:bg-red-200'
                                  : 'bg-blue-50 text-blue-800 border-blue-200 hover:bg-blue-100'
                              }`}
                              title="View in Completed Jobs & Debt Tracker"
                            >
                              <span className="material-symbols-outlined text-[12px]">payments</span>
                              {t.status === 'completed' ? 'Debt' : 'Owed'}: ₦{Number(t.invoice_summary.balance_due).toLocaleString()}
                            </button>
                          )}
                          {t.invoice_summary && t.invoice_summary.status === 'paid' && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                              <span className="material-symbols-outlined text-[12px]">verified</span>
                              Paid
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 text-right whitespace-nowrap space-x-1">
                        <button
                          onClick={() => openManageModal(t)}
                          className="px-3 py-1.5 bg-primary text-white hover:bg-black text-xs font-bold rounded-lg transition-colors inline-flex items-center gap-1"
                        >
                          <span className="material-symbols-outlined text-sm">tune</span>
                          <span>Manage &amp; Log</span>
                        </button>
                        <button
                          onClick={() => handleDelete(t.id)}
                          className="p-1.5 text-gray-400 hover:text-rose-600 rounded-lg"
                          title="Delete service job"
                        >
                          <span className="material-symbols-outlined text-base">delete</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {!loading && totalPages > 1 && (
          <div className="p-4 border-t border-outline-variant flex items-center justify-between text-xs text-gray-500">
            <span>Page {page} of {totalPages}</span>
            <div className="flex gap-2">
              <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="px-3 py-1 border rounded disabled:opacity-40 font-bold">
                Previous
              </button>
              <button disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} className="px-3 py-1 border rounded disabled:opacity-40 font-bold">
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Manage & Field Timeline Modal */}
      {selectedTicket && (
        <div className="fixed inset-0 bg-black/55 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full shadow-2xl border border-outline-variant overflow-hidden max-h-[90vh] flex flex-col">
            <div className="p-5 border-b border-outline-variant bg-gray-50 flex items-center justify-between">
              <div>
                <span className="font-mono text-xs font-black text-primary bg-primary/10 px-2 py-0.5 rounded">
                  {selectedTicket.id}
                </span>
                <h3 className="text-lg font-black text-gray-900 mt-1">
                  {selectedTicket.company_name || 'Service Dispatch Job'}
                </h3>
                <p className="text-xs text-gray-500">
                  {selectedTicket.service_type} • {selectedTicket.asset_serial_id}
                </p>
              </div>
              <button onClick={() => setSelectedTicket(null)} className="text-gray-400 hover:text-black p-1">
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-5 text-xs">
              <div className="p-3 bg-gray-50 border border-outline-variant rounded-lg text-gray-700 leading-relaxed">
                <strong className="block text-[10px] uppercase tracking-wider text-gray-500 mb-1">Job Description</strong>
                {selectedTicket.description}
              </div>

              {editStatus === 'completed' && (!selectedTicket.invoice_summary || Number(selectedTicket.invoice_summary.balance_due || 0) > 0.01) && (
                <div className="p-3 bg-amber-50 border border-amber-300 rounded-xl flex items-center justify-between gap-3 text-amber-950">
                  <div className="flex items-start gap-2">
                    <span className="material-symbols-outlined text-amber-700 text-lg shrink-0">account_balance_wallet</span>
                    <div>
                      <div className="font-black text-xs">
                        {!selectedTicket.invoice_summary
                          ? 'Completed Job Has No Linked Invoice Yet'
                          : `Outstanding Balance on Completed Job: ₦${Number(selectedTicket.invoice_summary.balance_due).toLocaleString()}`}
                      </div>
                      <div className="text-[11px] text-amber-800">
                        {!selectedTicket.invoice_summary
                          ? 'Once marked completed, this job will automatically appear under Completed & Unbilled in the Debt Tracker.'
                          : `Document ${selectedTicket.invoice_summary.invoice_number} is still awaiting full settlement.`}
                      </div>
                    </div>
                  </div>
                  {onNavigate && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedTicket(null);
                        onNavigate('receivables');
                      }}
                      className="px-3 py-1.5 rounded-lg bg-amber-700 text-white font-bold text-[11px] shrink-0 hover:bg-amber-800 cursor-pointer"
                    >
                      Open Debt Tracker
                    </button>
                  )}
                </div>
              )}

              <form onSubmit={handleSaveTicket} className="space-y-3 border border-outline-variant rounded-xl p-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="font-bold text-gray-700 block mb-1">Service Stage</label>
                    <select
                      value={editStatus}
                      onChange={(e) => setEditStatus(e.target.value as ServiceTicketStatus)}
                      className="w-full p-2 border border-outline-variant rounded-lg font-bold bg-white outline-none focus:border-primary"
                    >
                      {ORDERED_STAGES.map((st) => (
                        <option key={st} value={st}>
                          {SERVICE_STAGE_META[st].label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="font-bold text-gray-700 block mb-1">Assigned Engineer(s)</label>
                    <input
                      type="text"
                      value={editEngineer}
                      onChange={(e) => setEditEngineer(e.target.value)}
                      placeholder="e.g. Engr. Musa + Engr. Chidi"
                      className="w-full p-2 border border-outline-variant rounded-lg outline-none focus:border-primary"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="font-bold text-gray-700 block mb-1">Schedule / ETA</label>
                    <input
                      type="text"
                      value={editEta}
                      onChange={(e) => setEditEta(e.target.value)}
                      placeholder="e.g. 14 Dec, 10:00 AM"
                      className="w-full p-2 border border-outline-variant rounded-lg outline-none focus:border-primary"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-gray-700 block mb-1">Site Location</label>
                    <input
                      type="text"
                      value={editSiteAddress}
                      onChange={(e) => setEditSiteAddress(e.target.value)}
                      placeholder="Site / plant address"
                      className="w-full p-2 border border-outline-variant rounded-lg outline-none focus:border-primary"
                    />
                  </div>
                </div>

                <div>
                  <label className="font-bold text-gray-700 block mb-1">Milestone Note (visible to customer tracking)</label>
                  <input
                    type="text"
                    value={editNote}
                    onChange={(e) => setEditNote(e.target.value)}
                    placeholder="Optional checkpoint note logged with this status update..."
                    className="w-full p-2 border border-outline-variant rounded-lg outline-none focus:border-primary"
                  />
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-4 py-2 bg-primary hover:bg-black text-white rounded-lg font-bold transition-colors disabled:opacity-50"
                  >
                    {saving ? 'Updating...' : 'Save Stage & Assignment'}
                  </button>
                </div>
              </form>

              {/* Field Log Timeline */}
              <div className="space-y-3">
                <h4 className="font-black text-gray-800 uppercase tracking-wider text-[11px]">
                  Live Field &amp; Servicing Timeline
                </h4>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={quickLog}
                    onChange={(e) => setQuickLog(e.target.value)}
                    placeholder="Add quick engineer / site update (e.g. Replaced separator & pressure-tested)..."
                    className="flex-1 p-2 border border-outline-variant rounded-lg outline-none focus:border-primary"
                  />
                  <button
                    type="button"
                    disabled={addingLog || !quickLog.trim()}
                    onClick={handleAddQuickLog}
                    className="px-3.5 py-2 bg-gray-900 text-white hover:bg-primary rounded-lg font-bold disabled:opacity-40"
                  >
                    {addingLog ? 'Adding...' : 'Post Update'}
                  </button>
                </div>

                <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                  {(selectedTicket.logs || []).length === 0 ? (
                    <p className="text-gray-400 italic">No log entries yet.</p>
                  ) : (
                    (selectedTicket.logs || []).map((log, i) => (
                      <div key={i} className="p-2.5 bg-gray-50 border border-outline-variant rounded-lg flex items-start justify-between gap-3">
                        <span className="text-gray-800 font-medium">{log.text}</span>
                        <span className="text-[11px] font-mono text-gray-500 shrink-0">{log.time}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Create New Direct Service Job Modal */}
      {showNewModal && (
        <div className="fixed inset-0 bg-black/55 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full shadow-2xl border border-outline-variant overflow-hidden">
            <div className="p-5 border-b border-outline-variant bg-gray-50 flex items-center justify-between">
              <h3 className="text-base font-black text-gray-900">Create New Service Dispatch Job</h3>
              <button onClick={() => setShowNewModal(false)} className="text-gray-400 hover:text-black">
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <form onSubmit={handleCreateNewJob} className="p-5 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <input required placeholder="Company Name *" value={newCompany} onChange={(e) => setNewCompany(e.target.value)} className="p-2 border rounded-lg" />
                <input placeholder="Contact Person" value={newContact} onChange={(e) => setNewContact(e.target.value)} className="p-2 border rounded-lg" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input placeholder="Phone" value={newPhone} onChange={(e) => setNewPhone(e.target.value)} className="p-2 border rounded-lg" />
                <input placeholder="Email" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} className="p-2 border rounded-lg" />
              </div>
              <input placeholder="Site Location / Address" value={newAddress} onChange={(e) => setNewAddress(e.target.value)} className="w-full p-2 border rounded-lg" />
              <div className="grid grid-cols-2 gap-3">
                <input placeholder="Compressor / Asset Serial" value={newAsset} onChange={(e) => setNewAsset(e.target.value)} className="p-2 border rounded-lg" />
                <select value={newUrgency} onChange={(e) => setNewUrgency(e.target.value as any)} className="p-2 border rounded-lg">
                  <option value="Standard Route">Standard Route</option>
                  <option value="High Priority">High Priority</option>
                  <option value="Emergency Site Breakdown">Emergency Site Breakdown</option>
                </select>
              </div>
              <input placeholder="Service Type (e.g. Overhaul & Servicing)" value={newServiceType} onChange={(e) => setNewServiceType(e.target.value)} className="w-full p-2 border rounded-lg" />
              <div className="grid grid-cols-2 gap-3">
                <input placeholder="Assigned Engineer(s)" value={newEngineer} onChange={(e) => setNewEngineer(e.target.value)} className="p-2 border rounded-lg" />
                <input placeholder="ETA / Schedule" value={newEta} onChange={(e) => setNewEta(e.target.value)} className="p-2 border rounded-lg" />
              </div>
              <textarea required rows={3} placeholder="Service Scope / Instructions *" value={newDesc} onChange={(e) => setNewDesc(e.target.value)} className="w-full p-2 border rounded-lg" />
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowNewModal(false)} className="px-4 py-2 border rounded-lg font-bold">Cancel</button>
                <button type="submit" disabled={creating} className="px-4 py-2 bg-primary text-white rounded-lg font-bold">
                  {creating ? 'Creating...' : 'Create Service Job'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
