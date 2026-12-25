import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { crmApi } from '../../api';
import { useCrmMeta, useCrmMutation, useCrmQuery } from '../../hooks';
import type { EmailTemplate } from '../../types';
import { Field, Select, TextInput } from '../../ui/fields';
import { ErrorNote } from '../../ui/primitives';
import { TEMPLATE_KIND } from './templateKind';

type AudienceList = { id: number; name: string; group: string };
export type CampaignDraft = { name: string; list?: AudienceList; ownerId: number; templateId: number };
type Props = {
  kind: 'campaign' | 'template';
  onClose: () => void;
  list?: AudienceList;
  initialName?: string;
  initialTemplateId?: number;
};
type Created = { campaign: { id: number } } | { template: { id: number } };

export function CreateDialog({ kind, onClose, list, initialName = '', initialTemplateId }: Props) {
  const navigate = useNavigate();
  const { data: meta } = useCrmMeta();
  const [campaignName, setCampaignName] = useState(initialName);
  const [templateName, setTemplateName] = useState('');
  const [templateKind, setTemplateKind] = useState('one_off');
  const [templateId, setTemplateId] = useState(String(initialTemplateId ?? ''));
  const [newTemplate, setNewTemplate] = useState(false);
  const campaign = kind === 'campaign' && !newTemplate;
  const name = (campaign ? campaignName : templateName).trim();
  const templates = useCrmQuery<{ data: EmailTemplate[] }>(
    ['crm', 'templates', 'campaign-approved'], '/templates', { kind: 'campaign', approved_only: 1 }, campaign,
  );
  const options = (templates.data?.data ?? []).map((t) => ({ value: String(t.id), label: t.name }));
  const selected = options.some((t) => t.value === templateId);
  const allowed = campaign ? meta?.can.create_campaigns && selected && !templates.error : meta?.can.approve_templates;
  const create = useCrmMutation<void, Created>(() => campaign
    ? crmApi.post<Created>('/campaigns', { name, template_id: Number(templateId), ...(list && { audience: { list_id: list.id, list_group: list.group || null } }) })
    : crmApi.post<Created>('/templates', { name, kind: newTemplate ? 'campaign' : templateKind, subject: name, body_html: '<p>Hi {{first_name}},</p><p></p>' }));

  function openEditor(result: Created) {
    onClose();
    if ('campaign' in result) {
      navigate(`/crm/email/campaigns/${result.campaign.id}`);
      return;
    }
    const templateId = result.template.id;
    const campaignDraft: CampaignDraft | undefined = newTemplate && meta
      ? { ownerId: meta.me.id, templateId, name: campaignName, list } : undefined;
    navigate(`/crm/email/templates/${templateId}`, { state: { campaignDraft } });
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !create.isPending && onClose()}>
      <DialogContent className="crm-root max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{campaign ? 'New campaign' : newTemplate ? 'New campaign template' : 'New template'}</DialogTitle>
          <DialogDescription>
            {newTemplate ? 'Write your email in the editor and submit it for review. Once approved, you can continue your campaign here.'
              : !campaign ? 'Write it, then submit it for review. Only approved versions can be sent.'
              : list ? `Start with an approved template for ${list.name} · ${list.group || 'all active contacts'}. Review recipients before sending.`
              : 'Start from an approved campaign template, then choose who receives it.'}
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-3">
          <Field label={newTemplate ? 'Template name' : 'Name'} required>{(id) => (
            <TextInput key={String(campaign)} id={id} value={campaign ? campaignName : templateName} maxLength={160}
              onChange={(e) => (campaign ? setCampaignName : setTemplateName)(e.target.value)} autoFocus />
          )}</Field>
          {campaign && <>
            {templates.error ? <ErrorNote error={templates.error} /> : options.length > 0 ? (
              <Field label="Template" required>{(id) => <Select id={id} value={selected ? templateId : ''} onChange={(e) => setTemplateId(e.target.value)} placeholder="Choose…" options={options} />}</Field>
            ) : <p className="text-sm text-muted-foreground">{templates.isLoading ? 'Loading templates…' : 'No approved campaign templates yet.'}</p>}
            {meta?.can.approve_templates ? (
              <Button variant="outline" className="self-start" size="sm" disabled={create.isPending}
                onClick={() => { setTemplateName(templateName || campaignName); setNewTemplate(true); }}>
                <Plus className="mr-1.5 h-4 w-4" />New campaign template
              </Button>
            ) : templates.data?.data.length === 0 && (
              <p className="text-sm">Ask an admin to approve a campaign template. <Link className="underline" to="/crm/email?tab=templates" onClick={onClose}>View templates</Link></p>
            )}
          </>}
          {kind === 'template' && <Field label="Used for">{(id) => <Select id={id} value={templateKind} onChange={(e) => setTemplateKind(e.target.value)} options={Object.entries(TEMPLATE_KIND).map(([value, label]) => ({ value, label }))} />}</Field>}
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" disabled={create.isPending} onClick={newTemplate ? () => setNewTemplate(false) : onClose}>{newTemplate ? 'Back' : 'Cancel'}</Button>
          <Button disabled={!name || !allowed || create.isPending} onClick={() => create.mutate(undefined, { onSuccess: openEditor })}>
            {newTemplate ? 'Create draft' : 'Create'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
