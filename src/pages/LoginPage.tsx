import { useState, type FormEvent } from "react";
import { ArrowLeft, Eye, EyeOff, LogIn, Shield, UserPlus } from "lucide-react";
import { PasswordRecoveryFlow } from "../lib/shared";
import { fantikApi } from "../lib/api";
import { formatFantikEnumStatus } from "../lib/utils";
import type { SessionInfo, UserExistsResult } from "../lib/types";
//===============
interface EntryConsoleProps {
session: SessionInfo;
revokedNotice?: string | null;
onDismissRevokedNotice?: () => void;
onAuthenticated: (session: SessionInfo) => void;
}
//===============
type FlowStep = 'username' | 'login' | 'register' | 'reset';
//===============
export function EntryConsole({ revokedNotice, onDismissRevokedNotice, onAuthenticated, }: EntryConsoleProps) {
const [step, setStep] = useState<FlowStep>('username');
const [username, setUsername] = useState('');
const [secUserId, setSecUserId] = useState('');
const [existsData, setExistsData] = useState<UserExistsResult | null>(null);
const [password, setPassword] = useState('');
const [showPassword, setShowPassword] = useState(false);
const [email, setEmail] = useState('');
const [loading, setLoading] = useState(false);
const [error, setError] = useState<string | null>(null);
const [notice, setNotice] = useState<string | null>(null);
async function handleCheckUsername(e: FormEvent) {
e.preventDefault();
setError(null);
setNotice(null);
onDismissRevokedNotice?.();
const cleaned = username.trim().replace(/^@+/, '');
if (!cleaned) {
setError('Enter a TikTok username first.');
return;
}
setLoading(true);
try {
const res = await fantikApi.checkUserExists(cleaned);
setExistsData(res);
setUsername(cleaned);
setSecUserId(res.secUserId);
setPassword('');
setStep(res.exists ? 'login' : 'register');
}
catch (err) {
setError(err instanceof Error ? err.message : 'Failed to check account');
}
finally {
setLoading(false);
}
}
async function handleLoginSubmit(e: FormEvent) {
e.preventDefault();
setError(null);
setNotice(null);
if (!password) {
setError('Password is required.');
return;
}
setLoading(true);
try {
const res = await fantikApi.login({
username,
password,
secUserId: secUserId.trim() || undefined,
});
setPassword('');
onAuthenticated(res.session);
}
catch (err) {
setError(err instanceof Error ? err.message : 'Wrong password or sign-in failed');
}
finally {
setLoading(false);
}
}
async function handleRegisterSubmit(e: FormEvent) {
e.preventDefault();
setError(null);
setNotice(null);
if (!password) {
setError('New password is required.');
return;
}
setLoading(true);
try {
const res = await fantikApi.register({
username,
password,
secUserId: secUserId.trim() || undefined,
email: email.trim() || undefined,
});
setPassword('');
if (res.session.authenticated || res.hasJwt) {
onAuthenticated(res.session);
}
else {
setExistsData({
exists: true,
email: email.trim() || '-',
rawEmailAvailable: Boolean(email.trim()),
status: 'US.ACTIVE',
username,
secUserId: res.session.secUserId || secUserId,
});
setStep('login');
setNotice('Account created. Sign in with your new password.');
}
}
catch (err) {
setError(err instanceof Error ? err.message : 'Sign-up failed');
}
finally {
setLoading(false);
}
}
function backToUsername() {
setStep('username');
setSecUserId('');
setPassword('');
setError(null);
setNotice(null);
}
return (<div className="min-h-screen text-neutral-950 flex flex-col">
<header className="painted-bar border-b border-neutral-800 bg-neutral-950 text-white">
<div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-8 px-6">
<span className="font-display text-xl font-bold uppercase tracking-wider text-white whitespace-nowrap shrink-0">
FARMTIK
</span>
</div>
</header>

<main className="mx-auto flex w-full max-w-lg flex-1 items-center justify-center px-5 py-12">
<div className="w-full overflow-hidden rounded-lg border border-neutral-300 bg-white">
<div className="painted-bar border-b border-neutral-800 bg-neutral-950 px-6 py-5 text-white">
<div className="flex items-center gap-2 text-xs font-semibold tracking-wide text-neutral-400">
<Shield className="h-3.5 w-3.5 text-white" />
<span>FarmTik Account Access</span>
</div>
<h1 className="font-display mt-1 text-2xl font-bold tracking-wide text-white text-balance">
{step === 'username' && 'Sign In or Sign Up'}
{step === 'login' && `Sign In · @${username}`}
{step === 'register' && `Sign Up · @${username}`}
{step === 'reset' && `Reset Password · @${username}`}
</h1>
<p className="mt-1 text-xs text-neutral-400">
Connect your TikTok handle to manage coins, profile analytics, orders, and media downloads.
</p>
</div>
<div className="p-6 space-y-5">
{revokedNotice && (<div role="alert" className="rounded-md border border-neutral-900 bg-neutral-100 px-3.5 py-2.5 text-xs font-semibold text-neutral-950">
{revokedNotice}
</div>)}
{error && (<div role="alert" className="rounded-md border border-neutral-950 bg-neutral-100 px-3.5 py-2.5 text-xs font-semibold text-neutral-950">
Error: {error}
</div>)}
{notice && (<div className="rounded-md border border-neutral-300 bg-neutral-50 px-3.5 py-2.5 text-xs font-semibold text-neutral-900">
{notice}
</div>)}
{step === 'username' && (<div className="space-y-4">
<form onSubmit={handleCheckUsername} className="space-y-4">
<div>
<label htmlFor="entry-username" className="mb-1.5 block text-xs font-bold text-neutral-900">
TikTok Username
</label>
<input id="entry-username" type="text" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="e.g. username" autoFocus className="w-full rounded-md border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none" />
</div>
<button type="submit" disabled={loading} className="inline-flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-md bg-neutral-950 px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-neutral-800 disabled:opacity-50">
<LogIn className="h-4 w-4" />
{loading ? 'Checking...' : 'Continue'}
</button>
</form>
</div>)}
{step === 'login' && (<form onSubmit={handleLoginSubmit} className="space-y-4">
<div className="flex items-center justify-between gap-3 rounded-md border border-neutral-200 bg-neutral-50 px-3.5 py-2.5 text-xs">
<div className="space-y-0.5">
<p className="font-bold text-neutral-950">
Status: {formatFantikEnumStatus(existsData?.status, 'Active')}
</p>
<p className="text-neutral-600">
Email: <span className="font-mono">{existsData?.email || '-'}</span>
</p>
</div>
<button type="button" onClick={backToUsername} className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-neutral-300 bg-white px-2.5 py-1 text-xs font-bold text-neutral-900 hover:bg-neutral-100">
<ArrowLeft className="h-3 w-3" />
Change
</button>
</div>
<div>
<label htmlFor="login-password" className="mb-1.5 block text-xs font-bold text-neutral-900">
Password
</label>
<div className="relative">
<input id="login-password" type={showPassword ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Enter password" autoFocus className="w-full rounded-md border border-neutral-300 bg-white px-3.5 py-2.5 pr-10 text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none" />
<button type="button" onClick={() => setShowPassword((prev) => !prev)} aria-label={showPassword ? 'Hide password' : 'Show password'} className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-neutral-500 hover:text-neutral-950">
{showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
</button>
</div>
</div>
<div className="flex items-center justify-between gap-3 pt-1">
<button type="submit" disabled={loading} className="inline-flex items-center gap-2 whitespace-nowrap rounded-md bg-neutral-950 px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-neutral-800 disabled:opacity-50">
<LogIn className="h-4 w-4" />
{loading ? 'Signing in...' : 'Sign In'}
</button>
<button type="button" onClick={() => {
setError(null);
setNotice(null);
setStep('reset');
}} className="text-xs font-bold text-neutral-700 hover:text-neutral-950 hover:underline whitespace-nowrap">
Reset password
</button>
</div>
</form>)}
{step === 'register' && (<form onSubmit={handleRegisterSubmit} className="space-y-4">
<div className="flex items-center justify-between gap-3 rounded-md border border-neutral-200 bg-neutral-50 px-3.5 py-2.5 text-xs">
<p className="font-bold text-neutral-950">
@{username} is not registered yet.
</p>
<button type="button" onClick={backToUsername} className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-neutral-300 bg-white px-2.5 py-1 text-xs font-bold text-neutral-900 hover:bg-neutral-100">
<ArrowLeft className="h-3 w-3" />
Change
</button>
</div>
<div>
<label htmlFor="reg-password" className="mb-1.5 block text-xs font-bold text-neutral-900">
New Password
</label>
<div className="relative">
<input id="reg-password" type={showPassword ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Create a password" autoFocus className="w-full rounded-md border border-neutral-300 bg-white px-3.5 py-2.5 pr-10 text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none" />
<button type="button" onClick={() => setShowPassword((prev) => !prev)} aria-label={showPassword ? 'Hide password' : 'Show password'} className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-neutral-500 hover:text-neutral-950">
{showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
</button>
</div>
</div>
<div>
<label htmlFor="reg-email" className="mb-1.5 block text-xs font-bold text-neutral-900">
Email (optional)
</label>
<input id="reg-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="email@domain.com" className="w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none" />
</div>
<button type="submit" disabled={loading} className="inline-flex items-center gap-2 whitespace-nowrap rounded-md bg-neutral-950 px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-neutral-800 disabled:opacity-50">
<UserPlus className="h-4 w-4" />
{loading ? 'Signing up...' : 'Sign Up'}
</button>
</form>)}
{step === 'reset' && (<PasswordRecoveryFlow username={username} secUserId={secUserId} maskedEmail={existsData?.email} hasEmail={existsData?.rawEmailAvailable} onSessionUpdated={onAuthenticated} onBack={() => {
setError(null);
setStep('login');
}} />)}
</div>
</div>
</main>
<footer className="px-5 py-3 text-center text-xs font-mono text-neutral-500">
© 2026 kagenouReal. All rights reserved.
</footer>
</div>);
}
