import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowUpRight, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { getEmailAccountGroups, type StaffEmailRole } from '@/services/messaging';
import { staffEmailLabels, type StaffAudience } from './emailComposeModel';

type Props = {
  ownerId: string;
  audience?: StaffAudience;
  onChange: (selection?: StaffAudience) => void;
  individualCount: number;
  conflict?: string;
};

export function ComposeAccountGroups({ ownerId, audience, onChange, individualCount, conflict }: Props) {
  const [open, setOpen] = useState(false);
  const [roles, setRoles] = useState<StaffEmailRole[]>([]);
  const { data, isFetching, isError, refetch } = useQuery({
    queryKey: ['email-account-groups', ownerId],
    queryFn: getEmailAccountGroups,
    enabled: open,
    staleTime: 0,
    retry: false,
  });
  const selected = data?.groups.filter(group => roles.includes(group.role)) ?? [];
  const eligible = selected.reduce((sum, group) => sum + group.eligible, 0);
  const excluded = selected.reduce((sum, group) => sum + group.excluded, 0);
  const ready = data?.fingerprint && !isFetching && !isError && !conflict && eligible > 0;
  function apply() {
    if (!ready || !data) return;
    const nextRoles = selected.map(group => group.role);
    const unchanged = audience?.fingerprint === data.fingerprint && audience.roles.join() === nextRoles.join();
    onChange({
      roles: nextRoles, eligible, excluded, fingerprint: data.fingerprint,
      requestId: unchanged ? audience.requestId : crypto.randomUUID(),
    });
    setOpen(false);
  }

  return (
    <div className="px-4">
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <Button className="h-10 px-0" type="button" variant="link" onClick={() => {
          setRoles(audience?.roles ?? []);
          setOpen(true);
        }}>
          <Users />{audience ? 'Edit account groups' : 'Account groups'}
        </Button>
        {audience && (
          <button className="h-10 text-sm text-muted-foreground" type="button" onClick={() => onChange()}>
            Use addresses
          </button>
        )}
      </div>
      {audience && (
        <div className="space-y-1 pb-3 text-sm">
          <p className="font-medium">{audience.roles.map(role => staffEmailLabels[role]).join(' · ')}</p>
          {audience.fingerprint
            ? <p className="text-xs text-muted-foreground">{audience.eligible} eligible · {audience.excluded} skipped · Individual emails</p>
            : <p className="text-destructive" role="alert">Reopen account groups to review the latest recipients.</p>}
        </div>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] w-[calc(100%-1.5rem)] overflow-y-auto rounded-xl p-5">
          <DialogHeader className="text-left">
            <DialogTitle>Account groups</DialogTitle>
            <DialogDescription>Choose one or both staff groups. Each eligible person gets a private email from the default sender.</DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            {isFetching ? <p role="status">Checking active accounts…</p> : isError || !data?.fingerprint ? (
              <div role="alert" className="text-sm">Couldn’t load account groups. <Button type="button" variant="link" onClick={() => void refetch()}>Retry</Button></div>
            ) : data.groups.map(({ role, eligible, excluded }) => (
              <label key={role} className="flex cursor-pointer items-center gap-3 rounded-xl border p-3 has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:bg-primary/5">
                <Checkbox aria-label={staffEmailLabels[role]} checked={roles.includes(role)} disabled={!eligible}
                  onCheckedChange={checked => setRoles(current => checked ? [...current, role] : current.filter(item => item !== role))} />
                <span className="flex flex-col gap-0.5 text-sm font-medium">
                  {staffEmailLabels[role]}
                  <span className="text-xs font-normal text-muted-foreground">{eligible} eligible · {excluded} skipped</span>
                </span>
              </label>
            ))}
            {conflict ? <p role="alert" className="text-sm text-destructive">{conflict}</p>
              : individualCount > 0 && <p className="text-sm text-muted-foreground">This will replace all individual To, Cc and Bcc addresses for this email.</p>}
          </div>
          <Link target="_blank" rel="noopener noreferrer" to="/crm/email?tab=campaigns&audience=client"
            className="flex items-center justify-between gap-3 rounded-xl border p-3 text-sm hover:bg-muted">
            <span><span className="block font-medium text-primary">Clients · Open CRM campaign</span>
              <span className="text-xs text-muted-foreground">Use an approved campaign for clients who opted in. Opens a new tab.</span>
            </span>
            <ArrowUpRight className="h-4 w-4 shrink-0" />
          </Link>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="button" disabled={!ready} onClick={apply}>
              {eligible && !isFetching && !isError ? `Use groups (${eligible})` : 'Use groups'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
