import { useRef, useState } from 'react';
import type { TabType } from './Layout';
import {
  snoozeReminder,
  type PendingJobAlert,
  type UncompletedRemindersResponse,
} from '../services/remindersService';

interface PendingJobsSliderProps {
  data: UncompletedRemindersResponse | null;
  onNavigate?: (tab: TabType) => void;
  onAlertSnoozed?: (itemKey: string) => void;
}

export default function PendingJobsSlider({
  data,
  onNavigate,
  onAlertSnoozed,
}: PendingJobsSliderProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [snoozingKey, setSnoozingKey] = useState<string | null>(null);

  if (!data) return null;

  const { alerts, counts, debt_summary } = data;
  const hasDebtNotice =
    debt_summary.unbilled_count > 0 ||
    debt_summary.overdue_count > 0 ||
    debt_summary.total_debt > 0;

  if (alerts.length === 0 && !hasDebtNotice) {
    return null;
  }

  const fmtNaira = (val: number) =>
    `₦${new Intl.NumberFormat('en-NG', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(Number(val || 0))}`;

  const scrollTrack = (direction: 'left' | 'right') => {
    const el = trackRef.current;
    if (!el) return;
    const delta = Math.max(320, el.clientWidth * 0.72);
    el.scrollBy({ left: direction === 'right' ? delta : -delta, behavior: 'smooth' });
  };

  const handleSnooze = async (alert: PendingJobAlert) => {
    setSnoozingKey(alert.item_key);
    try {
      await snoozeReminder(alert.item_key, 24);
      onAlertSnoozed?.(alert.item_key);
    } catch {
      // ignore non-fatal snooze failure
    } finally {
      setSnoozingKey(null);
    }
  };

  const getSeverityStyle = (severity: PendingJobAlert['severity']) => {
    if (severity === 'emergency') {
      return {
        border: 'border-red-300 bg-red-50/70',
        badge: 'bg-red-600 text-white',
        label: 'EMERGENCY',
        icon: 'emergency_home',
      };
    }
    if (severity === 'stale') {
      return {
        border: 'border-orange-300 bg-orange-50/70',
        badge: 'bg-orange-600 text-white',
        label: 'STALE 72h+',
        icon: 'schedule',
      };
    }
    return {
      border: 'border-amber-300 bg-amber-50/70',
      badge: 'bg-amber-600 text-white',
      label: 'ATTENTION 24h+',
      icon: 'notifications_active',
    };
  };

  return (
    <section className="bg-white border border-outline-variant rounded-2xl p-4 sm:p-5 shadow-sm space-y-3.5">
      {/* Header Row + 1-Line Completed Jobs Debt Summary */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-xl">assignment_late</span>
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm sm:text-base font-black text-deep-charcoal">
                Uncompleted Jobs Action Queue
              </h2>
              {counts.total_alerts > 0 && (
                <span className="px-2 py-0.5 rounded-full text-[11px] font-black bg-deep-charcoal text-white">
                  {counts.total_alerts} Pending
                </span>
              )}
              {counts.emergency_count > 0 && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-red-100 text-red-700 border border-red-200">
                  {counts.emergency_count} Emergency
                </span>
              )}
              {counts.stale_count > 0 && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-orange-100 text-orange-800 border border-orange-200">
                  {counts.stale_count} Stale 3d+
                </span>
              )}
            </div>
            <p className="text-[11px] text-secondary">
              Flags emergencies immediately, unassigned/unquoted requests after 24h, and inactive jobs after 72h.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* 1-Line Completed Jobs with Debt & Unbilled Summary */}
          {hasDebtNotice && (
            <button
              type="button"
              onClick={() => onNavigate?.('receivables')}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-red-50 hover:bg-red-100 border border-red-200 text-xs font-bold text-red-900 transition-colors cursor-pointer"
              title="Open Completed Jobs & Debt Tracker"
            >
              <span className="material-symbols-outlined text-sm text-red-600">account_balance_wallet</span>
              <span>
                Completed Debt:{' '}
                <strong>{debt_summary.unbilled_count} Unbilled</strong>
                {' • '}
                <strong>
                  {debt_summary.overdue_count > 0
                    ? `${debt_summary.overdue_count} Overdue (${fmtNaira(debt_summary.overdue_total)})`
                    : `${fmtNaira(debt_summary.total_debt)} Unpaid`}
                </strong>
              </span>
              <span className="material-symbols-outlined text-sm">arrow_forward</span>
            </button>
          )}

          {alerts.length > 1 && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => scrollTrack('left')}
                className="w-8 h-8 rounded-lg border border-outline-variant bg-surface-container hover:bg-slate-200 flex items-center justify-center text-deep-charcoal cursor-pointer"
                title="Previous pending jobs"
              >
                <span className="material-symbols-outlined text-lg">chevron_left</span>
              </button>
              <button
                type="button"
                onClick={() => scrollTrack('right')}
                className="w-8 h-8 rounded-lg border border-outline-variant bg-surface-container hover:bg-slate-200 flex items-center justify-center text-deep-charcoal cursor-pointer"
                title="Next pending jobs"
              >
                <span className="material-symbols-outlined text-lg">chevron_right</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Horizontal Slider Track */}
      {alerts.length > 0 ? (
        <div
          ref={trackRef}
          className="flex gap-3 overflow-x-auto pb-1 snap-x snap-mandatory scroll-smooth"
          style={{ scrollbarWidth: 'thin' }}
        >
          {alerts.map((alert) => {
            const st = getSeverityStyle(alert.severity);
            return (
              <div
                key={alert.item_key}
                className={`snap-start shrink-0 w-[290px] sm:w-[320px] rounded-xl border p-3.5 flex flex-col justify-between gap-3 ${st.border}`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-black tracking-wide ${st.badge}`}>
                      <span className="material-symbols-outlined text-[12px]">{st.icon}</span>
                      {st.label}
                    </span>
                    <span className="text-[11px] font-mono font-black text-slate-800 bg-white/90 border border-slate-200 px-2 py-0.5 rounded">
                      {alert.ref_code}
                    </span>
                  </div>

                  <div>
                    <div className="text-xs font-black text-deep-charcoal truncate" title={alert.company}>
                      {alert.company}
                    </div>
                    <div className="text-xs font-semibold text-slate-700 truncate mt-0.5" title={alert.title}>
                      {alert.title}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
                    <span className="px-2 py-0.5 rounded bg-white text-slate-700 border border-slate-200">
                      {alert.category}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-white text-red-700 border border-red-200">
                      {alert.reason_label}
                    </span>
                    <span className="text-slate-500 capitalize">
                      • {alert.assigned_to ? alert.assigned_to.split('@')[0] : 'Unassigned'}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-black/10">
                  <button
                    type="button"
                    onClick={() => onNavigate?.(alert.target_tab)}
                    className="flex-1 inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg bg-deep-charcoal hover:bg-black text-white text-xs font-bold cursor-pointer transition-colors"
                  >
                    <span>Open Job</span>
                    <span className="material-symbols-outlined text-sm">arrow_forward</span>
                  </button>
                  <button
                    type="button"
                    disabled={snoozingKey === alert.item_key}
                    onClick={() => handleSnooze(alert)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-[11px] font-bold cursor-pointer disabled:opacity-50"
                    title="Hide this reminder for 24 hours"
                  >
                    <span className="material-symbols-outlined text-sm">snooze</span>
                    <span>{snoozingKey === alert.item_key ? '...' : '24h'}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-3.5 py-2 flex items-center gap-2">
          <span className="material-symbols-outlined text-base text-emerald-600">check_circle</span>
          <span>No overdue or stalled uncompleted jobs right now — review the completed-job debt notice above.</span>
        </div>
      )}
    </section>
  );
}
