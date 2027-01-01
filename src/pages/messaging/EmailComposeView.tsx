import { EmailComposeMobile } from './EmailComposeMobile';
import { EmailComposeDesk } from './EmailComposeDesk';
import type { Dispatch, ReactNode, RefObject, SetStateAction } from 'react';
import { CalendarClock } from 'lucide-react';
import { useMediaQuery } from '@/hooks/use-media-query';
import { ServiceDatePicker, ServiceTimePicker, buildServiceTimeOptions } from '@/components/shoots/ServiceSchedulePicker';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { easternToday, staffEmailLabels, type StaffAudience } from './emailComposeModel';
import type {
  Message, MessageChannelConfig, MessageTemplate, MessagingJsonObject, TemplatePreviewResult,
} from '@/types/messaging';
import type {
  ComposeFormState, ComposeRecipients, ContactShootOption, DraftAttachmentPlaceholder, Priority, RecipientField,
} from './emailComposeModel';

type TemplateSuggestion = { name: string; label: string; source: string };
type MessageInfo = { recipients: number; words: number; characters: number; attachments: number };

export interface EmailComposeViewProps {
  accountGroups?: ReactNode;
  audience?: StaffAudience;
  reviewGroupNow?: boolean;
  closeGroupReview?: () => void;
  currentMode: { title: string; subtitle: string; sendLabel: string };
  lastSaved: Date | null;
  draftAttachments: DraftAttachmentPlaceholder[];
  templatePreviewData?: TemplatePreviewResult;
  navigate: (to: string) => void;
  canSendExternal: boolean;
  setPreviewMode: Dispatch<SetStateAction<boolean>>;
  previewMode: boolean;
  setShowScheduleDialog: Dispatch<SetStateAction<boolean>>;
  resetCompose: () => void;
  handleSendNow: () => void;
  sendMutation: { isPending: boolean };
  scheduleMutation: { isPending: boolean };
  isMissingRequiredShootContext: boolean;
  isInternalReply: boolean;
  setPriority: Dispatch<SetStateAction<Priority>>;
  priority: Priority;
  showCcBcc: boolean;
  recipients: ComposeRecipients;
  setShowCcBcc: Dispatch<SetStateAction<boolean>>;
  renderRecipientField: (field: RecipientField, label: string, description: string, singleRecipient?: boolean) => ReactNode;
  form: ComposeFormState;
  setFormValue: <K extends keyof ComposeFormState>(key: K, value: ComposeFormState[K]) => void;
  setTemplateCustomized: Dispatch<SetStateAction<boolean>>;
  templates: MessageTemplate[];
  setForm: Dispatch<SetStateAction<ComposeFormState>>;
  applyTemplate: (templateId: string) => void;
  isLoadingContactShoots: boolean;
  contactShootOptions: ContactShootOption[];
  channels: MessageChannelConfig[];
  selectedTemplate?: MessageTemplate;
  previewSubject: string;
  previewBodyHtml: string;
  previewUsesRecipientSample?: boolean;
  originalMessage?: Message;
  fileInputRef: RefObject<HTMLInputElement | null>;
  attachFiles: (files: FileList | null) => void;
  attachments: File[];
  setAttachments: Dispatch<SetStateAction<File[]>>;
  setDraftAttachments: Dispatch<SetStateAction<DraftAttachmentPlaceholder[]>>;
  templateSuggestions: TemplateSuggestion[];
  parsedVariables?: MessagingJsonObject;
  variableJsonError?: string;
  messageInfo: MessageInfo;
  showScheduleDialog: boolean;
  handleSchedule: () => void;
}

export function EmailComposeView(props: EmailComposeViewProps) {
  const { form, previewSubject, messageInfo, setShowScheduleDialog, setFormValue, handleSchedule, scheduleMutation, audience, reviewGroupNow } = props;
  const isCompact = useMediaQuery('(max-width: 1024px)');
  const close = () => {
    if (scheduleMutation.isPending) return;
    props.closeGroupReview?.();
    setShowScheduleDialog(false);
  };
  const scheduleDialog = (
    <Dialog open={props.showScheduleDialog || Boolean(reviewGroupNow)} onOpenChange={open => { if (!open) close(); }}>
      <DialogContent className="max-h-[85dvh] w-[calc(100%-1.5rem)] overflow-y-auto rounded-xl sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{reviewGroupNow ? 'Review group email' : 'Schedule this message'}</DialogTitle>
          <DialogDescription>{reviewGroupNow
            ? 'Each person will receive an individual email on the next queue run.'
            : 'Choose a date and time in Eastern time (New York).'}</DialogDescription>
        </DialogHeader>
        <div className="min-w-0 space-y-5">
          {!reviewGroupNow && <ScheduleAtField value={form.scheduled_at} onChange={(value) => setFormValue('scheduled_at', value)} />}
          <div className="rounded-2xl border border-border/60 bg-muted/20 p-4 text-sm text-muted-foreground">
            <p className="break-words font-medium text-foreground">{previewSubject || 'No subject yet'}</p>
            {audience ? <div className="mt-3 space-y-1">
              <p>{audience.roles.map(role => staffEmailLabels[role]).join(' · ')}</p>
              <p>{audience.eligible} eligible · {audience.excluded} skipped</p>
              <p>Separate emails from the default sender. Clients are excluded.</p>
            </div> : <p className="mt-2">
              {messageInfo.recipients} recipient{messageInfo.recipients === 1 ? '' : 's'} • {messageInfo.attachments} attachment{messageInfo.attachments === 1 ? '' : 's'}
            </p>}
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="ghost" disabled={scheduleMutation.isPending} onClick={close}>Cancel</Button>
            <Button type="button" onClick={handleSchedule} disabled={scheduleMutation.isPending || Boolean(audience && !audience.fingerprint)}>
              <CalendarClock className="mr-2 h-4 w-4" />
              {scheduleMutation.isPending ? 'Scheduling...' : audience
                ? `${reviewGroupNow ? 'Send now to' : 'Schedule for'} ${audience.eligible}` : 'Schedule send'}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );

  if (isCompact) {
    return <EmailComposeMobile {...props} scheduleDialog={scheduleDialog} />;
  }

  return <EmailComposeDesk {...props} scheduleDialog={scheduleDialog} />;
}

function ScheduleAtField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const [date = '', rawTime = ''] = value.split('T');
  const time = rawTime.slice(0, 5);
  const minDate = easternToday();
  const options = buildServiceTimeOptions(time);

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="space-y-2">
        <p className="text-sm font-medium">Date</p>
        <ServiceDatePicker
          ariaLabel="Date in New York"
          value={date}
          minDate={minDate}
          triggerClassName="h-11 text-sm"
          onChange={(nextDate) => onChange(nextDate ? `${nextDate}T${time || '09:00'}` : '')}
        />
      </div>
      <div className="space-y-2">
        <p className="text-sm font-medium">Time (ET)</p>
        <ServiceTimePicker
          ariaLabel="Time in New York"
          value={time}
          options={options}
          triggerClassName="h-11 text-sm"
          onChange={(nextTime) => onChange(date ? `${date}T${nextTime}` : `${minDate}T${nextTime}`)}
        />
      </div>
    </div>
  );
}
