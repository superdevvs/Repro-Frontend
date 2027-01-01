import { useMediaQuery } from '@/hooks/use-media-query';
import { usePageLoading } from '@/hooks/use-page-loading';
import { usePermission } from '@/hooks/usePermission';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { AlertCircle, X } from 'lucide-react';
import { toast } from '@/lib/sonner-toast';
import { useAuth } from '@/components/auth/AuthProvider';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { apiClient } from '@/services/api';
import {
  composeEmail,
  getEmailComposeRecipients,
  getEmailSettings,
  getTemplates,
  previewTemplate,
  scheduleAccountGroupEmail,
  scheduleEmail,
} from '@/services/messaging';
import { canSendExternalEmail } from '@/utils/messagingRoles';
import type {
  ComposeEmailPayload,
  MessagingJsonObject,
  MessagingJsonValue,
} from '@/types/messaging';
import { ComposeDirectoryButton } from './ComposeDirectory';
import { ComposeAccountGroups } from './ComposeAccountGroups';
import { EmailComposeView } from './EmailComposeView';
import { previewRecipientNames } from './emailRecipientPreview';
import {
  bodyTextToHtml,
  buildShootOption,
  EMAIL_REGEX,
  EMPTY_FORM,
  EMPTY_INPUTS,
  EMPTY_RECIPIENTS,
  emailScheduleUtc,
  getComposeErrorMessage,
  getComposeOutcome,
  groupComposeRecipients,
  isMessagingJsonObject,
  normalizeEmail,
  splitRecipientCandidates,
  variableLibrary,
  type ComposeDraft,
  type ComposeFormState,
  type ComposeRecipients,
  type ContactShootOption,
  type DraftAttachmentPlaceholder,
  type EmailComposeLocationState,
  type EmailComposeMode,
  type Priority,
  type RecipientErrors,
  type RecipientField,
  type RecipientInputs,
  type StaffAudience,
} from './emailComposeModel';

export default function EmailCompose() {
  const navigate = useNavigate();
  const location = useLocation();
  const { role, user, isImpersonating } = useAuth();
  const { can } = usePermission();
  const composeState = (location.state as EmailComposeLocationState | null) ?? {};
  const composeMode: EmailComposeMode =
    composeState.mode === 'reply' || composeState.mode === 'forward' || composeState.mode === 'compose'
      ? composeState.mode
      : 'compose';
  const originalMessage = composeState.message;
  const isInternalReply = composeMode === 'reply' && originalMessage?.provider === 'INTERNAL';
  const canSendExternal = canSendExternalEmail(role) && !isInternalReply;
  const canUseGroups = canSendExternal && composeMode === 'compose' && !originalMessage
    && !isImpersonating && (role === 'admin' || role === 'superadmin') && can('accounts', 'view');
  const compactDirectory = useMediaQuery('(max-width: 1024px)');

  const [form, setForm] = useState<ComposeFormState>(EMPTY_FORM);
  const [recipients, setRecipients] = useState<ComposeRecipients>(EMPTY_RECIPIENTS);
  const [recipientInputs, setRecipientInputs] = useState<RecipientInputs>(EMPTY_INPUTS);
  const [recipientErrors, setRecipientErrors] = useState<RecipientErrors>({});
  const [showCcBcc, setShowCcBcc] = useState(false);
  const [attachments, setAttachments] = useState<File[]>([]);
  const [draftAttachments, setDraftAttachments] = useState<DraftAttachmentPlaceholder[]>([]);
  const [priority, setPriority] = useState<Priority>('normal');
  const [previewMode, setPreviewMode] = useState(false);
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  const [directoryField, setDirectoryField] = useState<RecipientField | null>(null);
  const [directorySearch, setDirectorySearch] = useState('');
  const [debouncedDirectorySearch, setDebouncedDirectorySearch] = useState('');
  const [showScheduleDialog, setShowScheduleDialog] = useState(false);
  const [reviewGroupNow, setReviewGroupNow] = useState(false);
  const [selectedGroups, setSelectedGroups] = useState<StaffAudience>();
  const audience = canUseGroups ? selectedGroups : undefined;
  const [draftHydrated, setDraftHydrated] = useState(false);
  const [draftWasRestored, setDraftWasRestored] = useState(false);
  const [templateCustomized, setTemplateCustomized] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const draftKey = `email-compose-draft:${user?.id ?? 'anonymous'}:${composeMode}:${originalMessage?.id ?? (composeState.prefillTemplateId ? 'template-'+composeState.prefillTemplateId : 'new')}`;

  const currentMode = useMemo(() => {
    if (composeMode === 'reply') {
      return {
        title: 'Reply',
        subtitle: 'Respond with context and clear next steps',
        sendLabel: 'Send Reply',
      };
    }

    if (composeMode === 'forward') {
      return {
        title: 'Forward',
        subtitle: 'Pass along the message with supporting context',
        sendLabel: 'Forward Email',
      };
    }

    return {
      title: canSendExternal ? 'Compose Email' : 'New Message',
      subtitle: canSendExternal ? 'Transactional outbound workspace' : 'Choose the shoot, add the details, and send it to the right internal team.',
      sendLabel: canSendExternal ? 'Send Email' : 'Send Message',
    };
  }, [canSendExternal, composeMode]);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedDirectorySearch(directorySearch.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [directorySearch]);

  const { data: contactShootOptions = [], isLoading: isLoadingContactShoots } = useQuery({
    queryKey: ['contact-shoot-options', user?.id, form.related_shoot_context_type],
    enabled: !canSendExternal && !isInternalReply && Boolean(form.related_shoot_context_type),
    queryFn: async () => {
      const contextType = form.related_shoot_context_type;
      const tabs = contextType === 'previous_shoot' ? ['completed', 'delivered'] : ['scheduled'];
      const responses = await Promise.all(
        tabs.map((tab) =>
          apiClient.get('/shoots', {
            params: {
              tab,
              per_page: 100,
            },
          }),
        ),
      );

      const seen = new Set<string>();

      return responses
        .flatMap((response) => {
          const payload = response.data;
          const records = Array.isArray(payload?.data) ? payload.data : [];
          return records
            .map((record) => buildShootOption(record as Record<string, unknown>))
            .filter((record): record is ContactShootOption => Boolean(record));
        })
        .filter((record) => {
          if (seen.has(record.id)) {
            return false;
          }

          seen.add(record.id);
          return true;
        })
        .sort((left, right) => left.label.localeCompare(right.label));
    },
  });

  useEffect(() => {
    try {
      const rawDraft = window.localStorage.getItem(draftKey);
      if (!rawDraft) {
        setDraftHydrated(true);
        return;
      }

      const parsedDraft = JSON.parse(rawDraft) as ComposeDraft;
      if (parsedDraft.version !== 1) {
        setDraftHydrated(true);
        return;
      }

      setForm((prev) => ({ ...prev, ...parsedDraft.form }));
      // Addresses hidden by a group selection must never become the recipients on a restricted session.
      setRecipients(parsedDraft.audience && !canUseGroups ? EMPTY_RECIPIENTS : parsedDraft.recipients ?? EMPTY_RECIPIENTS);
      setSelectedGroups(canUseGroups ? parsedDraft.audience : undefined);
      setShowCcBcc(Boolean(parsedDraft.showCcBcc));
      setPriority(parsedDraft.priority ?? 'normal');
      setPreviewMode(Boolean(parsedDraft.previewMode));
      setDraftAttachments(parsedDraft.attachments ?? []);
      setDraftWasRestored(true);
      setTemplateCustomized(Boolean(parsedDraft.form?.template_id));
    } catch {
      window.localStorage.removeItem(draftKey);
    } finally {
      setDraftHydrated(true);
    }
  }, [draftKey, canUseGroups]);

  useEffect(() => {
    if (!originalMessage || draftWasRestored) {
      return;
    }

    const baseSubject = originalMessage.subject || '';
    const prefix = composeMode === 'reply' ? 'Re: ' : composeMode === 'forward' ? 'Fwd: ' : '';
    const quotedBody = originalMessage.body_text
      ? `\n\n---- Original message ----\n${originalMessage.body_text}`
      : '';

    setForm((prev) => ({
      ...prev,
      subject: prev.subject || `${prefix}${baseSubject}`,
      body_text: prev.body_text || composeState.prefillBody || (composeMode === 'forward' ? quotedBody.trimStart() : ''),
      body_html: prev.body_html
        || (composeState.prefillBody ? bodyTextToHtml(composeState.prefillBody) : '')
        || (composeMode === 'forward' ? bodyTextToHtml(quotedBody.trimStart()) : ''),
      related_shoot_id: prev.related_shoot_id || (originalMessage.related_shoot_id ? String(originalMessage.related_shoot_id) : ''),
      related_shoot_context_type: prev.related_shoot_context_type || originalMessage.related_shoot_context_type || '',
      related_account_id: prev.related_account_id || (originalMessage.related_account_id ? String(originalMessage.related_account_id) : ''),
      related_invoice_id: prev.related_invoice_id || (originalMessage.related_invoice_id ? String(originalMessage.related_invoice_id) : ''),
    }));

    if (canSendExternal && originalMessage.from_address) {
      setRecipients((prev) => ({ ...prev, to: [normalizeEmail(originalMessage.from_address!)] }));
    }
  }, [canSendExternal, composeMode, composeState.prefillBody, draftWasRestored, originalMessage]);

  useEffect(() => {
    if (!draftHydrated) {
      return;
    }

    const timer = window.setTimeout(() => {
      const attachmentPlaceholders = [
        ...draftAttachments,
        ...attachments.map((file) => ({
          name: file.name,
          size: file.size,
          type: file.type || 'application/octet-stream',
          needsReattach: true,
        })),
      ];

      const hasContent = Boolean(
        audience
        || recipients.to.length
        || recipients.cc.length
        || recipients.bcc.length
        || form.subject.trim()
        || form.body_text.trim()
        || form.template_id
        || form.related_shoot_id
        || form.related_shoot_context_type
        || form.related_account_id
        || form.related_invoice_id
        || form.variables.trim()
        || attachments.length
        || draftAttachments.length,
      );

      if (!hasContent) {
        window.localStorage.removeItem(draftKey);
        return;
      }

      const draft: ComposeDraft = {
        version: 1,
        audience,
        form,
        recipients,
        showCcBcc,
        priority,
        previewMode,
        attachments: attachmentPlaceholders,
      };

      window.localStorage.setItem(draftKey, JSON.stringify(draft));
      setLastSaved(new Date());
    }, 700);

    return () => window.clearTimeout(timer);
  }, [attachments, audience, draftAttachments, draftHydrated, draftKey, form, previewMode, priority, recipients, showCcBcc]);

  useEffect(() => {
    if (isInternalReply) {
      return;
    }

    if (!form.related_shoot_context_type) {
      if (form.related_shoot_id) {
        setForm((prev) => ({ ...prev, related_shoot_id: '' }));
      }
      return;
    }

    if (form.related_shoot_id && !contactShootOptions.some((option) => option.id === form.related_shoot_id)) {
      setForm((prev) => ({ ...prev, related_shoot_id: '' }));
    }
  }, [contactShootOptions, form.related_shoot_context_type, form.related_shoot_id, isInternalReply]);

  const { data: settingsData, isLoading: settingsLoading } = useQuery({
    queryKey: ['email-settings', canSendExternal],
    queryFn: getEmailSettings,
    enabled: canSendExternal,
  });

  const { data: templates = [], isLoading: templatesLoading } = useQuery({
    queryKey: ['email-templates'],
    queryFn: () => getTemplates({ channel: 'EMAIL', is_active: true }),
    enabled: canSendExternal,
  });

  const { data: directoryMatches = [] } = useQuery({
    queryKey: ['email-compose-recipients', user?.id, role, debouncedDirectorySearch],
    staleTime: 0,
    queryFn: () => getEmailComposeRecipients({
      search: debouncedDirectorySearch || undefined,
      limit: 20,
    }),
    enabled: canSendExternal && directoryField !== null,
  });

  const parsedVariables = useMemo(() => {
    if (!form.variables.trim()) {
      return undefined;
    }

    try {
      const parsed = JSON.parse(form.variables) as unknown;
      return isMessagingJsonObject(parsed) ? parsed : undefined;
    } catch {
      return undefined;
    }
  }, [form.variables]);

  const variableJsonError = useMemo(() => {
    if (!form.variables.trim()) {
      return undefined;
    }

    try {
      const parsed = JSON.parse(form.variables) as unknown;
      return isMessagingJsonObject(parsed) ? undefined : 'Variables must be a JSON object.';
    } catch {
      return 'Variables must be valid JSON.';
    }
  }, [form.variables]);

  const previewVariables = useMemo(() => {
    const merged: Record<string, MessagingJsonValue> = {
      ...(parsedVariables ?? {}),
    };

    if (form.related_shoot_id) merged.shoot_id = Number(form.related_shoot_id);
    if (form.related_account_id) merged.account_id = Number(form.related_account_id);
    if (form.related_invoice_id) merged.invoice_id = Number(form.related_invoice_id);

    return merged as MessagingJsonObject;
  }, [form.related_account_id, form.related_invoice_id, form.related_shoot_id, parsedVariables]);

  const { data: templatePreviewData, isLoading: templatePreviewLoading } = useQuery({
    queryKey: ['email-template-preview', form.template_id, previewVariables],
    queryFn: () => previewTemplate(Number(form.template_id), previewVariables),
    enabled: canSendExternal && Boolean(form.template_id) && !variableJsonError,
  });

  usePageLoading(!draftHydrated || settingsLoading || templatesLoading || isLoadingContactShoots || templatePreviewLoading);

  const channels = useMemo(() => settingsData?.channels ?? [], [settingsData?.channels]);
  const defaultChannel = channels.find((channel) => channel.is_default) ?? channels[0];
  const groupConflict = attachments.length || draftAttachments.length ? 'Remove attachments before using account groups.'
    : form.related_shoot_id || form.related_shoot_context_type || form.related_invoice_id || form.related_account_id
      ? 'Remove the linked shoot, invoice or account before using account groups.'
    : form.reply_to || form.variables.trim() || (form.channel_id && defaultChannel && form.channel_id !== String(defaultChannel.id))
      ? 'Use the default sender and clear Reply-To and custom variables before using account groups.'
    : undefined;

  useEffect(() => {
    if (!canSendExternal || form.channel_id || !defaultChannel) {
      return;
    }

    if (defaultChannel?.id) {
      setForm((prev) => ({ ...prev, channel_id: String(defaultChannel.id) }));
    }
  }, [canSendExternal, defaultChannel, form.channel_id]);

  const selectedTemplate = useMemo(
    () => templates.find((template) => template.id === Number(form.template_id)),
    [form.template_id, templates],
  );

  // The directory applies account restrictions even to recent recipients.
  const directoryGroups = useMemo(() => groupComposeRecipients(directoryMatches), [directoryMatches]);

  const templateSuggestions = useMemo(() => {
    const templateVars = (selectedTemplate?.variables_json ?? []).map((name) => ({
      name,
      label: name.replace(/_/g, ' '),
      source: 'template',
    }));

    const seen = new Set<string>();
    return [...variableLibrary, ...templateVars].filter((entry) => {
      if (seen.has(entry.name)) return false;
      seen.add(entry.name);
      return true;
    });
  }, [selectedTemplate?.variables_json]);

  const messageInfo = useMemo(() => {
    const totalRecipients = canSendExternal
      ? recipients.to.length + recipients.cc.length + recipients.bcc.length
      : (form.related_shoot_id ? 1 : 0);
    const previewText = form.body_text.trim() || templatePreviewData?.body_text?.trim() || '';

    return {
      recipients: audience?.eligible ?? totalRecipients,
      words: previewText ? previewText.split(/\s+/).filter(Boolean).length : 0,
      characters: previewText.length,
      attachments: attachments.length,
    };
  }, [attachments.length, audience, canSendExternal, form.body_text, form.related_shoot_id, recipients.bcc.length, recipients.cc.length, recipients.to.length, templatePreviewData?.body_text]);

  const subjectPreview = previewRecipientNames(form.subject);
  const bodyPreview = previewRecipientNames(form.body_html || bodyTextToHtml(form.body_text));
  const previewUsesRecipientSample = canSendExternal && (subjectPreview.usesSample || bodyPreview.usesSample);
  const previewSubject = !audience && !templateCustomized && templatePreviewData?.subject
    ? templatePreviewData.subject
    : canSendExternal ? subjectPreview.content : form.subject;
  const previewBodyHtml = !audience && !templateCustomized && templatePreviewData?.body_html
    ? templatePreviewData.body_html
    : canSendExternal ? bodyPreview.content : form.body_html || bodyTextToHtml(form.body_text);
  const isMissingRequiredShootContext = !canSendExternal && !isInternalReply
    && (!form.related_shoot_context_type || !form.related_shoot_id);

  const onComposeSuccess = (result: Awaited<ReturnType<typeof composeEmail>>, action: 'sent' | 'scheduled') => {
    window.localStorage.removeItem(draftKey);
    const { title, failures } = getComposeOutcome(result, action);
    if (failures.length) {
      toast.warning(title, {
        duration: 12000,
        description: (
          <ul className="max-h-48 space-y-1 overflow-y-auto break-words">
            {failures.map((failure) => <li key={failure}>{failure}</li>)}
          </ul>
        ),
      });
    } else {
      toast.success(canSendExternal ? title : 'Message sent successfully.');
    }
    navigate('/messaging/email/inbox');
  };

  const sendMutation = useMutation({
    mutationFn: composeEmail,
    onSuccess: (result) => onComposeSuccess(result, 'sent'),
    onError: (error) => {
      toast.error(getComposeErrorMessage(error, 'Failed to send email.'));
    },
  });

  const scheduleMutation = useMutation({
    mutationFn: scheduleEmail,
    onSuccess: (result) => onComposeSuccess(result, 'scheduled'),
    onError: (error) => {
      toast.error(getComposeErrorMessage(error, 'Failed to schedule email.'));
    },
  });

  const groupMutation = useMutation({
    mutationFn: scheduleAccountGroupEmail,
    onSuccess: ({ scheduled }) => {
      window.localStorage.removeItem(draftKey);
      toast.success(`${scheduled} individual ${scheduled === 1 ? 'email' : 'emails'} ${reviewGroupNow ? 'queued' : 'scheduled'}.`);
      navigate('/messaging/email/inbox');
    },
    onError: (error) => {
      if ((error as { response?: { status?: number } }).response?.status === 409) {
        setSelectedGroups(current => current && { ...current, fingerprint: '' });
        setReviewGroupNow(false);
        setShowScheduleDialog(false);
      }
      toast.error(getComposeErrorMessage(error, 'Could not schedule the group email.'));
    },
  });

  const setFormValue = <K extends keyof ComposeFormState>(key: K, value: ComposeFormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const setRecipientInput = (field: RecipientField, value: string) => {
    setRecipientInputs((prev) => ({ ...prev, [field]: value }));
    setRecipientErrors((prev) => ({ ...prev, [field]: undefined }));
  };

  const addRecipient = (field: RecipientField, email: string) => {
    const normalized = normalizeEmail(email);
    if (!EMAIL_REGEX.test(normalized)) {
      setRecipientErrors((prev) => ({ ...prev, [field]: 'Enter a valid email address.' }));
      return;
    }

    setRecipients((prev) => {
      const cleared = {
        to: prev.to.filter((item) => item !== normalized),
        cc: prev.cc.filter((item) => item !== normalized),
        bcc: prev.bcc.filter((item) => item !== normalized),
      };

      return {
        ...cleared,
        [field]: [...cleared[field], normalized],
      };
    });

    setRecipientInputs((prev) => ({ ...prev, [field]: '' }));
    setRecipientErrors((prev) => ({ ...prev, [field]: undefined }));
  };

  const commitRecipientInput = (field: RecipientField) => {
    const rawValue = recipientInputs[field];
    if (!rawValue.trim()) {
      return;
    }

    const candidates = splitRecipientCandidates(rawValue);
    if (candidates.length === 0) {
      setRecipientInputs((prev) => ({ ...prev, [field]: '' }));
      return;
    }

    const valid = candidates.filter((candidate) => EMAIL_REGEX.test(candidate));
    const invalid = candidates.filter((candidate) => !EMAIL_REGEX.test(candidate));

    if (valid.length === 0) {
      setRecipientErrors((prev) => ({ ...prev, [field]: 'Enter a valid email address.' }));
      return;
    }

    if (invalid.length > 0) {
      setRecipientErrors((prev) => ({
        ...prev,
        [field]: `Ignored invalid address${invalid.length > 1 ? 'es' : ''}: ${invalid.join(', ')}`,
      }));
    }

    valid.forEach((candidate) => addRecipient(field, candidate));
  };

  const removeRecipient = (field: RecipientField, email: string) => {
    setRecipients((prev) => ({
      ...prev,
      [field]: prev[field].filter((entry) => entry !== email),
    }));
  };

  const attachFiles = (files: FileList | null) => {
    const nextFiles = Array.from(files ?? []);
    if (nextFiles.length === 0) {
      return;
    }

    setAttachments((prev) => {
      const seen = new Set(prev.map((file) => `${file.name}-${file.size}`));
      return [
        ...prev,
        ...nextFiles.filter((file) => !seen.has(`${file.name}-${file.size}`)),
      ];
    });
  };

  const resetCompose = () => {
    setForm(EMPTY_FORM);
    setSelectedGroups(undefined);
    setReviewGroupNow(false);
    setRecipients(EMPTY_RECIPIENTS);
    setRecipientInputs(EMPTY_INPUTS);
    setRecipientErrors({});
    setShowCcBcc(false);
    setAttachments([]);
    setDraftAttachments([]);
    setPriority('normal');
    setPreviewMode(false);
    setDirectoryField(null);
    setDirectorySearch('');
    setTemplateCustomized(false);
    window.localStorage.removeItem(draftKey);
    setLastSaved(null);
  };

  const ensureReadyToSend = (mode: 'send' | 'schedule') => {
    if (canSendExternal && variableJsonError) {
      toast.error(variableJsonError);
      return false;
    }

    if (audience) {
      if (!audience.fingerprint || !audience.eligible || groupConflict) {
        toast.error(groupConflict || 'Review the account groups before sending.');
        return false;
      }
      if (!form.subject.trim() || !((form.body_html || form.body_text).trim())) {
        toast.error('Enter a subject and a message for the group.');
        return false;
      }
    } else if (canSendExternal && recipients.to.length === 0) {
      setRecipientErrors((prev) => ({ ...prev, to: 'Select or enter a recipient email.' }));
      toast.error('Add at least one recipient.');
      return false;
    }

    if (!audience && canSendExternal && (recipients.cc.length + recipients.bcc.length > 49 || recipients.to.length > 25)) {
      toast.error('Use up to 25 To addresses and 49 Cc and Bcc addresses combined.');
      setShowCcBcc(true);
      return false;
    }

    if (!audience && !form.body_text.trim() && !form.template_id) {
      toast.error('Add a message body or choose a template.');
      return false;
    }

    if (!canSendExternal && !isInternalReply && !form.related_shoot_context_type) {
      toast.error('Choose whether this is about a new shoot or a previous shoot.');
      return false;
    }

    if (!canSendExternal && !isInternalReply && !form.related_shoot_id) {
      toast.error('Select the shoot this message is about.');
      return false;
    }

    if (mode === 'schedule' && !form.scheduled_at) {
      toast.error('Choose a date and time for the scheduled send.');
      return false;
    }

    return true;
  };

  const buildPayload = (): ComposeEmailPayload => ({
    channel_id: canSendExternal && form.channel_id ? Number(form.channel_id) : undefined,
    to: canSendExternal ? (recipients.to.length <= 1 ? recipients.to[0] : recipients.to) : undefined,
    cc: canSendExternal && recipients.cc.length > 0 ? recipients.cc : undefined,
    bcc: canSendExternal && recipients.bcc.length > 0 ? recipients.bcc : undefined,
    reply_to: canSendExternal && form.reply_to ? form.reply_to : undefined,
    subject: form.subject || undefined,
    body_text: form.body_text || undefined,
    body_html: form.body_html || bodyTextToHtml(form.body_text) || undefined,
    template_id: form.template_id ? Number(form.template_id) : undefined,
    related_shoot_id: form.related_shoot_id ? Number(form.related_shoot_id) : undefined,
    related_shoot_context_type: form.related_shoot_context_type || undefined,
    related_account_id: canSendExternal && form.related_account_id ? Number(form.related_account_id) : undefined,
    related_invoice_id: canSendExternal && form.related_invoice_id ? Number(form.related_invoice_id) : undefined,
    in_reply_to_message_id: isInternalReply ? originalMessage?.id : undefined,
    variables: canSendExternal ? previewVariables : undefined,
    attachments: attachments.length > 0 ? attachments : undefined,
  });

  const handleSendNow = () => {
    if (!ensureReadyToSend('send')) {
      return;
    }

    if (audience) {
      setReviewGroupNow(true);
      return;
    }
    if (draftAttachments.length > 0 && attachments.length === 0) {
      toast.warning('Draft attachments need to be reattached before they will be included.');
    }

    sendMutation.mutate(buildPayload());
  };

  const handleSchedule = () => {
    if (groupMutation.isPending || !ensureReadyToSend(reviewGroupNow ? 'send' : 'schedule')) {
      return;
    }
    const scheduledAt = reviewGroupNow ? null : emailScheduleUtc(form.scheduled_at);
    if (!reviewGroupNow && (!scheduledAt || Date.parse(scheduledAt) <= Date.now())) {
      toast.error('Choose a future Eastern time outside any skipped or repeated daylight saving hour.');
      return;
    }
    if (audience) {
      groupMutation.mutate({
        roles: audience.roles,
        fingerprint: audience.fingerprint,
        request_id: audience.requestId,
        subject: form.subject,
        body_html: form.body_html || bodyTextToHtml(form.body_text),
        body_text: form.body_text || undefined,
        template_id: form.template_id ? Number(form.template_id) : undefined,
        scheduled_at: scheduledAt ?? undefined,
      });
    } else if (scheduledAt) {
      scheduleMutation.mutate({ ...buildPayload(), scheduled_at: scheduledAt });
    }
  };

  const applyTemplate = (templateId: string) => {
    const template = templates.find((entry) => entry.id === Number(templateId));
    if (!template) {
      return;
    }

    setForm((prev) => ({
      ...prev,
      template_id: templateId,
      subject: template.subject ?? prev.subject,
      body_text: template.body_text ?? prev.body_text,
      body_html: template.body_html ?? bodyTextToHtml(template.body_text ?? prev.body_text),
    }));
    setTemplateCustomized(false);
  };

  const workspaceTemplateApplied = useRef<number | null>(null);
  useEffect(() => {
    const id = composeState.prefillTemplateId;
    const selected = templates.find(item => item.id === id);
    if (!draftHydrated || !selected || workspaceTemplateApplied.current === id || draftWasRestored) return;
    workspaceTemplateApplied.current = id;
    setForm(current => ({ ...current, template_id: String(id), subject: selected.subject ?? '', body_html: selected.body_html ?? '', body_text: selected.body_text ?? '' }));
    setTemplateCustomized(false); setPreviewMode(true);
  }, [composeState.prefillTemplateId, draftHydrated, draftWasRestored, templates]);

  const openDirectory = (field: RecipientField) => {
    setDirectoryField(field);
    setDirectorySearch('');
  };

  const closeDirectory = () => {
    setDirectoryField(null);
    setDirectorySearch('');
  };

  const renderDirectoryContent = (field: RecipientField) => {
    const selectedEmails = new Set([...recipients.to, ...recipients.cc, ...recipients.bcc]);
    return (
      <ComposeDirectoryButton
        field={field}
        compact={compactDirectory}
        disabled={!canSendExternal}
        open={directoryField === field}
        search={directorySearch}
        onSearch={setDirectorySearch}
        onOpenChange={(open) => (open ? openDirectory(field) : closeDirectory())}
        groups={directoryGroups}
        selectedEmails={selectedEmails}
        onPick={(email) => {
          const normalized = normalizeEmail(email);
          if (recipients[field].includes(normalized)) {
            removeRecipient(field, normalized);
            return;
          }
          addRecipient(field, email);
        }}
      />
    );
  };

  const renderRecipientField = (
    field: RecipientField,
    label: string,
    description: string,
    singleRecipient = false,
  ) => {
    const selected = recipients[field];
    const canType = !singleRecipient || selected.length === 0;
    const copies = recipients.cc.length + recipients.bcc.length;

    const compact = description === '';

    return (
      <div className={compact ? 'min-w-0 flex-1' : 'space-y-2'}>
        {!compact && (
          <div className="flex items-center justify-between gap-3">
            <div>
              <Label className="text-sm font-medium">{label}</Label>
              <p className="text-xs text-muted-foreground">{description}</p>
            </div>
            {canSendExternal && renderDirectoryContent(field)}
          </div>
        )}

        <div className={compact ? 'flex min-w-0 items-center gap-2' : 'rounded-xl border border-border/70 bg-background p-3'}>
          <div className="min-w-0 flex-1">
          <div className="flex flex-wrap gap-2">
            {selected.map((email) => (
              <Badge key={email} variant="secondary" className="gap-1 rounded-full px-3 py-1 text-xs">
                {email}
                <button type="button" onClick={() => removeRecipient(field, email)} aria-label={`Remove ${email}`}>
                  <X className="h-3 w-3" />
                </button>
              </Badge>
            ))}
            {canType && (
              <Input
                value={recipientInputs[field]}
                onChange={(event) => setRecipientInput(field, event.target.value)}
                onBlur={() => commitRecipientInput(field)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ',' || event.key === ';') {
                    event.preventDefault();
                    commitRecipientInput(field);
                  }
                }}
                aria-label={label}
                placeholder={compact ? 'Add people' : 'Add addresses and press Enter'}
                className={compact
                  ? 'h-9 min-w-0 flex-1 border-none bg-transparent px-0 shadow-none focus-visible:ring-0'
                  : 'h-9 min-w-[220px] flex-1 border-none bg-transparent px-0 shadow-none focus-visible:ring-0'}
              />
            )}
          </div>
          {field === 'to' && selected.length > 1 && (
            selected.length > 25
              ? <p role="alert" className="mt-1 text-xs text-destructive">Use up to 25 To addresses.{canUseGroups && ' Choose account groups for larger lists.'}</p>
              : <p className="mt-1 text-xs text-muted-foreground">Each person gets their own copy.</p>
          )}
          {field === 'bcc' && (copies > 49
            ? <p role="alert" className="mt-1 text-xs text-destructive">Remove {copies - 49} {copies === 50 ? 'address' : 'addresses'} from Cc or Bcc to continue.</p>
            : <p className="mt-1 text-xs text-muted-foreground">{copies} of 49 Cc and Bcc addresses combined</p>)}
          {recipientErrors[field] && (
            <div className="mt-2 flex items-center gap-2 text-xs text-amber-600">
              <AlertCircle className="h-3.5 w-3.5" />
              <span>{recipientErrors[field]}</span>
            </div>
          )}
          </div>
          {compact && canSendExternal ? <div className="shrink-0">{renderDirectoryContent(field)}</div> : null}
        </div>
      </div>
    );
  };

return (
    <EmailComposeView
      {...{
        currentMode,
        lastSaved,
        draftAttachments,
        templatePreviewData,
        navigate,
        canSendExternal,
        setPreviewMode,
        previewMode,
        setShowScheduleDialog,
        resetCompose,
        handleSendNow,
        sendMutation,
        scheduleMutation: { isPending: scheduleMutation.isPending || groupMutation.isPending },
        audience,
        reviewGroupNow,
        closeGroupReview: () => setReviewGroupNow(false),
        accountGroups: canUseGroups && (
          <ComposeAccountGroups ownerId={String(user?.id)} audience={audience} conflict={groupConflict}
            individualCount={recipients.to.length + recipients.cc.length + recipients.bcc.length}
            onChange={setSelectedGroups} />
        ),
        isMissingRequiredShootContext,
        isInternalReply,
        setPriority,
        priority,
        showCcBcc,
        recipients,
        setShowCcBcc,
        renderRecipientField,
        form,
        setFormValue,
        setTemplateCustomized,
        templates,
        setForm,
        applyTemplate,
        isLoadingContactShoots,
        contactShootOptions,
        channels,
        selectedTemplate,
        previewSubject,
        previewBodyHtml,
        previewUsesRecipientSample,
        originalMessage,
        fileInputRef,
        attachFiles,
        attachments,
        setAttachments,
        setDraftAttachments,
        templateSuggestions,
        parsedVariables,
        variableJsonError,
        messageInfo,
        showScheduleDialog,
        handleSchedule,
      }}
    />
  );
}
