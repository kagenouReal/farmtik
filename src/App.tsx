import { createRoot } from "react-dom/client";
import { DownloaderView } from "./pages/DownloaderPage";
import { EntryConsole } from "./pages/LoginPage";
import { fantikApi, subscribeSessionInvalidated } from "./lib/api";
import { LOGIN_PATH, DEFAULT_AUTH_PATH, APP_TABS, normalizePathname, tabFromPathname, pathFromTab, resolveRouteRedirect } from "./lib/utils";
import { LogOut } from "lucide-react";
import { MainDashboardView } from "./pages/FarmPage";
import { OrdersView } from "./pages/OrdersPage";
import { ProfileView } from "./pages/ProfilePage";
import { SecurityEmailView } from "./pages/SecurityPage";
import { useCallback, useEffect, useState, type MouseEvent } from "react";
import type { SessionInfo, AccountInfo, EmailStatusResult, TikTokVideoItem, TikTokUserProfile, AppTab, OrderPrefill, DownloadPrefill } from "./lib/types";
import "./index.css";
import { initNewsBackground } from "./lib/newsBackground";
//===============
export default function App() {
const [session, setSession] = useState<SessionInfo | null>(null);
const [initError, setInitError] = useState<string | null>(null);
const [revokedNotice, setRevokedNotice] = useState<string | null>(null);
const [pathname, setPathname] = useState<string>(() => normalizePathname(window.location.pathname));
useEffect(() => initNewsBackground(), []);
const navigate = useCallback((to: string, replace = false) => {
const parsed = new URL(to, window.location.origin);
const nextUrl = `${parsed.pathname}${parsed.search}${parsed.hash}`;
const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
if (nextUrl !== currentUrl) {
if (replace) {
window.history.replaceState(null, '', nextUrl);
}
else {
window.history.pushState(null, '', nextUrl);
}
}
setPathname(normalizePathname(parsed.pathname));
}, []);
useEffect(() => {
const onPopState = () => {
setPathname(normalizePathname(window.location.pathname));
};
window.addEventListener('popstate', onPopState);
return () => window.removeEventListener('popstate', onPopState);
}, []);
useEffect(() => {
let active = true;
async function bootstrap() {
try {
const initRes = await fantikApi.initSession();
let initial = initRes.session;
if (active && initRes.revokedNotice) {
setRevokedNotice(initRes.revokedNotice);
}
if (active)
setSession(initial);
}
catch (err) {
if (active) {
setInitError(err instanceof Error ? err.message : 'Failed to start session');
}
}
}
void bootstrap();
const unsubscribe = subscribeSessionInvalidated(({ session: nextSession, message }) => {
if (!active)
return;
setRevokedNotice(message);
if (nextSession) {
setSession(nextSession);
}
else {
void fantikApi
.initSession()
.then((res) => {
if (active)
setSession(res.session);
})
.catch(() => {
if (active) {
setSession((prev) => prev
? { ...prev, authenticated: false, hasJwt: false, jwt: null, username: null, secUserId: null }
: null);
}
});
}
});
return () => {
active = false;
unsubscribe();
};
}, []);
useEffect(() => {
if (!session)
return;
const redirect = resolveRouteRedirect({
pathname,
search: window.location.search,
authenticated: session.authenticated,
});
if (redirect) {
navigate(redirect, true);
}
}, [session, pathname, navigate]);
if (initError) {
return (<div className="min-h-screen flex items-center justify-center p-6">
<div className="max-w-md rounded-lg border border-neutral-300 bg-white p-6 space-y-3">
<h1 className="font-display text-lg font-bold uppercase text-neutral-950">Session Error</h1>
<p className="text-sm text-neutral-700">{initError}</p>
<button type="button" onClick={() => window.location.reload()} className="rounded-md bg-neutral-950 px-4 py-2 text-xs font-bold text-white hover:bg-neutral-800">
Reload
</button>
</div>
</div>);
}
if (!session) {
return (<div className="min-h-screen flex items-center justify-center p-6">
<p className="text-sm font-semibold text-neutral-600">Starting session...</p>
</div>);
}
if (!session.authenticated) {
return (<EntryConsole session={session} revokedNotice={revokedNotice} onDismissRevokedNotice={() => setRevokedNotice(null)} onAuthenticated={(nextSession) => {
setRevokedNotice(null);
setSession(nextSession);
navigate(DEFAULT_AUTH_PATH);
}} />);
}
return (<DashboardShell session={session} activePath={pathname} onNavigate={(to) => navigate(to)} onSessionUpdated={setSession} onLoggedOut={(fresh) => {
setRevokedNotice(null);
setSession(fresh);
navigate(LOGIN_PATH, true);
}} />);
}
//===============
interface DashboardShellProps {
session: SessionInfo;
activePath: string;
onNavigate: (path: string) => void;
onSessionUpdated: (session: SessionInfo) => void;
onLoggedOut: (freshSession: SessionInfo) => void;
}
//===============
function DashboardShell({ session, activePath, onNavigate, onSessionUpdated, onLoggedOut, }: DashboardShellProps) {
const activeTab: AppTab = tabFromPathname(activePath) ?? 'farm';
const [downloadPrefill, setDownloadPrefill] = useState<DownloadPrefill | null>(null);
const [orderPrefill, setOrderPrefill] = useState<OrderPrefill | null>(null);
const [account, setAccount] = useState<AccountInfo | null>(null);
const [accountLoading, setAccountLoading] = useState(true);
const [accountError, setAccountError] = useState<string | null>(null);
const [profile, setProfile] = useState<TikTokUserProfile | null>(null);
const [profilePosts, setProfilePosts] = useState<TikTokVideoItem[]>([]);
const [profileError, setProfileError] = useState<string | null>(null);
const [profileLoading, setProfileLoading] = useState(true);
const [emailStatus, setEmailStatus] = useState<EmailStatusResult | null>(null);
const [emailLoading, setEmailLoading] = useState(true);
const [loggingOut, setLoggingOut] = useState(false);
const loadAccount = useCallback(async () => {
setAccountLoading(true);
setAccountError(null);
try {
const res = await fantikApi.getAccount();
setAccount(res.account);
}
catch (err) {
setAccountError(err instanceof Error ? err.message : 'Failed to load account');
}
finally {
setAccountLoading(false);
}
}, []);
const loadProfileBundle = useCallback(async () => {
setProfileLoading(true);
setProfileError(null);
try {
const res = await fantikApi.getAccountProfile();
setAccount(res.account);
setProfile(res.profile);
setProfilePosts(res.posts || []);
setProfileError(res.profileError || null);
}
catch (err) {
setProfileError(err instanceof Error ? err.message : 'Failed to load profile');
}
finally {
setProfileLoading(false);
}
}, []);
const loadEmailStatus = useCallback(async () => {
setEmailLoading(true);
try {
const res = await fantikApi.getEmailStatus();
setEmailStatus(res);
}
catch {
}
finally {
setEmailLoading(false);
}
}, []);
const refreshAll = useCallback(async () => {
await Promise.all([
loadProfileBundle(),
loadEmailStatus(),
]);
}, [loadProfileBundle, loadEmailStatus]);
useEffect(() => {
void loadAccount();
void loadProfileBundle();
void loadEmailStatus();
}, [session.jwt, loadAccount, loadProfileBundle, loadEmailStatus]);
useEffect(() => {
const verifyActiveSession = () => {
void fantikApi.getMe().catch(() => {
});
};
const handleVisibility = () => {
if (document.visibilityState === 'visible') {
verifyActiveSession();
}
};
const timer = window.setInterval(verifyActiveSession, 8000);
window.addEventListener('focus', verifyActiveSession);
document.addEventListener('visibilitychange', handleVisibility);
return () => {
window.clearInterval(timer);
window.removeEventListener('focus', verifyActiveSession);
document.removeEventListener('visibilitychange', handleVisibility);
};
}, [session.jwt]);
async function handleLogout() {
setLoggingOut(true);
try {
const fresh = await fantikApi.logout();
onLoggedOut(fresh);
}
finally {
setLoggingOut(false);
}
}
function handleLinkClick(e: MouseEvent<HTMLAnchorElement>, path: string) {
if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
return;
}
e.preventDefault();
onNavigate(path);
}
function handleOpenDownloaderWithUrl(url: string) {
setDownloadPrefill({ url, nonce: Date.now() });
onNavigate(pathFromTab('downloader'));
}
function handleOpenOrderWithPrefill(url?: string, serviceId?: number) {
setOrderPrefill({ url, serviceId, nonce: Date.now() });
onNavigate(pathFromTab('orders'));
}
return (<div className="min-h-screen text-neutral-950 flex flex-col">
<header className="painted-bar border-b border-neutral-800 bg-neutral-950 text-white">
<div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-8 px-5 sm:px-6 md:h-16 md:flex-nowrap">
<a href={DEFAULT_AUTH_PATH} onClick={(e) => handleLinkClick(e, DEFAULT_AUTH_PATH)} className="font-display py-4 text-lg font-bold uppercase tracking-wider text-white whitespace-nowrap shrink-0 md:py-0">
FARMTIK
</a>
<nav aria-label="Main menu" className="order-3 -mx-5 flex w-[calc(100%+2.5rem)] items-center justify-between gap-2 overflow-x-auto border-t border-neutral-800 px-5 sm:-mx-6 sm:w-[calc(100%+3rem)] sm:justify-around sm:px-6 md:order-none md:mx-0 md:w-auto md:justify-center md:gap-8 md:overflow-visible md:border-t-0 md:px-0">
{APP_TABS.map((tab) => {
const isActive = activeTab === tab.id;
return (<a key={tab.id} href={tab.path} aria-current={isActive ? 'page' : undefined} onClick={(e) => handleLinkClick(e, tab.path)} className={`whitespace-nowrap shrink-0 border-b-2 py-3 text-xs font-bold tracking-wide sm:text-sm md:py-5 ${isActive
? 'border-white text-white'
: 'border-transparent text-neutral-400 hover:text-white'}`}>
{tab.label}
</a>);
})}
</nav>
<button type="button" onClick={handleLogout} disabled={loggingOut} aria-label={loggingOut ? 'Signing out' : 'Sign out'} title={loggingOut ? 'Signing out...' : 'Sign out'} className="inline-flex h-9 w-9 items-center justify-center shrink-0 rounded-full border border-neutral-700 bg-neutral-900 text-neutral-300 transition-colors hover:border-neutral-500 hover:bg-neutral-800 hover:text-white disabled:opacity-50">
<LogOut className="h-4 w-4" />
</button>
</div>
</header>
<main className="mx-auto w-full max-w-6xl flex-1 px-5 py-7 sm:px-6">
{activeTab === 'farm' && (<MainDashboardView session={session} account={account} accountLoading={accountLoading} accountError={accountError} onRefreshAccount={loadAccount} onOpenOrders={() => onNavigate(pathFromTab('orders'))} />)}
{activeTab === 'orders' && (<OrdersView session={session} account={account} sharedVideos={profilePosts} prefill={orderPrefill} onRefreshAccount={() => {
void loadAccount();
void loadProfileBundle();
}} onOpenProfile={() => onNavigate(pathFromTab('profile'))} />)}
{activeTab === 'downloader' && (<DownloaderView session={session} prefill={downloadPrefill} onBoostPost={(url) => handleOpenOrderWithPrefill(url, 1)} onOpenProfile={() => onNavigate(pathFromTab('profile'))} />)}
{activeTab === 'profile' && (<ProfileView session={session} account={account} profile={profile} posts={profilePosts} emailStatus={emailStatus} loading={profileLoading} error={profileError} onRefresh={() => void refreshAll()} onDownloadPost={handleOpenDownloaderWithUrl} onBoostPost={(url) => handleOpenOrderWithPrefill(url, 1)} onBoostAccount={() => handleOpenOrderWithPrefill(undefined, 4)} onOpenFarm={() => onNavigate(pathFromTab('farm'))} onOpenSecurity={() => onNavigate(pathFromTab('security'))} />)}
{activeTab === 'security' && (<SecurityEmailView session={session} account={account} emailStatus={emailStatus} statusLoading={emailLoading} onRefreshEmailStatus={() => void loadEmailStatus()} onSessionUpdated={onSessionUpdated} onOpenProfile={() => onNavigate(pathFromTab('profile'))} />)}
</main>
<footer className="mt-auto px-5 py-3 text-center text-xs font-mono text-neutral-500">
© 2026 kagenouReal. All rights reserved.
</footer>
</div>);
}
//===============
createRoot(document.getElementById('root')!).render(<App />);
