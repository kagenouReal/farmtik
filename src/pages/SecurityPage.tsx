import { useState, type FormEvent } from "react";
import { ArrowUpRight, RefreshCw, Mail } from "lucide-react";
import { PageHero, PasswordRecoveryFlow } from "../lib/shared";
import { fantikApi } from "../lib/api";
import { extractBoundEmail, formatFantikEnumStatus } from "../lib/utils";
import type { SessionInfo, AccountInfo, EmailStatusResult } from "../lib/types";
//===============
interface SecurityEmailViewProps {
session: SessionInfo;
account: AccountInfo | null;
emailStatus: EmailStatusResult | null;
statusLoading: boolean;
onRefreshEmailStatus: () => void;
onSessionUpdated: (session: SessionInfo) => void;
onOpenProfile: () => void;
}
//===============
export function SecurityEmailView({ session, account, emailStatus, statusLoading, onRefreshEmailStatus, onSessionUpdated, onOpenProfile, }: SecurityEmailViewProps) {
const [newEmail, setNewEmail] = useState('');
const [bindLoading, setBindLoading] = useState(false);
const [bindError, setBindError] = useState<string | null>(null);
const [bindNotice, setBindNotice] = useState<string | null>(null);
async function handleBindEmail(e: FormEvent) {
e.preventDefault();
setBindError(null);
setBindNotice(null);
if (!newEmail.trim()) {
setBindError('Enter a new email.');
return;
}
setBindLoading(true);
try {
const res = await fantikApi.bindEmail(newEmail.trim(), 'en');
setBindNotice(`Verification sent to ${res.email}. Check your inbox to confirm.`);
setNewEmail('');
onRefreshEmailStatus();
}
catch (err) {
setBindError(err instanceof Error ? err.message : 'Failed to bind email');
}
finally {
setBindLoading(false);
}
}
const boundEmail = emailStatus?.bound ? extractBoundEmail(emailStatus.data) : null;
return (<div className="space-y-6">
<PageHero kicker="Account Protection" title="Email & Security" subtitle="Manage your bound recovery email address and verify ownership to reset your FanTik password." actions={<>
<button type="button" onClick={onOpenProfile} className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-neutral-700 bg-neutral-900 px-3.5 py-2 text-xs font-bold text-white transition-colors hover:bg-neutral-800">
<span>Back to Profile</span>
<ArrowUpRight className="h-3.5 w-3.5" />
</button>
<button type="button" onClick={onRefreshEmailStatus} disabled={statusLoading} className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-white px-3.5 py-2 text-xs font-bold text-neutral-950 transition-colors hover:bg-neutral-200 disabled:opacity-50">
<RefreshCw className={`h-3.5 w-3.5 ${statusLoading ? 'animate-spin' : ''}`} />
Refresh
</button>
</>} metrics={[
{
label: 'Account Handle',
value: session.username ? `@${session.username}` : 'Unbound',
},
{
label: 'Email Status',
value: statusLoading ? '...' : emailStatus?.bound ? 'Bound' : 'Not Bound',
},
{
label: 'Recovery Method',
value: statusLoading ? '...' : emailStatus?.bound ? 'Email' : 'TikTok Bio',
},
{
label: 'Account Status',
value: formatFantikEnumStatus(account?.status, 'Active'),
},
]} />
<div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:items-stretch">
<section className="rounded-lg border border-neutral-200 bg-white p-6 space-y-5">
<div className="flex flex-wrap items-center justify-between gap-3">
<h2 className="font-display text-lg font-bold uppercase tracking-wide text-neutral-950">
Email Status &amp; Bind
</h2>
<button type="button" onClick={onRefreshEmailStatus} disabled={statusLoading} className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-neutral-300 px-3 py-1.5 text-xs font-bold text-neutral-900 hover:bg-neutral-100 disabled:opacity-50">
<RefreshCw className={`h-3.5 w-3.5 ${statusLoading ? 'animate-spin' : ''}`} />
Refresh
</button>
</div>
<div className="rounded-md border border-neutral-200 bg-neutral-50 p-4">
<p className="text-xs font-bold text-neutral-500">Account Email</p>
<p className="mt-1 text-sm font-bold text-neutral-950">
{statusLoading
? '...'
: emailStatus?.bound
? 'Bound'
: 'Not Bound'}
</p>
{!statusLoading && boundEmail && (<p className="mt-1 font-mono text-xs text-neutral-700 break-all">{boundEmail}</p>)}
</div>
<form onSubmit={handleBindEmail} className="space-y-3 border-t border-neutral-200 pt-4">
<div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-neutral-950">
<Mail className="h-3.5 w-3.5 text-neutral-700" />
Bind New Email
</div>
{bindError && (<div role="alert" className="rounded-md border border-neutral-950 bg-neutral-100 px-3.5 py-2.5 text-xs font-semibold text-neutral-950">
Error: {bindError}
</div>)}
{bindNotice && (<div className="rounded-md border border-neutral-300 bg-neutral-50 px-3.5 py-2.5 text-xs font-semibold text-neutral-900">
{bindNotice}
</div>)}
<div>
<label htmlFor="sec-bind-email" className="mb-1 block text-xs font-bold text-neutral-900">
New Email
</label>
<input id="sec-bind-email" type="email" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} placeholder="email@domain.com" className="w-full rounded-md border border-neutral-300 px-3 py-2 text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none" />
</div>
<button type="submit" disabled={bindLoading} className="whitespace-nowrap rounded-md bg-neutral-950 px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-neutral-800 disabled:opacity-50">
{bindLoading ? 'Sending...' : 'Bind Email'}
</button>
</form>
</section>
<section className="rounded-lg border border-neutral-200 bg-white p-6 space-y-4">
<div>
<h2 className="font-display text-lg font-bold uppercase tracking-wide text-neutral-950">
Reset Password
</h2>
<p className="text-xs text-neutral-600">
{statusLoading
? 'Checking reset options...'
: emailStatus?.bound
? 'Reset password using your bound email.'
: 'No bound email — verify your TikTok bio to reset.'}
</p>
</div>
{statusLoading ? (<p className="text-xs text-neutral-500">Loading email status...</p>) : (<PasswordRecoveryFlow username={session.username ?? ''} secUserId={session.secUserId ?? ''} maskedEmail={boundEmail ?? undefined} hasEmail={Boolean(emailStatus?.bound)} onSessionUpdated={onSessionUpdated} />)}
</section>
</div>
</div>);
}
