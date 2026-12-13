import { apiRequest } from './api';
import type { TabType } from '../components/Layout';

export type ReminderSeverity = 'emergency' | 'stale' | 'attention';

export interface PendingJobAlert {
  item_key: string;
  severity: ReminderSeverity;
  reason_label: string;
  category: string;
  target_tab: TabType;
  ref_code: string;
  company: string;
  title: string;
  status_label: string;
  assigned_to: string | null;
  hours_open: number;
  hours_stale: number;
  created_at: string;
  updated_at: string;
}

export interface UncompletedRemindersResponse {
  alerts: PendingJobAlert[];
  counts: {
    total_alerts: number;
    emergency_count: number;
    stale_count: number;
    attention_count: number;
    total_active_tickets: number;
    total_open_orders: number;
  };
  debt_summary: {
    total_debt: number;
    overdue_total: number;
    overdue_count: number;
    unbilled_count: number;
    total_open_debt_jobs: number;
  };
}

export async function fetchUncompletedReminders(): Promise<UncompletedRemindersResponse> {
  return apiRequest<UncompletedRemindersResponse>('/api/admin/reminders/uncompleted');
}

export async function snoozeReminder(
  item_key: string,
  hours = 24
): Promise<{ success: boolean; item_key: string; snoozed_until: string }> {
  return apiRequest<{ success: boolean; item_key: string; snoozed_until: string }>(
    '/api/admin/reminders/snooze',
    {
      method: 'POST',
      body: JSON.stringify({ item_key, hours }),
    }
  );
}
