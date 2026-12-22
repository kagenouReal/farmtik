import type { SessionInfo, AccountInfo, UserExistsResult, EmailStatusResult, NonceResponse, FarmStatus, OrderCostsResponse, CreateOrderPayload, ActiveOrderDetail, TikTokVideoItem, AccountProfileResponse, TikTokMediaDetail } from "./types";
//===============
type SessionInvalidatedPayload = {
session?: SessionInfo;
message: string;
};
//===============
type SessionInvalidatedListener = (payload: SessionInvalidatedPayload) => void;
//===============
const sessionInvalidatedListeners = new Set<SessionInvalidatedListener>();
//===============
export function subscribeSessionInvalidated(listener: SessionInvalidatedListener): () => void {
sessionInvalidatedListeners.add(listener);
return () => {
sessionInvalidatedListeners.delete(listener);
};
}
//===============
function notifySessionInvalidated(payload: SessionInvalidatedPayload) {
for (const listener of sessionInvalidatedListeners) {
listener(payload);
}
}
//===============
async function requestApi<T>(path: string, options: {
method?: 'GET' | 'POST' | 'PATCH';
body?: unknown;
} = {}, retried = false): Promise<T> {
const headers: Record<string, string> = {
'Content-Type': 'application/json',
'X-Requested-With': 'XMLHttpRequest',
};
const res = await fetch(path, {
method: options.method ?? 'GET',
credentials: 'same-origin',
headers,
body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
});
const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
if (res.status === 401 && data.code === 'SESSION_REVOKED') {
const message = typeof data.error === 'string' && data.error
? data.error
: 'Session ended because this account signed in elsewhere.';
notifySessionInvalidated({
session: data.session as SessionInfo | undefined,
message,
});
throw new Error(message);
}
if (res.status === 401 && data.code === 'WEB_SESSION_EXPIRED' && !retried && path !== '/api/session/init') {
const init = await fantikApi.initSession();
if (!init.session.authenticated) {
const msg = init.revokedNotice ||
(typeof data.error === 'string' && data.error) ||
'Session expired. Please sign in again.';
notifySessionInvalidated({
session: init.session,
message: msg,
});
throw new Error(msg);
}
return requestApi<T>(path, options, true);
}
if (res.status === 401 && data.code === 'FANTIK_JWT_MISSING' && path !== '/api/session/init') {
const msg = typeof data.error === 'string' && data.error
? data.error
: 'Login expired. Please sign in again.';
notifySessionInvalidated({ message: msg });
throw new Error(msg);
}
if (!res.ok) {
const msg = typeof data.error === 'string' && data.error
? data.error
: `Request failed (HTTP ${res.status})`;
throw new Error(msg);
}
return data as T;
}
//===============
export const fantikApi = {
async initSession(): Promise<{
session: SessionInfo;
revokedNotice: string | null;
}> {
return requestApi<{
session: SessionInfo;
revokedNotice: string | null;
}>('/api/session/init', { method: 'POST' });
},
async getMe(): Promise<SessionInfo> {
const res = await requestApi<{
session: SessionInfo;
}>('/api/session/me');
return res.session;
},
async logout(): Promise<SessionInfo> {
const res = await requestApi<{
session: SessionInfo;
}>('/api/session/logout', { method: 'POST' });
return res.session;
},
async checkUserExists(username: string, secUserId?: string): Promise<UserExistsResult> {
return requestApi('/api/fantik/users/exists', {
method: 'POST',
body: { username, secUserId },
});
},
async login(payload: {
username: string;
password: string;
secUserId?: string;
}): Promise<{
ok: boolean;
session: SessionInfo;
}> {
return requestApi('/api/fantik/users/login', {
method: 'POST',
body: payload,
});
},
async register(payload: {
username: string;
password: string;
secUserId?: string;
email?: string;
}): Promise<{
ok: boolean;
bonus: unknown;
hasJwt: boolean;
session: SessionInfo;
}> {
return requestApi('/api/fantik/users/register', {
method: 'POST',
body: payload,
});
},
async getAccount(): Promise<{
account: AccountInfo;
}> {
return requestApi('/api/fantik/account');
},
async getAccountProfile(): Promise<AccountProfileResponse> {
return requestApi('/api/fantik/profile');
},
async getEmailStatus(): Promise<EmailStatusResult> {
return requestApi('/api/fantik/email');
},
async bindEmail(email: string, locale = 'en'): Promise<{
ok: boolean;
keyReceived: boolean;
email: string;
}> {
return requestApi('/api/fantik/email/bind', {
method: 'POST',
body: { email, locale },
});
},
async requestVerificationNonce(username: string, secUserId?: string): Promise<NonceResponse> {
return requestApi('/api/fantik/verification/nonce', {
method: 'POST',
body: { username, secUserId },
});
},
async verifyBioNonce(nonceToken: string): Promise<{
verified: boolean;
userKey: string;
expirationKey: string;
}> {
return requestApi('/api/fantik/verification/verify-bio', {
method: 'POST',
body: { nonceToken },
});
},
async requestForgotPassword(payload: {
userEmail?: string | null;
secUserId?: string;
username?: string;
locale?: string;
useCheckedEmail?: boolean;
}): Promise<{
userKeyAvailable: boolean;
expirationKeyAvailable: boolean;
rawNewPasswordAvailable: boolean;
userKey: string | null;
expirationKey: string | null;
}> {
return requestApi('/api/fantik/passwords/forgot/request', {
method: 'POST',
body: payload,
});
},
async confirmForgotPassword(payload: {
userKey: string;
expirationKey: string;
rawNewPassword: string;
}): Promise<{
ok: boolean;
session: SessionInfo;
}> {
return requestApi('/api/fantik/passwords/forgot/confirm', {
method: 'POST',
body: payload,
});
},
async getFarmStatus(initial: boolean = false): Promise<{
status: FarmStatus;
}> {
return requestApi(initial ? '/api/fantik/farm/status?initial=1' : '/api/fantik/farm/status');
},
async startFarm(target = 10): Promise<{
ok: boolean;
status: FarmStatus;
}> {
return requestApi('/api/fantik/farm/start', {
method: 'POST',
body: { target },
});
},
async stopFarm(): Promise<{
ok: boolean;
status: FarmStatus;
}> {
return requestApi('/api/fantik/farm/stop', {
method: 'POST',
});
},
async clearFarmLogs(): Promise<{
ok: boolean;
status: FarmStatus;
}> {
return requestApi('/api/fantik/farm/clear', {
method: 'POST',
});
},
async getOrderCosts(): Promise<OrderCostsResponse> {
return requestApi('/api/fantik/orders/costs');
},
async createOrder(payload: CreateOrderPayload): Promise<{
orderId: number;
}> {
return requestApi('/api/fantik/orders/create', {
method: 'POST',
body: payload,
});
},
async getActiveOrders(): Promise<{
orderDetailsDtoList: ActiveOrderDetail[];
}> {
return requestApi('/api/fantik/orders/active');
},
async getTikTokPosts(): Promise<{
videos: TikTokVideoItem[];
}> {
return requestApi('/api/fantik/tiktok/posts');
},
async resolveTikTokMedia(url: string): Promise<{
ok: boolean;
media: TikTokMediaDetail;
}> {
return requestApi('/api/fantik/media/resolve', {
method: 'POST',
body: { url },
});
},
getMediaDownloadUrl(cdnUrl: string, filename: string): string {
let targetUrl = cdnUrl;
if (cdnUrl.startsWith('/api/fantik/media/image?')) {
try {
const parsed = new URL(cdnUrl, window.location.origin);
targetUrl = parsed.searchParams.get('url') || cdnUrl;
}
catch {
targetUrl = cdnUrl;
}
}
const params = new URLSearchParams({
url: targetUrl,
filename,
});
return `/api/fantik/media/download?${params.toString()}`;
},
};
