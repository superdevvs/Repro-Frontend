import { apiClient } from './api';
import type {
  Message,
  EmailActivity,
  MessageTemplate,
  MessageChannelConfig,
  AutomationRule,
  AutomationRun,
  AutomationSimulationResult,
  AutomationTestResult,
  AutomationValidationState,
  MessageThread,
  ComposeEmailPayload,
  ScheduleEmailPayload,
  MessagingOverview,
  PaginatedResponseMeta,
  SmsThreadSummary,
  SmsThreadDetail,
  SmsMessageDetail,
  SmsContact,
  SmsAiSettings,
  SmsNumberConfig,
  EmailRecipient,
  EmailComposeRecipient,
  TemplatePreviewResult,
  MessagingBadgeCounts,
} from '@/types/messaging';

const toEmailRecipient = (value: unknown, fallbackId: number): EmailRecipient | null => {
  if (!value || typeof value !== 'object') {
    return null;
  }

  const record = value as Record<string, unknown>;
  if (typeof record.email !== 'string' || !record.email) {
    return null;
  }

  const numericId =
    typeof record.id === 'number' && Number.isFinite(record.id)
      ? record.id
      : typeof record.id === 'string' && Number.isFinite(Number(record.id))
        ? Number(record.id)
        : fallbackId;

  return {
    id: numericId,
    name: typeof record.name === 'string' ? record.name : undefined,
    email: record.email,
  };
};

// Overview
export const getMessagingOverview = async (): Promise<MessagingOverview> => {
  const response = await apiClient.get('/messaging/overview');
  return response.data;
};

export const getMessagingBadgeCounts = async (): Promise<MessagingBadgeCounts> => {
  const response = await apiClient.get('/messaging/badge-counts');
  const data = response.data ?? {};
  return {
    email: Number(data.email) || 0,
    sms: Number(data.sms) || 0,
    call: Number(data.call) || 0,
    total: Number(data.total) || 0,
  };
};

// Templates
export const getTemplates = async (params?: {
  channel?: string;
  scope?: string;
  category?: string;
  is_active?: boolean;
}): Promise<MessageTemplate[]> => {
  const response = await apiClient.get('/messaging/templates', { params });
  return response.data;
};

export const getTemplate = async (id: number): Promise<MessageTemplate> => {
  const response = await apiClient.get(`/messaging/templates/${id}`);
  return response.data;
};

export const createTemplate = async (data: Partial<MessageTemplate>): Promise<MessageTemplate> => {
  const response = await apiClient.post('/messaging/templates', data);
  return response.data;
};

export const updateTemplate = async (id: number, data: Partial<MessageTemplate>): Promise<MessageTemplate> => {
  const response = await apiClient.put(`/messaging/templates/${id}`, data);
  return response.data;
};

export const deleteTemplate = async (id: number): Promise<void> => {
  await apiClient.delete(`/messaging/templates/${id}`);
};

export const duplicateTemplate = async (id: number): Promise<MessageTemplate> => {
  const response = await apiClient.post(`/messaging/templates/${id}/duplicate`);
  return response.data;
};

export const testSendTemplate = async (
  id: number,
  data: {
    to: string;
    variables?: ComposeEmailPayload['variables'];
    template?: TemplateDraft;
  },
): Promise<void> => {
  await apiClient.post(`/messaging/templates/${id}/test-send`, data);
};

export const previewTemplate = async (
  id: number | null,
  variables?: ComposeEmailPayload['variables'],
  options?: { template?: TemplateDraft; theme?: 'light' | 'dark' },
): Promise<TemplatePreviewResult> => {
  const path = id === null ? '/messaging/templates/preview' : `/messaging/templates/${id}/preview`;
  const response = await apiClient.post(path, { variables, ...options });
  return response.data;
};

export type TemplateDraft = Pick<MessageTemplate,
  'channel' | 'name' | 'description' | 'category' | 'subject' | 'body_html' | 'body_text'
> & Partial<Pick<MessageTemplate, 'scope' | 'email_type' | 'override_enabled' | 'variables_json' | 'content_blocks_json' | 'editor_document_json'>>;

// Manual shoot notifications — catalogue-driven (EM Media + Notify Slice 1).
//
 // GET  /api/messaging/notifications/catalogue?shoot_id=
 // POST /api/messaging/notifications/manual-preview
 // POST /api/messaging/notifications/manual-send
 // Auth: admin/superadmin/editing_manager (assigned sales_rep catalogue list-only).

/** @deprecated Prefer catalogue endpoint; kept as offline fallback labels only. */
export const MANUAL_NOTIFICATION_TYPES = [
  'shoot_scheduled',
  'shoot_on_hold',
  'shoot_cancelled',
  'shoot_ready',
  'shoot_updated',
  'shoot_delivered',
  'payment_due',
  'payment_receipt',
] as const;

export type ManualNotificationType = string;

export type ManualNotificationRecipient = 'client' | 'photographer' | 'rep';

export type ManualNotificationChannel = 'email' | 'sms';

export interface NotificationCatalogueItem {
  type: string;
  label: string;
  category?: string | null;
  slug?: string | null;
  recipients: ManualNotificationRecipient[];
  channels: ManualNotificationChannel[];
  available: boolean;
  block_reason?: string | null;
  requires?: string[];
  optional_missing_ok?: string[];
  aliases?: string[];
}

export interface NotificationCatalogueResult {
  shoot_id: number;
  dashboard_link?: string | null;
  notifications: NotificationCatalogueItem[];
}

export interface ManualNotificationPreviewPayload {
  shoot_id: number;
  type: ManualNotificationType;
  recipient_type: ManualNotificationRecipient;
  channel?: ManualNotificationChannel;
}

export interface ManualNotificationSendPayload extends ManualNotificationPreviewPayload {
  channel: ManualNotificationChannel;
}

export interface ManualNotificationPreviewResult {
  subject: string | null;
  body_html: string | null;
  body_text: string | null;
  missing_variables: string[];
  missing_required?: string[];
  can_send?: boolean;
  block_reason?: string | null;
  dashboard_link?: string | null;
  recipients?: NotificationRecipientPerson[];
}

export interface ManualNotificationSendResult {
  status: string;
  message?: string;
  message_id: number | null;
  channel: ManualNotificationChannel;
  recipient_type: ManualNotificationRecipient;
}


export const getNotificationCatalogue = async (
  shootId: number,
): Promise<NotificationCatalogueResult> => {
  const response = await apiClient.get('/messaging/notifications/catalogue', {
    params: { shoot_id: shootId },
  });
  return response.data;
};

export const previewManualNotification = async (
  payload: ManualNotificationPreviewPayload,
): Promise<ManualNotificationPreviewResult> => {
  const response = await apiClient.post(
    '/messaging/notifications/manual-preview',
    payload,
  );
  return response.data;
};

export const sendManualNotification = async (
  payload: ManualNotificationSendPayload,
): Promise<ManualNotificationSendResult> => {
  const response = await apiClient.post(
    '/messaging/notifications/manual-send',
    payload,
  );
  return response.data;
};

/** One notify target from GET /messaging/notifications/recipients. */
export interface NotificationRecipientPerson {
  id: number;
  name: string;
  email?: string | null;
  phone?: string | null;
  role?: string | null;
  recipient_type: ManualNotificationRecipient;
}

export interface NotificationRecipientsResult {
  shoot_id: number;
  recipients: NotificationRecipientPerson[];
}

/** The shoot's client, assigned sales rep, and service-assigned photographers. */
export const getNotificationRecipients = async (
  shootId: number,
  recipientType?: ManualNotificationRecipient,
): Promise<NotificationRecipientsResult> => {
  try {
    const response = await apiClient.get('/messaging/notifications/recipients', {
      params: {
        shoot_id: shootId,
        ...(recipientType ? { recipient_type: recipientType } : {}),
      },
    });
    const data = response.data ?? {};
    const recipients = Array.isArray(data.recipients) ? data.recipients : [];
    return {
      shoot_id: Number(data.shoot_id) || shootId,
      recipients: recipients.map((row: Record<string, unknown>) => ({
        id: Number(row.id),
        name: String(row.name ?? ''),
        email: typeof row.email === 'string' ? row.email : null,
        phone: typeof row.phone === 'string' ? row.phone : null,
        role: typeof row.role === 'string' ? row.role : null,
        recipient_type: (row.recipient_type === 'photographer' || row.recipient_type === 'rep' ? row.recipient_type : 'client') as ManualNotificationRecipient,
      })).filter((row: NotificationRecipientPerson) => Number.isFinite(row.id) && row.id > 0),
    };
  } catch (error) {
    // Endpoint is admin-gated today; assigned sales_rep gets 403 until BE opens it.
    // Soft-fail so Save-confirm / background loads never toast a permission error.
    const status = (error as { response?: { status?: number }; publicError?: { status?: number } } | null)
      ?.response?.status
      ?? (error as { publicError?: { status?: number } } | null)?.publicError?.status;
    if (status === 403 || status === 401) {
      return { shoot_id: shootId, recipients: [] };
    }
    throw error;
  }
};

// Automations
export const getAutomations = async (params?: {
  trigger_type?: string;
  is_active?: boolean;
}): Promise<AutomationRule[]> => {
  const response = await apiClient.get('/messaging/automations', { params });
  return response.data;
};

export const getAutomation = async (id: number): Promise<AutomationRule> => {
  const response = await apiClient.get(`/messaging/automations/${id}`);
  return response.data;
};

export const createAutomation = async (data: Partial<AutomationRule>): Promise<AutomationRule> => {
  const response = await apiClient.post('/messaging/automations', data);
  return response.data;
};

export const updateAutomation = async (id: number, data: Partial<AutomationRule>): Promise<AutomationRule> => {
  const response = await apiClient.put(`/messaging/automations/${id}`, data);
  return response.data;
};

export const deleteAutomation = async (id: number): Promise<void> => {
  await apiClient.delete(`/messaging/automations/${id}`);
};

export const toggleAutomation = async (id: number): Promise<AutomationRule> => {
  const response = await apiClient.post(`/messaging/automations/${id}/toggle`);
  return response.data;
};

export const runAutomation = async (id: number): Promise<{ status: string; output?: string; automation: AutomationRule }> => {
  const response = await apiClient.post(`/messaging/automations/${id}/run`);
  return response.data;
};

export const testAutomation = async (
  id: number,
  data: { test_email: string; test_context?: ComposeEmailPayload['variables'] },
): Promise<AutomationTestResult> => {
  const response = await apiClient.post(`/messaging/automations/${id}/test`, data);
  return response.data;
};

export const validateAutomationWorkflow = async (
  workflow_definition_json: AutomationRule['workflow_definition_json'],
): Promise<AutomationValidationState> => {
  const response = await apiClient.post('/messaging/automations/validate', {
    workflow_definition_json,
  });
  return response.data;
};

export const simulateAutomation = async (
  id: number,
  test_context?: ComposeEmailPayload['variables'],
): Promise<AutomationSimulationResult> => {
  const response = await apiClient.post(`/messaging/automations/${id}/simulate`, {
    test_context,
  });
  return response.data;
};

export const getAutomationRuns = async (id: number): Promise<AutomationRun[]> => {
  const response = await apiClient.get(`/messaging/automations/${id}/runs`);
  return response.data?.data ?? [];
};

// Email Messages
export const getEmailMessages = async (params?: {
  status?: string;
  channel_id?: number;
  send_source?: string;
  search?: string;
  per_page?: number;
  page?: number;
}): Promise<{ data: Message[]; total: number; current_page: number; last_page: number }> => {
  const response = await apiClient.get('/messaging/email/messages', { params });
  return response.data;
};

export const getEmailActivity = async (id: number): Promise<EmailActivity> => {
  const response = await apiClient.get(`/messaging/email/messages/${id}/activity`);
  return response.data;
};

export const getEmailMessage = async (id: number): Promise<Message> => {
  const response = await apiClient.get(`/messaging/email/messages/${id}`);
  return response.data;
};

export const getEmailRecipients = async (): Promise<EmailRecipient[]> => {
  const response = await apiClient.get('/admin/users');
  // API commonly returns { users: [...] }
  const users = response.data?.users ?? response.data ?? [];
  return Array.isArray(users)
    ? users
        .map((user, idx) => toEmailRecipient(user, idx))
        .filter((recipient): recipient is EmailRecipient => Boolean(recipient))
    : [];
};

export const getEmailComposeRecipients = async (params?: {
  search?: string;
  limit?: number;
}): Promise<EmailComposeRecipient[]> => {
  const response = await apiClient.get('/messaging/email/recipients', { params });
  return Array.isArray(response.data) ? response.data : [];
};

export type StaffEmailRole = 'photographer' | 'salesRep';
export interface EmailAccountGroups {
  groups: { role: StaffEmailRole; eligible: number; excluded: number }[];
  fingerprint: string;
}

export async function getEmailAccountGroups() {
  return (await apiClient.get<EmailAccountGroups>('/messaging/email/account-groups')).data;
}

export async function scheduleAccountGroupEmail(data: {
  roles: StaffEmailRole[];
  fingerprint: string;
  subject: string;
  body_html: string;
  body_text?: string;
  template_id?: number;
  scheduled_at?: string;
  request_id: string;
}) {
  return (await apiClient.post<{ scheduled: number; scheduled_at: string }>(
    '/messaging/email/account-groups/schedule', data,
  )).data;
}

export const getEmailThreads = async (params?: {
  per_page?: number;
  page?: number;
}): Promise<{ data: MessageThread[]; total: number; current_page: number; last_page: number }> => {
  const response = await apiClient.get('/messaging/email/threads', { params });
  return response.data;
};

const appendComposeField = (formData: FormData, field: string, value?: string | string[]) => {
  if (!value) return;
  const list = Array.isArray(value) ? value : [value];
  if (list.length === 1) {
    formData.append(field, list[0]);
    return;
  }
  list.forEach((item) => formData.append(`${field}[]`, item));
};

export const composeEmail = async (data: ComposeEmailPayload): Promise<Message & { sent?: number; failed?: number; scheduled?: number }> => {
  // Use FormData if attachments are present
  if (data.attachments && data.attachments.length > 0) {
    const formData = new FormData();
    
    // Add all non-file fields
    appendComposeField(formData, 'to', data.to);
    if (data.subject) formData.append('subject', data.subject);
    if (data.body_html) formData.append('body_html', data.body_html);
    if (data.body_text) formData.append('body_text', data.body_text);
    if (data.reply_to) formData.append('reply_to', data.reply_to);
    if (data.channel_id) formData.append('channel_id', String(data.channel_id));
    if (data.template_id) formData.append('template_id', String(data.template_id));
    if (data.related_shoot_id) formData.append('related_shoot_id', String(data.related_shoot_id));
    if (data.related_shoot_context_type) formData.append('related_shoot_context_type', data.related_shoot_context_type);
    if (data.related_account_id) formData.append('related_account_id', String(data.related_account_id));
    if (data.related_invoice_id) formData.append('related_invoice_id', String(data.related_invoice_id));
    if (data.in_reply_to_message_id) formData.append('in_reply_to_message_id', String(data.in_reply_to_message_id));
    if (data.variables) formData.append('variables', JSON.stringify(data.variables));
    if (data.cc) data.cc.forEach((email) => formData.append('cc[]', email));
    if (data.bcc) data.bcc.forEach((email) => formData.append('bcc[]', email));
    
    // Add attachments
    data.attachments.forEach((file) => formData.append('attachments[]', file));
    
    const response = await apiClient.post('/messaging/email/compose', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return response.data;
  }
  
  const response = await apiClient.post('/messaging/email/compose', data);
  return response.data;
};

export const scheduleEmail = async (data: ScheduleEmailPayload): Promise<Message & { sent?: number; failed?: number; scheduled?: number }> => {
  // Use FormData if attachments are present
  if (data.attachments && data.attachments.length > 0) {
    const formData = new FormData();
    
    // Add all non-file fields
    appendComposeField(formData, 'to', data.to);
    if (data.subject) formData.append('subject', data.subject);
    if (data.body_html) formData.append('body_html', data.body_html);
    if (data.body_text) formData.append('body_text', data.body_text);
    if (data.reply_to) formData.append('reply_to', data.reply_to);
    if (data.channel_id) formData.append('channel_id', String(data.channel_id));
    if (data.template_id) formData.append('template_id', String(data.template_id));
    if (data.related_shoot_id) formData.append('related_shoot_id', String(data.related_shoot_id));
    if (data.related_shoot_context_type) formData.append('related_shoot_context_type', data.related_shoot_context_type);
    if (data.related_account_id) formData.append('related_account_id', String(data.related_account_id));
    if (data.related_invoice_id) formData.append('related_invoice_id', String(data.related_invoice_id));
    if (data.variables) formData.append('variables', JSON.stringify(data.variables));
    if (data.cc) data.cc.forEach((email) => formData.append('cc[]', email));
    if (data.bcc) data.bcc.forEach((email) => formData.append('bcc[]', email));
    formData.append('scheduled_at', data.scheduled_at);
    
    // Add attachments
    data.attachments.forEach((file) => formData.append('attachments[]', file));
    
    const response = await apiClient.post('/messaging/email/schedule', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return response.data;
  }
  
  const response = await apiClient.post('/messaging/email/schedule', data);
  return response.data;
};

export const retryEmail = async (id: number): Promise<Message> => {
  const response = await apiClient.post(`/messaging/email/messages/${id}/retry`);
  return response.data;
};

export const cancelEmail = async (id: number): Promise<Message> => {
  const response = await apiClient.post(`/messaging/email/messages/${id}/cancel`);
  return response.data;
};

export const markEmailThreadRead = async (id: number): Promise<void> => {
  await apiClient.post(`/messaging/email/threads/${id}/mark-read`);
};

// SMS
export const getSmsSenders = async (): Promise<SmsNumberConfig[]> => {
  const response = await apiClient.get('/messaging/sms/senders');
  return response.data.numbers ?? [];
};

export type SmsLine = { number: string; label?: string | null; unanswered?: number };

export const getSmsThreads = async (params?: {
  include_line_counts?: 1;
  line?: string;
  incoming?: 1;
  scope?: 'inbox' | 'system';
  per_page?: number;
  page?: number;
  filter?: string;
  search?: string;
}): Promise<{ data: SmsThreadSummary[]; lines?: SmsLine[]; meta: PaginatedResponseMeta }> => {
  const response = await apiClient.get('/messaging/sms/threads', { params });
  // Older APIs ignore unknown filters. Never present a mixed inbox as one business line.
  const rows: SmsThreadSummary[] = response.data.data ?? [];
  if (params?.line && (!Array.isArray(response.data.lines) || rows.some(row => row.businessNumber !== params.line))) {
    throw new Error('The SMS inbox did not confirm the selected phone line.');
  }
  if (params?.incoming && (response.data.incoming !== true || rows.some(row => row.lastDirection !== 'INBOUND'))) {
    throw new Error('The SMS inbox did not confirm the incoming filter.');
  }
  if (params?.filter === 'unanswered' && rows.some(row => !row.needsReply)) {
    throw new Error('The SMS inbox returned a conversation that no longer needs a reply.');
  }
  return {
    lines: response.data.lines ?? [],
    data: rows,
    meta: response.data.meta ?? {},
  };
};

export const getSmsThread = async (id: string | number): Promise<SmsThreadDetail> => {
  const response = await apiClient.get(`/messaging/sms/threads/${id}`);
  return response.data;
};

export interface SmsDirectoryRecipient {
  id: string;
  name: string;
  phone: string;
  kind: 'user' | 'client' | 'contact';
  subtitle?: string;
  user_id?: number | null;
}

export interface SmsGroupMemberRecord {
  id?: number;
  user_id?: number | null;
  name?: string | null;
  phone: string;
}

export interface SmsGroupRecord {
  id: number;
  name: string;
  member_count: number;
  members: SmsGroupMemberRecord[];
}

export interface SmsSendResult {
  message?: SmsMessageDetail;
  thread?: SmsThreadSummary;
  sent?: number;
  failed?: number;
  results?: Array<{ to: string; status: 'sent' | 'failed'; error?: string }>;
}

export const getSmsRecipients = async (params?: { search?: string; limit?: number; role?: string }): Promise<SmsDirectoryRecipient[]> => {
  const response = await apiClient.get('/messaging/sms/recipients', { params });
  return Array.isArray(response.data) ? response.data : [];
};

export const getSmsGroups = async (): Promise<SmsGroupRecord[]> => {
  const response = await apiClient.get('/messaging/sms/groups');
  return Array.isArray(response.data) ? response.data : [];
};

export const saveSmsGroup = async (data: {
  id?: number;
  name: string;
  members: Array<{ user_id?: number | null; name?: string | null; phone: string }>;
}): Promise<SmsGroupRecord> => {
  const payload = { name: data.name, members: data.members };
  const response = data.id
    ? await apiClient.put(`/messaging/sms/groups/${data.id}`, payload)
    : await apiClient.post('/messaging/sms/groups', payload);
  return response.data;
};

export const deleteSmsGroup = async (id: number): Promise<void> => {
  await apiClient.delete(`/messaging/sms/groups/${id}`);
};

export const sendSms = async (data: {
  to?: string | string[];
  recipients?: Array<{ phone: string; name?: string; user_id?: number | null }>;
  group_ids?: number[];
  body_text: string;
  sms_number_id?: number;
  contact_name?: string;
}): Promise<SmsSendResult> => {
  const response = await apiClient.post('/messaging/sms/send', data);
  return response.data;
};

export const sendSmsMessageToThread = async (
  threadId: string | number,
  data: { body: string; sms_number_id?: number },
): Promise<{
  message: SmsMessageDetail;
  thread: SmsThreadSummary;
  sent?: number;
  failed?: number;
}> => {
  const response = await apiClient.post(`/messaging/sms/threads/${threadId}/messages`, data);
  return response.data;
};

export const markSmsThreadRead = async (id: string | number): Promise<void> => {
  await apiClient.post(`/messaging/sms/threads/${id}/mark-read`);
};

export const resumeSmsThreadAi = async (id: string | number): Promise<{ thread: SmsThreadSummary }> => {
  const response = await apiClient.post(`/messaging/sms/threads/${id}/resume-ai`);
  return response.data;
};

export const updateSmsContact = async (
  contactId: string | number,
  data: {
    name?: string;
    email?: string;
    type?: string;
    numbers?: SmsContact['numbers'];
    tags?: string[];
    sms_ai_enabled?: boolean;
  },
): Promise<SmsContact> => {
  const response = await apiClient.put(`/messaging/contacts/${contactId}`, data);
  return response.data.contact;
};

export const updateSmsContactComment = async (
  contactId: string | number,
  comment: string,
): Promise<SmsContact> => {
  const response = await apiClient.put(`/messaging/contacts/${contactId}/comment`, { comment });
  return response.data.contact;
};

// Settings
export const getEmailSettings = async (): Promise<{ channels: MessageChannelConfig[] }> => {
  const response = await apiClient.get('/messaging/settings/email');
  return response.data;
};

export const saveEmailSettings = async (data: { channels: Partial<MessageChannelConfig>[] }): Promise<void> => {
  await apiClient.post('/messaging/settings/email', data);
};

export const createEmailChannel = async (data: Partial<MessageChannelConfig>): Promise<MessageChannelConfig> => {
  const response = await apiClient.post('/messaging/settings/email/channels', data);
  return response.data;
};

export const updateEmailChannel = async (id: number, data: Partial<MessageChannelConfig>): Promise<MessageChannelConfig> => {
  const response = await apiClient.put(`/messaging/settings/email/channels/${id}`, data);
  return response.data;
};

export const deleteEmailChannel = async (id: number): Promise<void> => {
  await apiClient.delete(`/messaging/settings/email/channels/${id}`);
};

export const testEmailChannel = async (id: number, test_email: string): Promise<void> => {
  await apiClient.post(`/messaging/settings/email/channels/${id}/test`, { test_email });
};

export const getSmsSettings = async (): Promise<{ numbers: SmsNumberConfig[]; ai?: SmsAiSettings }> => {
  const response = await apiClient.get('/messaging/settings/sms');
  return response.data;
};

export const saveSmsSettings = async (data: {
  numbers: SmsNumberConfig[];
  ai?: Partial<SmsAiSettings>;
}): Promise<{ status: string; numbers: SmsNumberConfig[]; ai?: SmsAiSettings }> => {
  const response = await apiClient.post('/messaging/settings/sms', data);
  return response.data;
};

export const testSmsConnection = async (sms_number_id?: number): Promise<{ success: boolean; message?: string; error?: string }> => {
  const response = await apiClient.post('/messaging/settings/sms/test-connection', { sms_number_id });
  return response.data;
};

export const testSmsSend = async (data: { to: string; message: string; sms_number_id?: number }): Promise<{ success: boolean; message_id?: string; error?: string }> => {
  const response = await apiClient.post('/messaging/settings/sms/test-send', data);
  return response.data;
};
