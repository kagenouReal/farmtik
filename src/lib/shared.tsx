import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Check, RefreshCw, Copy, KeyRound, Mail, ShieldCheck } from "lucide-react";
import { fantikApi } from "./api";
import type { SessionInfo, NonceResponse } from "./types";
//===============
interface HeroMetric {
label: string;
value: string;
hint?: string;
}
//===============
interface PageHeroProps {
kicker: string;
title: string;
subtitle: string;
avatar?: ReactNode;
metaLine?: ReactNode;
actions?: ReactNode;
details?: ReactNode;
metrics?: HeroMetric[];
alert?: string | null;
}
//===============
export function PageHero({ kicker, title, subtitle, avatar, metaLine, actions, details, metrics, alert, }: PageHeroProps) {
const colClass = metrics && metrics.length === 4
? 'sm:grid-cols-2 lg:grid-cols-4'
: metrics && metrics.length === 2
? 'sm:grid-cols-2'
: 'sm:grid-cols-3';
return (<section className="overflow-hidden rounded-lg border border-neutral-800 bg-neutral-950 text-white">
<div className="flex flex-col gap-4 px-5 py-5 sm:flex-row sm:items-start sm:justify-between sm:px-6">
<div className="flex min-w-0 flex-1 items-start gap-3.5 sm:gap-4">
{avatar && <div className="shrink-0">{avatar}</div>}
<div className="min-w-0 flex-1 space-y-1">
<p className="text-xs font-semibold tracking-wide text-neutral-400">
{kicker}
</p>
<h1 className="font-display text-2xl font-bold tracking-wide text-white text-balance break-words sm:text-3xl">
{title}
</h1>
{metaLine && <div className="text-xs text-neutral-300">{metaLine}</div>}
<p className="max-w-2xl text-xs leading-relaxed text-neutral-400 break-words">
{subtitle}
</p>
</div>
</div>
{actions && (<div className="flex flex-wrap items-center gap-2 shrink-0">
{actions}
</div>)}
</div>
{details && (<div className="border-t border-neutral-800 bg-neutral-900/60 px-5 py-3.5 sm:px-6">
{details}
</div>)}
{alert && (<div role="alert" className="border-t border-neutral-800 bg-neutral-900 px-5 py-3 text-xs font-semibold text-neutral-200 sm:px-6">
{alert}
</div>)}
{metrics && metrics.length > 0 && (<div className={`bubble-metric-grid grid grid-cols-1 divide-y divide-neutral-800 border-t border-neutral-800 sm:divide-y-0 sm:divide-x ${colClass}`}>
{metrics.map((metric) => (<div key={metric.label} className="bubble-metric min-w-0 px-5 py-4 sm:px-6">
<p className="text-xs font-medium text-neutral-400">{metric.label}</p>
<p className="mt-1 font-mono text-lg font-semibold text-white tabular-nums truncate">
{metric.value}
{metric.hint && (<span className="ml-1.5 font-sans text-xs font-normal text-neutral-400">
{metric.hint}
</span>)}
</p>
</div>))}
</div>)}
</section>);
}
//===============
interface PasswordRecoveryFlowProps {
username: string;
secUserId: string;
maskedEmail?: string;
hasEmail?: boolean;
onSessionUpdated: (session: SessionInfo) => void;
onBack?: () => void;
}
//===============
export function PasswordRecoveryFlow({ username: initialUsername, secUserId: initialSecUserId, maskedEmail, hasEmail = false, onSessionUpdated, onBack, }: PasswordRecoveryFlowProps) {
const [username, setUsername] = useState(initialUsername);
const [secUserId, setSecUserId] = useState(initialSecUserId);
const [method, setMethod] = useState<'email' | 'bio'>(hasEmail ? 'email' : 'bio');
const [emailInput, setEmailInput] = useState('');
const [emailSent, setEmailSent] = useState(false);
const [nonceData, setNonceData] = useState<NonceResponse | null>(null);
const [resetKeys, setResetKeys] = useState<{
userKey: string;
expirationKey: string;
} | null>(null);
const [newPassword, setNewPassword] = useState('');
const [confirmPassword, setConfirmPassword] = useState('');
const [loading, setLoading] = useState(false);
const [error, setError] = useState<string | null>(null);
const [notice, setNotice] = useState<string | null>(null);
const [copiedNonce, setCopiedNonce] = useState(false);
useEffect(() => {
setMethod(hasEmail ? 'email' : 'bio');
}, [hasEmail]);
async function handleSendEmailReset(e: FormEvent) {
e.preventDefault();
setError(null);
setNotice(null);
if (!secUserId.trim() && !username.trim()) {
setError('TikTok username is required.');
return;
}
const needsEmailConfirm = Boolean(maskedEmail && maskedEmail.includes('*'));
if (needsEmailConfirm && !emailInput.trim()) {
setError('Enter the full registered email address to receive the reset link.');
return;
}
setLoading(true);
try {
await fantikApi.requestForgotPassword({
username: username.trim() || undefined,
secUserId: secUserId.trim() || undefined,
userEmail: emailInput.trim() || undefined,
locale: 'en',
useCheckedEmail: !emailInput.trim(),
});
setEmailSent(true);
setNotice('If the email matches your registered address, a reset link has been sent. Check your inbox or spam folder.');
}
catch (err) {
setError(err instanceof Error ? err.message : 'Failed to send reset email');
}
finally {
setLoading(false);
}
}
async function handleRequestNonce() {
setError(null);
setNotice(null);
if (!username.trim()) {
setError('TikTok username is required.');
return;
}
setLoading(true);
try {
const res = await fantikApi.requestVerificationNonce(username.trim());
setNonceData(res);
setSecUserId(res.secUserId);
setNotice('Code ready. Paste it in your TikTok bio, then click Verify Bio.');
}
catch (err) {
setError(err instanceof Error ? err.message : 'Failed to get verification code');
}
finally {
setLoading(false);
}
}
async function handleVerifyBio() {
if (!nonceData?.nonceToken) {
setError('Verification code not ready.');
return;
}
setError(null);
setNotice(null);
setLoading(true);
try {
const res = await fantikApi.verifyBioNonce(nonceData.nonceToken);
setResetKeys({ userKey: res.userKey, expirationKey: res.expirationKey });
setNotice('Bio verified. Set your new password.');
}
catch (err) {
setError(err instanceof Error ? err.message : 'Bio verification failed');
}
finally {
setLoading(false);
}
}
async function handleConfirmPassword(e: FormEvent) {
e.preventDefault();
setError(null);
setNotice(null);
if (!resetKeys) {
setError('Verification is incomplete.');
return;
}
if (!newPassword || newPassword !== confirmPassword) {
setError('Passwords are empty or do not match.');
return;
}
setLoading(true);
try {
const res = await fantikApi.confirmForgotPassword({
userKey: resetKeys.userKey,
expirationKey: resetKeys.expirationKey,
rawNewPassword: newPassword,
});
setNewPassword('');
setConfirmPassword('');
setNotice('Password updated.');
onSessionUpdated(res.session);
}
catch (err) {
setError(err instanceof Error ? err.message : 'Failed to save password');
}
finally {
setLoading(false);
}
}
async function copyNonce() {
if (!nonceData?.nonce)
return;
await navigator.clipboard.writeText(nonceData.nonce);
setCopiedNonce(true);
setTimeout(() => setCopiedNonce(false), 1800);
}
return (<div className="space-y-4">
<div className="flex flex-wrap items-center justify-between gap-2">
<span className="inline-flex items-center gap-1.5 text-xs font-bold text-neutral-950">
{method === 'email' ? (<>
<Mail className="h-3.5 w-3.5 text-neutral-700" />
Reset via Email
</>) : (<>
<ShieldCheck className="h-3.5 w-3.5 text-neutral-700" />
TikTok Bio Verification
</>)}
</span>
{onBack && (<button type="button" onClick={onBack} className="text-xs font-bold text-neutral-700 hover:text-neutral-950 hover:underline whitespace-nowrap">
Back to Sign In
</button>)}
</div>
{error && (<div role="alert" className="rounded-md border border-neutral-950 bg-neutral-100 px-3.5 py-2.5 text-xs font-semibold text-neutral-950">
Error: {error}
</div>)}
{notice && (<div className="rounded-md border border-neutral-300 bg-neutral-50 px-3.5 py-2.5 text-xs font-semibold text-neutral-900">
{notice}
</div>)}
{!initialUsername && (<div>
<label htmlFor="rf-user" className="mb-1 block text-xs font-bold text-neutral-900">
TikTok Username
</label>
<input id="rf-user" type="text" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="tiktok_username" className="w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none" />
</div>)}
{method === 'email' && (<form onSubmit={handleSendEmailReset} className="space-y-3">
{maskedEmail && maskedEmail !== '-' && (<div className="rounded-md border border-neutral-200 bg-neutral-50 px-3.5 py-2.5 text-xs text-neutral-600">
Registered email:{' '}
<span className="font-mono font-semibold text-neutral-950">{maskedEmail}</span>
</div>)}
{maskedEmail && maskedEmail.includes('*') && (<div>
<label htmlFor="rf-email" className="mb-1 block text-xs font-bold text-neutral-900">
Confirm Full Email
</label>
<input id="rf-email" type="email" value={emailInput} onChange={(e) => setEmailInput(e.target.value)} placeholder="Enter full registered email" className="w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none" />
</div>)}
<button type="submit" disabled={loading} className="inline-flex items-center gap-2 whitespace-nowrap rounded-md bg-neutral-950 px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-neutral-800 disabled:opacity-50">
<Mail className="h-3.5 w-3.5" />
{loading
? 'Sending...'
: emailSent
? 'Resend Reset Email'
: 'Send Reset Email'}
</button>
</form>)}
{method === 'bio' && !resetKeys && (<div className="space-y-3">
{!nonceData ? (<button type="button" disabled={loading} onClick={handleRequestNonce} className="inline-flex items-center gap-2 whitespace-nowrap rounded-md bg-neutral-950 px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-neutral-800 disabled:opacity-50">
<ShieldCheck className="h-3.5 w-3.5" />
{loading ? 'Generating...' : 'Get Bio Code'}
</button>) : (<div className="space-y-3 rounded-md border border-neutral-200 bg-neutral-50 p-3.5">
<div className="flex items-center justify-between text-xs text-neutral-600">
<span>Paste this code in your TikTok bio</span>
<span className="font-mono tabular-nums">
{typeof nonceData.expiresAfter === 'number'
? nonceData.expiresAfter >= 60000
? `${Math.round(nonceData.expiresAfter / 60000)}m left`
: `${Math.round(nonceData.expiresAfter / 1000)}s left`
: `Exp: ${String(nonceData.expiresAfter ?? '-')}`}
</span>
</div>
<div className="flex items-center justify-between gap-2 rounded-md border border-neutral-300 bg-white px-3 py-2">
<code className="font-mono text-sm font-bold text-neutral-950">
{nonceData.nonce ?? '-'}
</code>
<button type="button" onClick={copyNonce} className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-neutral-300 px-2.5 py-1 text-xs font-bold text-neutral-900 hover:bg-neutral-100">
{copiedNonce ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
{copiedNonce ? 'Copied' : 'Copy'}
</button>
</div>
<div className="flex items-center gap-2">
<button type="button" disabled={loading} onClick={handleVerifyBio} className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-neutral-950 px-4 py-2 text-xs font-bold text-white hover:bg-neutral-800 disabled:opacity-50">
<RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
Verify Bio
</button>
<button type="button" disabled={loading} onClick={handleRequestNonce} className="text-xs font-bold text-neutral-600 hover:text-neutral-950">
New Code
</button>
</div>
</div>)}
</div>)}
{method === 'bio' && resetKeys && (<form onSubmit={handleConfirmPassword} className="space-y-3 border-t border-neutral-200 pt-4">
<div className="flex items-center gap-2 text-xs font-bold text-neutral-950">
<KeyRound className="h-3.5 w-3.5 text-neutral-700" />
Set New Password
</div>
<div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
<div>
<label htmlFor="rf-pw" className="mb-1 block text-xs font-bold text-neutral-900">
New Password
</label>
<input id="rf-pw" type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="New password" className="w-full rounded-md border border-neutral-300 px-3 py-2 text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none" />
</div>
<div>
<label htmlFor="rf-pw2" className="mb-1 block text-xs font-bold text-neutral-900">
Confirm Password
</label>
<input id="rf-pw2" type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} placeholder="Confirm password" className="w-full rounded-md border border-neutral-300 px-3 py-2 text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none" />
</div>
</div>
<button type="submit" disabled={loading} className="whitespace-nowrap rounded-md bg-neutral-950 px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-neutral-800 disabled:opacity-50">
{loading ? 'Saving...' : 'Save & Sign In'}
</button>
</form>)}
</div>);
}
