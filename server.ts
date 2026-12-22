import express, { type Request, type Response, type NextFunction } from 'express';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import https from 'node:https';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
//===============
import {
fantikRequest,
requireJson,
resolveSecUserIdForSession,
sessionManager,
signSessionCookie,
ttpRequest,
verifySessionCookie,
type SessionRecord,
} from './server/fantikClient.ts';
import {
maskEmail,
sanitizeForgotPasswordEmail,
validateUsernameInput,
} from './server/fantikTypes.ts';
import { farmManager } from './server/fantikFarm.ts';
import {
extractProxyTargetUrl,
fetchUserTikTokPosts,
fetchUserTikTokProfile,
isAllowedMediaProxyUrl,
isHeicImageUrl,
resolveTikTokMediaViaTtp,
resolveVideoLinkViaTtp,
} from './server/tiktokPosts.ts';
//===============
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SESSION_COOKIE_NAME = 'fantik_sid';
//===============
interface AuthedRequest extends Request {
fantikSession?: SessionRecord;
}
//===============
function parseCookies(req: Request): Record<string, string> {
const header = req.headers.cookie;
const result: Record<string, string> = {};
if (!header) return result;
for (const part of header.split(';')) {
const idx = part.indexOf('=');
if (idx <= 0) continue;
const key = part.slice(0, idx).trim();
const rawVal = part.slice(idx + 1).trim();
if (!key) continue;
try {
result[key] = decodeURIComponent(rawVal);
} catch {
result[key] = rawVal;
}
}
return result;
}
//===============
function extractSessionToken(req: Request): string | null {
const auth = req.headers.authorization;
if (auth && auth.startsWith('Bearer ')) {
const bearer = auth.slice(7).trim();
if (bearer) {
return verifySessionCookie(bearer) ?? bearer;
}
}
const cookies = parseCookies(req);
const cookieVal = cookies[SESSION_COOKIE_NAME];
return verifySessionCookie(cookieVal);
}
//===============
function setSessionCookie(req: Request, res: Response, token: string) {
const signed = signSessionCookie(token);
const forwardedProto = String(req.get('x-forwarded-proto') || '').split(',')[0]?.trim().toLowerCase();
const isHttps = req.secure || forwardedProto === 'https';
const parts = [
`${SESSION_COOKIE_NAME}=${encodeURIComponent(signed)}`,
'Path=/',
'HttpOnly',
`Max-Age=${12 * 60 * 60}`,
];
if (isHttps) {
parts.push('Secure', 'SameSite=None', 'Partitioned');
} else {
parts.push('SameSite=Lax');
}
res.setHeader('Set-Cookie', parts.join('; '));
}
//===============
function requireSameOriginMutation(req: Request, res: Response, next: NextFunction) {
if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
next();
return;
}
if (!req.headers.cookie) {
next();
return;
}
if (req.headers['x-requested-with'] === 'XMLHttpRequest') {
next();
return;
}
const origin = req.headers.origin;
const expectedHost = (req.get('x-forwarded-host') || req.get('host') || '').split(',')[0]?.trim();
if (typeof origin === 'string' && expectedHost) {
try {
if (new URL(origin).host === expectedHost) {
next();
return;
}
} catch {

}
}
res.status(403).json({ error: 'Request blocked (CSRF check failed).' });
}
//===============
function requireSession(req: AuthedRequest, res: Response, next: NextFunction) {
const token = extractSessionToken(req);
const session = sessionManager.getSession(token);
if (!session) {
const revokedReason = sessionManager.getRevokedReason(token);
if (revokedReason) {
const nextSession = sessionManager.createSession();
setSessionCookie(req, res, nextSession.token);
res.status(401).json({
code: 'SESSION_REVOKED',
error: revokedReason,
session: sessionManager.toPublicInfo(nextSession),
});
return;
}
res.status(401).json({
code: 'WEB_SESSION_EXPIRED',
error: 'Web session expired. Restarting...',
});
return;
}
req.fantikSession = session;
next();
}
//===============
function requireJwtSession(req: AuthedRequest, res: Response, next: NextFunction) {
const session = req.fantikSession;
if (!session || !session.headers.authorization1) {
res.status(401).json({
code: 'FANTIK_JWT_MISSING',
error: 'Not signed in.',
});
return;
}
next();
}
//===============
function getErrorMessage(err: unknown): string {
if (err instanceof Error) return err.message;
return 'Server error';
}
//===============
function handleFantikAuthExpired(session: SessionRecord, status: number, res: Response): boolean {
if (status === 401) {
delete session.headers.authorization1;
res.status(401).json({
code: 'FANTIK_JWT_MISSING',
error: 'FanTik session expired. Please sign in again.',
});
return true;
}
return false;
}
//===============
async function createServer() {
const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '1mb' }));
app.use('/api', requireSameOriginMutation);
app.post('/api/session/init', (req: Request, res: Response) => {
const existingToken = extractSessionToken(req);
const existing = sessionManager.getSession(existingToken);
if (existing) {
setSessionCookie(req, res, existing.token);
res.json({
session: sessionManager.toPublicInfo(existing),
revokedNotice: null,
});
return;
}
const revokedNotice = sessionManager.getRevokedReason(existingToken);
const created = sessionManager.createSession();
setSessionCookie(req, res, created.token);
res.json({
session: sessionManager.toPublicInfo(created),
revokedNotice,
});
});
app.get('/api/session/me', requireSession, (req: AuthedRequest, res: Response) => {
res.json({
session: sessionManager.toPublicInfo(req.fantikSession!),
});
});
app.post('/api/session/logout', requireSession, (req: AuthedRequest, res: Response) => {
farmManager.stop(req.fantikSession!.token);
sessionManager.deleteSession(req.fantikSession!.token);
const nextSession = sessionManager.createSession();
setSessionCookie(req, res, nextSession.token);
res.json({
session: sessionManager.toPublicInfo(nextSession),
});
});
app.post('/api/fantik/users/exists', requireSession, async (req: AuthedRequest, res: Response) => {
try {
const session = req.fantikSession!;
const username = validateUsernameInput(req.body?.username);
let secUserId = typeof req.body?.secUserId === 'string' ? req.body.secUserId.trim() : '';

if (!secUserId) {
secUserId = await resolveSecUserIdForSession(session, username);
}
const body = JSON.stringify({ username, secUserId });
const j = requireJson(
await fantikRequest(session, 'POST', '/api/v1/users/exists', body, { freshAuth: true }),
'check user',
);
const rawEmail = typeof j.email === 'string' && j.email ? j.email : null;
session.lastCheckedExists = { username, secUserId, rawEmail };
res.json({
exists: j.exists === true,
email: maskEmail(j.email),
rawEmailAvailable: Boolean(rawEmail),
status: j.status ?? null,
username: typeof j.username === 'string' ? j.username : username,
secUserId,
});
} catch (err) {
res.status(400).json({ error: getErrorMessage(err) });
}
});
app.post('/api/fantik/users/login', requireSession, async (req: AuthedRequest, res: Response) => {
try {
const session = req.fantikSession!;
const username = validateUsernameInput(req.body?.username);
const password = typeof req.body?.password === 'string' ? req.body.password : '';
let secUserId = typeof req.body?.secUserId === 'string' ? req.body.secUserId.trim() : '';
if (!password) {
res.status(400).json({ error: 'Password is required' });
return;
}
if (!secUserId) {
secUserId = await resolveSecUserIdForSession(session, username);
}
const body = JSON.stringify({
tiktokAccountUsername: username,
rawPassword: password,
secUserId,
});
const r = await fantikRequest(session, 'POST', '/api/v1/users/login', body, { freshAuth: true });
if (r.status < 200 || r.status >= 300 || !r.json || typeof r.json.jwt !== 'string') {
const detail =
r.json && (r.json.message || r.json.error || r.json.status_msg)
? `: ${String(r.json.message || r.json.error || r.json.status_msg)}`
: '';
if ((r.status === 401 || r.status === 403) && !detail) {
res.status(401).json({ error: 'Invalid username or password.' });
return;
}
res.status(401).json({ error: `Sign-in failed (HTTP ${r.status})${detail}` });
return;
}
session.username = username;
session.secUserId = secUserId;
session.headers.authorization1 = r.json.jwt;
sessionManager.claimAccountSession(session.token, { secUserId, username });
res.json({
ok: true,
session: sessionManager.toPublicInfo(session),
});
} catch (err) {
res.status(400).json({ error: getErrorMessage(err) });
}
});
app.post('/api/fantik/users/register', requireSession, async (req: AuthedRequest, res: Response) => {
try {
const session = req.fantikSession!;
const username = validateUsernameInput(req.body?.username);
const password = typeof req.body?.password === 'string' ? req.body.password : '';
const email = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
let secUserId = typeof req.body?.secUserId === 'string' ? req.body.secUserId.trim() : '';
if (!password) {
res.status(400).json({ error: 'New password is required' });
return;
}
if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
res.status(400).json({ error: 'Please enter a valid email address.' });
return;
}
if (!secUserId) {
secUserId = await resolveSecUserIdForSession(session, username);
}
const body = JSON.stringify({
tiktokAccountUsername: username,
rawPassword: password,
secUserId,
email: email || null,
authToken: null,
authUserId: null,
authTypeId: null,
referral: null,
});
const r = await fantikRequest(session, 'POST', '/api/v1/users/registration', body, { freshAuth: true });
if (r.status === 409) {
res.status(409).json({ error: 'This TikTok account is already registered. Please sign in or reset your password.' });
return;
}
if (r.status >= 400 && r.status < 500 && !r.json) {
res.status(r.status).json({ error: 'Invalid registration details. Please check your password and email.' });
return;
}
if (r.status >= 500) {
res.status(502).json({ error: 'Registration failed upstream. Please verify your inputs and try again.' });
return;
}
const j = requireJson(r, 'sign up');
session.username = username;
session.secUserId = secUserId;
if (typeof j.jwt === 'string') {
session.headers.authorization1 = j.jwt;
}
sessionManager.claimAccountSession(session.token, { secUserId, username });
res.json({
ok: true,
bonus: j.bonus ?? null,
hasJwt: typeof j.jwt === 'string',
session: sessionManager.toPublicInfo(session),
});
} catch (err) {
res.status(400).json({ error: getErrorMessage(err) });
}
});
app.get('/api/fantik/account', requireSession, requireJwtSession, async (req: AuthedRequest, res: Response) => {
try {
const session = req.fantikSession!;
const r = await fantikRequest(session, 'GET', '/api/v1/account');
if (handleFantikAuthExpired(session, r.status, res)) return;
if (r.status < 200 || r.status >= 300 || !r.json) {
res.status(r.status >= 400 ? r.status : 502).json({
error: `Failed to load account (HTTP ${r.status})`,
});
return;
}
res.json({ account: r.json });
} catch (err) {
res.status(502).json({ error: getErrorMessage(err) });
}
});
app.get('/api/fantik/farm/status', requireSession, requireJwtSession, (req: AuthedRequest, res: Response) => {
const isInitial = req.query.initial === '1' || req.query.initial === 'true';
const status = farmManager.getStatus(req.fantikSession!.token, isInitial);
res.json({ status });
});
app.post('/api/fantik/farm/start', requireSession, requireJwtSession, (req: AuthedRequest, res: Response) => {
try {
const target = Number(req.body?.target) || 10;
const status = farmManager.start(req.fantikSession!, target);
res.json({ ok: true, status });
} catch (err) {
res.status(400).json({ error: getErrorMessage(err) });
}
});
app.post('/api/fantik/farm/stop', requireSession, requireJwtSession, (req: AuthedRequest, res: Response) => {
try {
const status = farmManager.stop(req.fantikSession!.token);
res.json({ ok: true, status });
} catch (err) {
res.status(400).json({ error: getErrorMessage(err) });
}
});
app.post('/api/fantik/farm/clear', requireSession, requireJwtSession, (req: AuthedRequest, res: Response) => {
try {
const status = farmManager.clearLogs(req.fantikSession!.token);
res.json({ ok: true, status });
} catch (err) {
res.status(400).json({ error: getErrorMessage(err) });
}
});
app.get('/api/fantik/orders/costs', requireSession, requireJwtSession, async (req: AuthedRequest, res: Response) => {
try {
const session = req.fantikSession!;
const r = await fantikRequest(session, 'GET', '/api/v1/proportions/orders_costs');
if (handleFantikAuthExpired(session, r.status, res)) return;
if (r.status < 200 || r.status >= 300 || !r.json) {
res.status(r.status >= 400 ? r.status : 502).json({
error: `Failed to load order costs (HTTP ${r.status})`,
});
return;
}
res.json(r.json);
} catch (err) {
res.status(502).json({ error: getErrorMessage(err) });
}
});
app.get('/api/fantik/tiktok/posts', requireSession, requireJwtSession, async (req: AuthedRequest, res: Response) => {
try {
const session = req.fantikSession!;
let secUserId = session.secUserId?.trim() || '';
if (!secUserId && session.username) {
secUserId = await resolveSecUserIdForSession(session, session.username);
session.secUserId = secUserId;
}
if (!secUserId) {
res.status(400).json({ error: 'No TikTok account bound to load videos from. Paste a video link manually.' });
return;
}
const videos = await fetchUserTikTokPosts(session, secUserId, ttpRequest);
res.json({ videos });
} catch (err) {
res.status(400).json({ error: getErrorMessage(err) });
}
});
app.post('/api/fantik/orders/create', requireSession, requireJwtSession, async (req: AuthedRequest, res: Response) => {
try {
const session = req.fantikSession!;
const actionTypeId = Number(req.body?.actionTypeId);
const actionsAmount = Number(req.body?.actionsAmount);
const actionsFactor = Number(req.body?.actionsFactor) || 1;
const orderDurationMinutes = Number(req.body?.orderDurationMinutes) || 180;
const orderName = typeof req.body?.orderName === 'string' ? req.body.orderName : '';
const rawInputLink = typeof req.body?.awemeId === 'string' && req.body.awemeId.trim()
? req.body.awemeId.trim()
: (typeof req.body?.shortLink === 'string' && req.body.shortLink.trim() ? req.body.shortLink.trim() : null);
if (![1, 2, 3, 4, 5].includes(actionTypeId) || !Number.isFinite(actionsAmount) || actionsAmount <= 0) {
res.status(400).json({ error: 'Valid action type and order amount are required' });
return;
}
if (actionTypeId !== 4 && !rawInputLink) {
res.status(400).json({ error: 'TikTok video link (VT link) is required for Views, Likes, Comments, and Favorites.' });
return;
}
let resolvedAwemeId: string | null = null;
let resolvedShortLink: string | null = null;
if (actionTypeId !== 4 && rawInputLink) {
const resolved = await resolveVideoLinkViaTtp(session, rawInputLink, ttpRequest);
resolvedAwemeId = resolved.awemeId;
resolvedShortLink = resolved.shortLink;
}
const body = JSON.stringify({
actionTypeId,
actionsAmount,
actionsFactor,
orderDurationMinutes,
orderName,
awemeId: resolvedAwemeId,
shortLink: resolvedShortLink,
rewardId: null,
});
const r = await fantikRequest(session, 'POST', '/api/v1/orders/create', body);
if (handleFantikAuthExpired(session, r.status, res)) return;
if (r.status === 402) {
res.status(402).json({ error: 'Insufficient FanTik coin balance for this order.' });
return;
}
if (r.status === 400 && !r.json) {
res.status(400).json({ error: 'Invalid order parameters or TikTok video link.' });
return;
}
if (r.status === 409) {
res.status(409).json({ error: 'An active order with these parameters already exists or conflicts.' });
return;
}
const j = requireJson(r, 'create order');
res.json({
orderId: j.orderId ?? null,
});
} catch (err) {
res.status(400).json({ error: getErrorMessage(err) });
}
});
app.get('/api/fantik/orders/active', requireSession, requireJwtSession, async (req: AuthedRequest, res: Response) => {
try {
const session = req.fantikSession!;
const r = await fantikRequest(session, 'GET', '/api/v1/statistics/orders');
if (handleFantikAuthExpired(session, r.status, res)) return;
if (r.status < 200 || r.status >= 300 || !r.json) {
res.status(r.status >= 400 ? r.status : 502).json({
error: `Failed to load active orders (HTTP ${r.status})`,
});
return;
}
res.json(r.json);
} catch (err) {
res.status(502).json({ error: getErrorMessage(err) });
}
});
app.get('/api/fantik/email', requireSession, requireJwtSession, async (req: AuthedRequest, res: Response) => {
try {
const session = req.fantikSession!;
const r = await fantikRequest(session, 'GET', '/api/v1/users/email');
if (handleFantikAuthExpired(session, r.status, res)) return;
res.json({
statusCode: r.status,
bound: r.status !== 204 && r.status >= 200 && r.status < 300,
data: r.json ?? (r.raw || null),
});
} catch (err) {
res.status(502).json({ error: getErrorMessage(err) });
}
});
app.post('/api/fantik/email/bind', requireSession, requireJwtSession, async (req: AuthedRequest, res: Response) => {
try {
const session = req.fantikSession!;
const email = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
const locale = typeof req.body?.locale === 'string' && req.body.locale.trim() ? req.body.locale.trim() : 'en';
if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
res.status(400).json({ error: 'Please enter a valid email address.' });
return;
}
const jwt = session.headers.authorization1!;
const body = JSON.stringify({ jwt, email, locale });
const r = await fantikRequest(session, 'POST', '/api/v1/users/email/bound/request', body);
if (handleFantikAuthExpired(session, r.status, res)) return;
if (r.status === 422) {
res.status(422).json({ error: 'Invalid email address format or email cannot be bound.' });
return;
}
if (r.status === 409) {
res.status(409).json({ error: 'This email address is already bound to another account.' });
return;
}
if (r.status >= 500) {
if (r.json && typeof r.json.message === 'string' && r.json.message.includes('NonUniqueResultException')) {
res.status(409).json({ error: 'This email address is already linked to another FanTik account. Please use a different email.' });
return;
}
res.status(502).json({ error: 'Email binding failed upstream. Please try again later.' });
return;
}
const j = requireJson(r, 'bind email');
res.json({
ok: true,
keyReceived: typeof j.key === 'string',
email: maskEmail(email),
});
} catch (err) {
res.status(400).json({ error: getErrorMessage(err) });
}
});
app.post('/api/fantik/verification/nonce', requireSession, async (req: AuthedRequest, res: Response) => {
try {
const session = req.fantikSession!;
const username = validateUsernameInput(req.body?.username);
let secUserId = typeof req.body?.secUserId === 'string' ? req.body.secUserId.trim() : '';

if (!secUserId) {
secUserId = await resolveSecUserIdForSession(session, username);
}
const body = JSON.stringify({ username, secUserId });
const j = requireJson(
await fantikRequest(session, 'POST', '/api/v1/users/verification/nonce', body, { freshAuth: true }),
'bio verification code',
);
if (j.result === 'EMAIL_EXISTS') {
res.status(400).json({
error: 'This account already has a recovery email bound. Please reset your password via Email instead.',
});
return;
}
if (j.result === 'NOT_REGISTERED') {
res.status(400).json({
error: 'This TikTok account is not registered on FanTik yet.',
});
return;
}
if (typeof j.nonce !== 'string' || !j.nonce || typeof j.nonceToken !== 'string' || !j.nonceToken) {
res.status(400).json({
error: `Bio verification code is unavailable (${String(j.result || 'unknown status')}).`,
});
return;
}
session.pendingResetIdentity = { username, secUserId };
res.json({
result: j.result ?? null,
expiresAfter: j.expiresAfter ?? null,
nonce: j.nonce,
nonceToken: j.nonceToken,
secUserId,
});
} catch (err) {
res.status(400).json({ error: getErrorMessage(err) });
}
});
app.post('/api/fantik/verification/verify-bio', requireSession, async (req: AuthedRequest, res: Response) => {
try {
const session = req.fantikSession!;
const nonceToken = typeof req.body?.nonceToken === 'string' ? req.body.nonceToken.trim() : '';
if (!nonceToken) {
res.status(400).json({ error: 'Verification token is required' });
return;
}
const checkBody = JSON.stringify({ nonce_token: nonceToken });
const checked = await ttpRequest(session, '/api/verify_nonce', checkBody);
if (checked.json?.code === 'NONCE_NOT_FOUND' || checked.json?.result === 'UNVERIFIED') {
res.status(400).json({
error: 'Code not found in your TikTok bio. Save it, wait a few seconds, and try again.',
});
return;
}
if (checked.status >= 500 || checked.json?.error === 'internal-server-error') {
res.status(400).json({
error: 'Bio verification session expired or invalid. Generate a new code and try again.',
});
return;
}
if (checked.status < 200 || checked.status >= 300 || !checked.json || typeof checked.json.token !== 'string') {
const detail =
checked.json && typeof checked.json.error === 'string' ? `: ${checked.json.error}` : '';
res.status(400).json({ error: `Bio verification failed (HTTP ${checked.status})${detail}` });
return;
}
const submitBody = JSON.stringify({ verificationToken: checked.json.token });
const submitted = requireJson(
await fantikRequest(session, 'POST', '/api/v1/users/verification/submit', submitBody, { freshAuth: true }),
'bio verification',
);
if (submitted.result === 'INVALID' || submitted.result === 'EXPIRED') {
res.status(400).json({ error: 'Verification token is invalid or expired. Please request a new code.' });
return;
}
if (typeof submitted.userKey !== 'string' || typeof submitted.expirationKey !== 'string') {
res.status(400).json({ error: 'Reset credentials missing from server' });
return;
}

res.json({
verified: true,
userKey: submitted.userKey,
expirationKey: submitted.expirationKey,
});
} catch (err) {
res.status(400).json({ error: getErrorMessage(err) });
}
});
app.post('/api/fantik/passwords/forgot/request', requireSession, async (req: AuthedRequest, res: Response) => {
try {
const session = req.fantikSession!;
const secUserIdInput = typeof req.body?.secUserId === 'string' ? req.body.secUserId.trim() : '';
const usernameInput = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
const locale = typeof req.body?.locale === 'string' && req.body.locale.trim() ? req.body.locale.trim() : 'en';
let userEmail: string | null = sanitizeForgotPasswordEmail(req.body?.userEmail);
let secUserId = secUserIdInput;
if (!secUserId && usernameInput) {
secUserId = await resolveSecUserIdForSession(session, validateUsernameInput(usernameInput));
}
if (!secUserId) {
res.status(400).json({ error: 'Username or sec_user_id is required' });
return;
}
if (req.body?.useCheckedEmail === true && !userEmail) {
const checkedEmail = sanitizeForgotPasswordEmail(session.lastCheckedExists?.rawEmail);
if (
session.lastCheckedExists &&
session.lastCheckedExists.secUserId === secUserId &&
checkedEmail
) {
userEmail = checkedEmail;
} else if (session.headers.authorization1) {
const emailRes = await fantikRequest(session, 'GET', '/api/v1/users/email');
if (emailRes.status >= 200 && emailRes.status < 300 && emailRes.status !== 204 && emailRes.json) {
userEmail = sanitizeForgotPasswordEmail(emailRes.json.userEmail ?? emailRes.json.email);
}
}
}
const body = JSON.stringify({ userEmail, secUserId, locale });
const r = await fantikRequest(
session,
'POST',
'/api/v1/users/passwords/forgot/request',
body,
{ freshAuth: true },
);
if (r.status === 204) {
res.json({
userKeyAvailable: false,
expirationKeyAvailable: false,
rawNewPasswordAvailable: false,
userKey: null,
expirationKey: null,
});
return;
}
if (r.status >= 500 && r.json && typeof r.json.message === 'string') {
if (r.json.message.includes('is not active')) {
res.status(400).json({ error: 'This TikTok account is not registered or active on FanTik.' });
return;
}
if (r.json.message.includes('linked email')) {
res.status(400).json({ error: 'This account does not have a linked email. Use TikTok Bio Verification instead.' });
return;
}
}
const j = requireJson(r, 'password reset');
res.json({
userKeyAvailable: typeof j.userKey === 'string',
expirationKeyAvailable: typeof j.expirationKey === 'string',
rawNewPasswordAvailable: typeof j.rawNewPassword === 'string',
userKey: typeof j.userKey === 'string' ? j.userKey : null,
expirationKey: typeof j.expirationKey === 'string' ? j.expirationKey : null,
});
} catch (err) {
res.status(400).json({ error: getErrorMessage(err) });
}
});
app.post('/api/fantik/passwords/forgot/confirm', requireSession, async (req: AuthedRequest, res: Response) => {
try {
const session = req.fantikSession!;
const userKey = typeof req.body?.userKey === 'string' ? req.body.userKey.trim() : '';
const expirationKey = typeof req.body?.expirationKey === 'string' ? req.body.expirationKey.trim() : '';
const rawNewPassword = typeof req.body?.rawNewPassword === 'string' ? req.body.rawNewPassword : '';
if (!userKey || !expirationKey || !rawNewPassword) {
res.status(400).json({ error: 'Reset keys and new password are required' });
return;
}
const body = JSON.stringify({ userKey, expirationKey, rawNewPassword });
const r = await fantikRequest(session, 'POST', '/api/v1/users/passwords/forgot/confirm', body);
if (r.status >= 400 && (!r.json || r.status >= 500)) {
res.status(400).json({ error: 'Invalid or expired reset keys. Please restart password recovery.' });
return;
}
const j = requireJson(r, 'password reset');
if (typeof j.jwt !== 'string') {
res.status(400).json({ error: 'Reset session token missing' });
return;
}
session.headers.authorization1 = j.jwt;
if (!session.username && session.pendingResetIdentity) {
session.username = session.pendingResetIdentity.username;
session.secUserId = session.pendingResetIdentity.secUserId;
}
sessionManager.claimAccountSession(session.token, {
secUserId: session.secUserId,
username: session.username,
});
res.json({
ok: true,
session: sessionManager.toPublicInfo(session),
});
} catch (err) {
res.status(400).json({ error: getErrorMessage(err) });
}
});
app.get('/api/fantik/profile', requireSession, requireJwtSession, async (req: AuthedRequest, res: Response) => {
try {
const session = req.fantikSession!;
const accRes = await fantikRequest(session, 'GET', '/api/v1/account');
if (handleFantikAuthExpired(session, accRes.status, res)) return;
if (accRes.status < 200 || accRes.status >= 300 || !accRes.json) {
res.status(accRes.status >= 400 ? accRes.status : 502).json({
error: `Failed to load FanTik account (HTTP ${accRes.status})`,
});
return;
}
let secUserId =
session.secUserId?.trim() ||
(typeof accRes.json.sid === 'string' ? accRes.json.sid.trim() : '');
if (!secUserId && session.username) {
secUserId = await resolveSecUserIdForSession(session, session.username);
session.secUserId = secUserId;
}
let profile = null;
let profileError: string | null = null;
if (secUserId) {
try {
profile = await fetchUserTikTokProfile(session, secUserId, ttpRequest);
} catch (err) {
profileError = getErrorMessage(err);
}
}
let posts: Awaited<ReturnType<typeof fetchUserTikTokPosts>> = [];
if (secUserId) {
try {
posts = await fetchUserTikTokPosts(session, secUserId, ttpRequest);
} catch {
posts = [];
}
}
res.json({
account: accRes.json,
profile,
profileError,
posts,
});
} catch (err) {
res.status(502).json({ error: getErrorMessage(err) });
}
});
app.post('/api/fantik/media/resolve', requireSession, requireJwtSession, async (req: AuthedRequest, res: Response) => {
try {
const session = req.fantikSession!;
const url = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
if (!url) {
res.status(400).json({ error: 'TikTok URL is required' });
return;
}
const media = await resolveTikTokMediaViaTtp(session, url, ttpRequest);
res.json({ ok: true, media });
} catch (err) {
res.status(400).json({ error: getErrorMessage(err) });
}
});
const fetchUpstreamMediaBuffer = (targetUrl: string, hops = 0): Promise<{ buf: Buffer; contentType: string }> =>
new Promise((resolve, reject) => {
const upstream = https.get(
targetUrl,
{
headers: {
'user-agent': 'com.zhiliaoapp.musically/2023504020 (Linux; U; Android 13; en; V2117; Build/TP1A.220624.014; Cronet/TTNetVersion:4.2.137.79)',
referer: 'https://www.tiktok.com/',
},
rejectUnauthorized: false,
timeout: 15000,
},
(upstreamRes) => {
const code = upstreamRes.statusCode ?? 500;
if ((code === 301 || code === 302 || code === 307 || code === 308) && upstreamRes.headers.location && hops < 2) {
const nextUrl = new URL(upstreamRes.headers.location, targetUrl).toString();
upstreamRes.resume();
if (!isAllowedMediaProxyUrl(nextUrl)) {
reject(new Error('Disallowed redirect host'));
return;
}
resolve(fetchUpstreamMediaBuffer(nextUrl, hops + 1));
return;
}
if (code >= 400) {
upstreamRes.resume();
reject(new Error(`CDN returned HTTP ${code}`));
return;
}
const chunks: Buffer[] = [];
let total = 0;
upstreamRes.on('data', (c: Buffer) => {
total += c.length;
if (total <= 12 * 1024 * 1024) {
chunks.push(c);
}
});
upstreamRes.on('end', () => {
resolve({
buf: Buffer.concat(chunks),
contentType: String(upstreamRes.headers['content-type'] || 'application/octet-stream'),
});
});
},
);
upstream.on('error', reject);
upstream.on('timeout', () => upstream.destroy(new Error('Image CDN timeout')));
});
const isHeicBufferOrUrl = (buf: Buffer, contentType: string, rawUrl: string): boolean => {
const lowerType = contentType.toLowerCase();
const ftyp = buf.subarray(4, 12).toString('ascii');
return (
lowerType.includes('heic') ||
lowerType.includes('heif') ||
isHeicImageUrl(rawUrl) ||
ftyp.includes('ftypheic') ||
ftyp.includes('ftypmif1')
);
};
const convertHeicToJpeg = (buf: Buffer): Promise<Buffer> =>
new Promise((resolve, reject) => {
const child = spawn('ffmpeg', [
'-v',
'error',
'-y',
'-i',
'pipe:0',
'-frames:v',
'1',
'-f',
'image2pipe',
'-vcodec',
'mjpeg',
'-q:v',
'2',
'pipe:1',
]);
const stdoutChunks: Buffer[] = [];
const stderrChunks: Buffer[] = [];
let totalOut = 0;
let settled = false;
const timer = setTimeout(() => {
if (!settled) {
settled = true;
child.kill('SIGKILL');
reject(new Error('HEIC conversion timed out'));
}
}, 10000);
child.stdout.on('data', (chunk: Buffer) => {
totalOut += chunk.length;
if (totalOut <= 12 * 1024 * 1024) {
stdoutChunks.push(chunk);
}
});
child.stderr.on('data', (chunk: Buffer) => {
stderrChunks.push(chunk);
});
child.on('error', (err) => {
clearTimeout(timer);
if (!settled) {
settled = true;
reject(err);
}
});
child.on('close', (code) => {
clearTimeout(timer);
if (settled) return;
settled = true;
const outBuf = Buffer.concat(stdoutChunks);
if (code === 0 && outBuf.length > 0) {
resolve(outBuf);
} else {
const errText = Buffer.concat(stderrChunks).toString('utf8').trim();
reject(new Error(errText || `FFmpeg HEIC conversion failed with code ${code}`));
}
});
child.stdin.on('error', () => {
});
child.stdin.end(buf);
});
app.get('/api/fantik/media/download', requireSession, requireJwtSession, async (req: AuthedRequest, res: Response) => {
const rawInput = typeof req.query?.url === 'string' ? req.query.url.trim() : '';
const rawUrl = extractProxyTargetUrl(rawInput);
const rawName = typeof req.query?.filename === 'string' ? req.query.filename.trim() : 'tiktok_media';
if (!rawUrl || !isAllowedMediaProxyUrl(rawUrl)) {
res.status(400).json({ error: 'Invalid or disallowed TikTok CDN URL' });
return;
}
const safeFilename = rawName.replace(/[^a-zA-Z0-9._-]/g, '_') || 'tiktok_media';
if (isHeicImageUrl(rawUrl)) {
try {
const { buf, contentType } = await fetchUpstreamMediaBuffer(rawUrl);
if (isHeicBufferOrUrl(buf, contentType, rawUrl)) {
const jpegBuf = await convertHeicToJpeg(buf);
const jpegName = safeFilename.replace(/\.(webp|heic|heif)$/i, '.jpg');
res.setHeader('Content-Type', 'image/jpeg');
res.setHeader('Content-Disposition', `attachment; filename="${jpegName}"`);
res.setHeader('Content-Length', String(jpegBuf.length));
res.send(jpegBuf);
return;
}
res.setHeader('Content-Type', contentType);
res.setHeader('Content-Disposition', `attachment; filename="${safeFilename}"`);
res.setHeader('Content-Length', String(buf.length));
res.send(buf);
return;
} catch (err) {
if (!res.headersSent) {
res.status(502).json({ error: getErrorMessage(err) });
}
return;
}
}
const upstreamReq = https.get(
rawUrl,
{
headers: {
'user-agent': 'com.zhiliaoapp.musically/2023504020 (Linux; U; Android 13; en; V2117; Build/TP1A.220624.014; Cronet/TTNetVersion:4.2.137.79)',
referer: 'https://www.tiktok.com/',
},
rejectUnauthorized: false,
timeout: 20000,
},
(upstreamRes) => {
if ((upstreamRes.statusCode ?? 500) >= 400) {
res.status(upstreamRes.statusCode ?? 502).json({ error: `CDN returned HTTP ${upstreamRes.statusCode}` });
upstreamRes.resume();
return;
}
const contentType = upstreamRes.headers['content-type'] || 'application/octet-stream';
res.setHeader('Content-Type', contentType);
res.setHeader('Content-Disposition', `attachment; filename="${safeFilename}"`);
if (upstreamRes.headers['content-length']) {
res.setHeader('Content-Length', upstreamRes.headers['content-length']);
}
upstreamRes.pipe(res);
},
);
upstreamReq.on('error', (err) => {
if (!res.headersSent) {
res.status(502).json({ error: getErrorMessage(err) });
}
});
upstreamReq.on('timeout', () => {
upstreamReq.destroy(new Error('Media CDN download timeout'));
});
});
app.get('/api/fantik/media/image', requireSession, requireJwtSession, async (req: AuthedRequest, res: Response) => {
const rawUrl = typeof req.query?.url === 'string' ? req.query.url.trim() : '';
if (!rawUrl || !isAllowedMediaProxyUrl(rawUrl)) {
res.status(400).json({ error: 'Invalid or disallowed TikTok CDN URL' });
return;
}
try {
const { buf, contentType } = await fetchUpstreamMediaBuffer(rawUrl);
if (isHeicBufferOrUrl(buf, contentType, rawUrl)) {
const outBuf = await convertHeicToJpeg(buf);
res.setHeader('Content-Type', 'image/jpeg');
res.setHeader('Cache-Control', 'private, max-age=3600');
res.send(outBuf);
return;
}
res.setHeader('Content-Type', contentType);
res.setHeader('Cache-Control', 'private, max-age=3600');
res.send(buf);
} catch (err) {
if (!res.headersSent) {
res.status(502).json({ error: getErrorMessage(err) });
}
}
});
app.use('/api', (_req: Request, res: Response) => {
res.status(404).json({ error: 'API endpoint not found' });
});
const isProd = process.env.NODE_ENV === 'production';
if (!isProd) {
const { createServer: createViteServer } = await import('vite');
const vite = await createViteServer({
server: { middlewareMode: true },
appType: 'spa',
});
app.use(vite.middlewares);
} else {
const distDir = path.resolve(__dirname, 'dist');
app.use(express.static(distDir));
app.get('*', (_req, res) => {
const indexFile = path.join(distDir, 'index.html');
if (fs.existsSync(indexFile)) {
res.sendFile(indexFile);
} else {
res.status(404).send('Build output not found. Run npm run build.');
}
});
}
const port = Number(process.env.PORT) || 3000;
app.listen(port, '0.0.0.0', () => {
console.log(`FarmTik listening on http://0.0.0.0:${port}`);
});
}
//===============
createServer().catch((err) => {
console.error('Failed to start server:', err);
process.exit(1);
});
