import crypto from 'node:crypto';
import https from 'node:https';
import zlib from 'node:zlib';
import {
createDefaultHeaders,
freshSid,
type FantikHeaders,
type SessionInfo,
} from './fantikTypes.ts';
import { sign } from './rakshasa.ts';
//===============
export const FANTIK_BASE = 'https://fantik.linuxtech.io:8100';
export const TTPUB_BASE = 'https://ttpub.linuxtech.io:5004';
//===============
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const SESSION_HMAC_KEY =
process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim()
? process.env.SESSION_SECRET.trim()
: crypto.randomBytes(32).toString('hex');
//===============
export const REVOKED_ACCOUNT_SESSION_MSG =
'Session ended because this account signed in elsewhere. Please sign in again.';
//===============
export function signSessionCookie(token: string): string {
const sig = crypto.createHmac('sha256', SESSION_HMAC_KEY).update(token).digest('hex');
return `${token}.${sig}`;
}
//===============
export function verifySessionCookie(cookieVal: string | null | undefined): string | null {
if (!cookieVal || typeof cookieVal !== 'string') return null;
const dot = cookieVal.indexOf('.');
if (dot <= 0) return null;
const token = cookieVal.slice(0, dot);
const sig = cookieVal.slice(dot + 1);
if (!/^[a-f0-9]{64}$/i.test(token) || !/^[a-f0-9]{64}$/i.test(sig)) {
return null;
}
const expected = crypto.createHmac('sha256', SESSION_HMAC_KEY).update(token).digest('hex');
const sigBuf = Buffer.from(sig, 'hex');
const expBuf = Buffer.from(expected, 'hex');
if (sigBuf.length !== expBuf.length) return null;
return crypto.timingSafeEqual(sigBuf, expBuf) ? token : null;
}
//===============
export interface SessionRecord {
token: string;
headers: FantikHeaders;
username: string | null;
secUserId: string | null;
lastCheckedExists?: {
username: string;
secUserId: string;
rawEmail: string | null;
};
pendingResetIdentity?: {
username: string;
secUserId: string;
};
createdAt: number;
lastAccessedAt: number;
}
//===============
export interface UpstreamResponse {
status: number;
json: Record<string, unknown> | null;
raw: string;
}
//===============
class SessionManager {
private sessions = new Map<string, SessionRecord>();
private revokedTokens = new Map<string, { reason: string; expiresAt: number }>();
private pruneExpired() {
const now = Date.now();
for (const [token, rec] of this.sessions.entries()) {
if (now - rec.lastAccessedAt > SESSION_TTL_MS) {
this.sessions.delete(token);
}
}
for (const [token, rev] of this.revokedTokens.entries()) {
if (now > rev.expiresAt) {
this.revokedTokens.delete(token);
}
}
}
createSession(): SessionRecord {
this.pruneExpired();
const token = crypto.randomBytes(32).toString('hex');
const now = Date.now();
const record: SessionRecord = {
token,
headers: createDefaultHeaders(freshSid()),
username: null,
secUserId: null,
createdAt: now,
lastAccessedAt: now,
};
this.sessions.set(token, record);
return record;
}
getSession(token: string | null | undefined): SessionRecord | null {
if (!token) return null;
const rec = this.sessions.get(token);
if (!rec) return null;
if (Date.now() - rec.lastAccessedAt > SESSION_TTL_MS) {
this.sessions.delete(token);
return null;
}
rec.lastAccessedAt = Date.now();
return rec;
}
deleteSession(token: string) {
this.sessions.delete(token);
}
getRevokedReason(token: string | null | undefined): string | null {
if (!token) return null;
const entry = this.revokedTokens.get(token);
if (!entry) return null;
if (Date.now() > entry.expiresAt) {
this.revokedTokens.delete(token);
return null;
}
return entry.reason;
}
claimAccountSession(
currentToken: string,
identity: { secUserId?: string | null; username?: string | null },
): number {
this.pruneExpired();
const targetSecId = typeof identity.secUserId === 'string' ? identity.secUserId.trim() : '';
const targetUser =
typeof identity.username === 'string' ? identity.username.trim().replace(/^@+/, '').toLowerCase() : '';
if (!targetSecId && !targetUser) return 0;
let revokedCount = 0;
const expiresAt = Date.now() + SESSION_TTL_MS;
for (const [otherToken, rec] of this.sessions.entries()) {
if (otherToken === currentToken) continue;
if (!rec.headers.authorization1) continue;
const recSecId = typeof rec.secUserId === 'string' ? rec.secUserId.trim() : '';
const recUser =
typeof rec.username === 'string' ? rec.username.trim().replace(/^@+/, '').toLowerCase() : '';
const sameSecId = Boolean(targetSecId && recSecId && targetSecId === recSecId);
const sameUser = Boolean(targetUser && recUser && targetUser === recUser);
if (sameSecId || sameUser) {
this.sessions.delete(otherToken);
this.revokedTokens.set(otherToken, {
reason: REVOKED_ACCOUNT_SESSION_MSG,
expiresAt,
});
revokedCount += 1;
}
}
return revokedCount;
}
toPublicInfo(rec: SessionRecord): SessionInfo {
const jwt = rec.headers.authorization1 ?? null;
return {
authenticated: Boolean(jwt),
username: rec.username,
secUserId: rec.secUserId,
hasJwt: Boolean(jwt),
jwt,
headers: { ...rec.headers },
};
}
}
//===============
export const sessionManager = new SessionManager();
function performHttpsRequest(
urlStr: string,
method: 'GET' | 'POST',
body: string | undefined,
headers: Record<string, string>,
): Promise<UpstreamResponse> {
const u = new URL(urlStr);
const allowedOrigin = u.origin === FANTIK_BASE || u.origin === TTPUB_BASE;
if (!allowedOrigin) {
throw new Error('Disallowed upstream host');
}
const reqHeaders: Record<string, string> = { ...headers };
if (body !== undefined) {
reqHeaders['content-length'] = String(Buffer.byteLength(body, 'utf8'));
} else {
delete reqHeaders['content-length'];
}

return new Promise((resolve, reject) => {
const req = https.request(
{
hostname: u.hostname,
port: u.port || 443,
path: u.pathname + u.search,
method,
headers: reqHeaders,
rejectUnauthorized: false,
timeout: 20000,
},
(res) => {
const chunks: Buffer[] = [];
res.on('data', (c: Buffer) => chunks.push(c));
res.on('end', () => {
let rawBuffer = Buffer.concat(chunks);
if (String(res.headers['content-encoding'] || '').includes('gzip')) {
try {
rawBuffer = zlib.gunzipSync(rawBuffer);
} catch {

}
}
const raw = rawBuffer.toString('utf8');
let json: Record<string, unknown> | null = null;
try {
const parsed = JSON.parse(raw);
if (parsed && typeof parsed === 'object') {
json = parsed as Record<string, unknown>;
}
} catch {

}
resolve({ status: res.statusCode ?? 0, json, raw });
});
},
);
req.on('error', reject);
req.on('timeout', () => req.destroy(new Error('Upstream request timeout')));
if (body !== undefined) req.write(body);
req.end();
});
}
//===============
export async function fantikRequest(
session: SessionRecord,
method: 'GET' | 'POST',
pathName: string,
body?: string,
options: { freshAuth?: boolean } = {},
): Promise<UpstreamResponse> {
if (!pathName.startsWith('/api/')) {
throw new Error('Invalid Fantik API path');
}
const url = `${FANTIK_BASE}${pathName}`;
const reqHeaders: Record<string, string> = {
...session.headers,
clienttime: String(Date.now()),
rakshasa: sign(url, body, session.headers.androidid),
};
if (options.freshAuth) {
delete reqHeaders.authorization1;
delete reqHeaders.authorization;
}
return performHttpsRequest(url, method, body, reqHeaders);
}
//===============
export async function ttpRequest(
session: SessionRecord,
pathName: string,
body: string,
): Promise<UpstreamResponse> {
if (!pathName.startsWith('/api/')) {
throw new Error('Invalid TTP API path');
}
const url = `${TTPUB_BASE}${pathName}`;
const reqHeaders: Record<string, string> = {
...session.headers,
authorization: session.headers.authorization || 'Bearer',
clienttime: String(Date.now()),
rakshasa: sign(url, body, session.headers.androidid),
};
delete reqHeaders.authorization1;
return performHttpsRequest(url, 'POST', body, reqHeaders);
}
//===============
export function requireJson(r: UpstreamResponse, label: string): Record<string, unknown> {
if (r.status < 200 || r.status >= 300 || !r.json) {
const detail =
r.json &&
(typeof r.json.message === 'string'
? r.json.message
: typeof r.json.error === 'string'
? r.json.error
: typeof r.json.status_msg === 'string'
? r.json.status_msg
: '');
throw new Error(`${label} failed (HTTP ${r.status})${detail ? `: ${detail}` : ''}`);
}
return r.json;
}
//===============
export async function resolveSecUserIdForSession(
session: SessionRecord,
username: string,
): Promise<string> {
const body = JSON.stringify({ username });
const r = await ttpRequest(session, '/api/search', body);
const userObj = r.json?.user as Record<string, unknown> | undefined;
if (r.status < 200 || r.status >= 300 || !userObj || typeof userObj.sid !== 'string') {
if (r.status === 404 || r.json?.error === 'user not found') {
throw new Error(`TikTok user @${username} not found.`);
}
throw new Error(`Failed to find @${username} (HTTP ${r.status})`);
}
return userObj.sid;
}
