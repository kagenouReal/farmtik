import type { AppTab } from "./types";
//===============
export const LOGIN_PATH = '/';
export const DEFAULT_AUTH_PATH = '/farm';
export const APP_TABS: ReadonlyArray<{
id: AppTab;
path: string;
label: string;
}> = [
{ id: 'farm', path: '/farm', label: 'Farm' },
{ id: 'orders', path: '/orders', label: 'Orders' },
{ id: 'downloader', path: '/downloader', label: 'Downloader' },
{ id: 'profile', path: '/profile', label: 'Profile' },
{ id: 'security', path: '/security', label: 'Security' },
];
//===============
export function normalizePathname(pathname: string): string {
const trimmed = (pathname || '/').trim().toLowerCase();
if (!trimmed || trimmed === '/')
return '/';
const withLeading = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
const withoutTrailing = withLeading.replace(/\/+$/, '');
return withoutTrailing || '/';
}
//===============
export function tabFromPathname(pathname: string): AppTab | null {
const norm = normalizePathname(pathname);
const found = APP_TABS.find((t) => t.path === norm);
return found ? found.id : null;
}
//===============
export function pathFromTab(tab: AppTab): string {
const found = APP_TABS.find((t) => t.id === tab);
return found ? found.path : DEFAULT_AUTH_PATH;
}
export function resolveRouteRedirect(options: {
pathname: string;
search?: string;
authenticated: boolean;
}): string | null {
const norm = normalizePathname(options.pathname);
const rawSearch = options.search || '';
if (!options.authenticated) {
if (norm !== LOGIN_PATH) {
return `${LOGIN_PATH}${rawSearch}`;
}
return null;
}
const tab = tabFromPathname(norm);
if (!tab) {
return `${DEFAULT_AUTH_PATH}${rawSearch}`;
}
return null;
}
//===============
export function extractBoundEmail(data: unknown): string | null {
if (typeof data === 'string') {
const trimmed = data.trim();
return trimmed && trimmed !== '-' ? trimmed : null;
}
if (data && typeof data === 'object' && !Array.isArray(data)) {
const obj = data as Record<string, unknown>;
for (const key of ['email', 'boundEmail', 'userEmail', 'address']) {
const val = obj[key];
if (typeof val === 'string' && val.trim()) {
return val.trim();
}
}
}
return null;
}
//===============
export function formatFantikEnumStatus(status: unknown, fallback = 'Active'): string {
if (typeof status !== 'string' && typeof status !== 'number') return fallback;
const raw = String(status).trim();
if (!raw) return fallback;
const stripped = raw.replace(/^(US|OS)\./i, '').replace(/_/g, ' ').toLowerCase();
return stripped.replace(/\b\w/g, (ch) => ch.toUpperCase());
}
