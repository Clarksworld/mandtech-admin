import type { ClaimConflictResult } from '../services/quoteClaimService';
import type { Invoice } from '../services/invoicingService';

interface QuoteConflictModalProps {
  conflict: ClaimConflictResult | null;
  busy?: boolean;
  onOpenExisting: (invoice: Invoice) => void;
  onForceProceed: () => void;
  onCancel: () => void;
}

export default function QuoteConflictModal({
  conflict,
  busy = false,
  onOpenExisting,
  onForceProceed,
  onCancel,
}: QuoteConflictModalProps) {
  if (!conflict) return null;

  const inv = conflict.existing_invoice;
  const claimedAtText = conflict.claimed_at
    ? new Date(conflict.claimed_at).toLocaleString('en-GB', {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      })
    : null;

  const fmtAmount = (val?: number) =>
    new Intl.NumberFormat('en-NG', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(Number(val) || 0);

  return (
    <div className="fixed inset-0 bg-black/55 backdrop-blur-xs z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-amber-200 overflow-hidden animate-in fade-in duration-150">
        <div className="p-5 bg-amber-50 border-b border-amber-200 flex items-start gap-3">
          <div className="w-10 h-10 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-xl">warning</span>
          </div>
          <div className="flex-1 min-w-0">
            <h3 className="text-base font-black text-gray-900">
              {inv ? 'Quotation Already Exists' : 'Request Currently In Quote'}
            </h3>
            <p className="text-xs text-amber-900 mt-1 leading-relaxed">{conflict.error}</p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="text-amber-700 hover:text-black p-0.5"
          >
            <span className="material-symbols-outlined text-lg">close</span>
          </button>
        </div>

        <div className="p-5 space-y-3 text-xs text-gray-700">
          {conflict.claimed_by && (
            <div className="p-3 bg-gray-50 border border-outline-variant rounded-lg flex items-center justify-between gap-2">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500 block">
                  Assigned / Quoting Admin
                </span>
                <span className="font-bold text-gray-900">{conflict.claimed_by}</span>
              </div>
              {claimedAtText && (
                <span className="text-[11px] font-mono text-gray-500">{claimedAtText}</span>
              )}
            </div>
          )}

          {inv && (
            <div className="p-3 bg-blue-50/70 border border-blue-200 rounded-lg space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-mono font-black text-blue-900 text-xs">
                  {inv.invoice_number}
                </span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-white border border-blue-200 text-blue-800">
                  {inv.status}
                </span>
              </div>
              <div className="text-[11px] text-gray-700 flex items-center justify-between">
                <span>Total: <strong>₦{fmtAmount(inv.total)}</strong></span>
                {inv.created_by_email && (
                  <span className="truncate max-w-[190px] text-gray-500">
                    By {inv.created_by_email}
                  </span>
                )}
              </div>
            </div>
          )}

          <p className="text-[11px] text-gray-500 leading-relaxed">
            To avoid sending duplicate quotations with conflicting numbers to the client, open the existing quotation or confirm below if you need to take over and issue a separate revision.
          </p>
        </div>

        <div className="px-5 py-4 bg-gray-50 border-t border-outline-variant flex flex-col sm:flex-row justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="px-3.5 py-2 border border-outline-variant bg-white hover:bg-gray-100 rounded-lg text-xs font-bold text-gray-700 transition-colors"
          >
            Cancel
          </button>

          {inv && (
            <button
              type="button"
              onClick={() => onOpenExisting(inv)}
              disabled={busy}
              className="px-4 py-2 bg-primary text-white hover:bg-black rounded-lg text-xs font-bold transition-colors flex items-center justify-center gap-1.5"
            >
              <span className="material-symbols-outlined text-sm">open_in_new</span>
              <span>Open {inv.invoice_number}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onForceProceed}
            disabled={busy}
            className="px-3.5 py-2 bg-amber-600 text-white hover:bg-amber-700 rounded-lg text-xs font-bold transition-colors disabled:opacity-50"
          >
            {busy ? 'Claiming...' : inv ? 'Create New Quote Anyway' : 'Take Over & Quote'}
          </button>
        </div>
      </div>
    </div>
  );
}
