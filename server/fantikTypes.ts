export interface FantikHeaders {
'user-agent': string;
androidid: string;
'content-type': string;
device_type_id: string;
package_name: string;
'x-sid': string;
authorization1?: string;
authorization?: string;
}
//===============
export interface SessionInfo {
authenticated: boolean;
username: string | null;
secUserId: string | null;
hasJwt: boolean;
jwt: string | null;
headers: FantikHeaders;
}
//===============
export function maskEmail(value: unknown): string {
if (typeof value !== 'string' || !value) return '-';
const trimmed = value.trim();
if (!trimmed) return '-';
if (trimmed.includes('*')) return trimmed;
const at = trimmed.indexOf('@');
if (at < 2) return '<available>';
return trimmed.slice(0, 2) + '***' + trimmed.slice(at);
}
//===============
export function sanitizeForgotPasswordEmail(email: unknown): string | null {
if (typeof email !== 'string') return null;
const trimmed = email.trim();
if (!trimmed || trimmed.includes('*')) return null;
return trimmed;
}
//===============
export function freshSid(now: number = Date.now(), randomFraction: number = Math.random()): string {
const suffix = Math.floor(randomFraction * 1e9)
.toString()
.padStart(9, '0');
return `${now}.${suffix}`;
}
//===============
export function createDefaultHeaders(sid: string = freshSid()): FantikHeaders {
return {
'user-agent': 'Dart/3.13.5;com.tikboost.fantik/1.15.10(609)/android-1',
androidid: '900830ae006b9553',
'content-type': 'application/json',
device_type_id: '1',
package_name: 'com.tikboost.fantik',
'x-sid': sid,
};
}
//===============
export function validateUsernameInput(username: unknown): string {
if (typeof username !== 'string') {
throw new Error('Username must be text');
}
const cleaned = username.trim().replace(/^@+/, '');
if (!cleaned) {
throw new Error('TikTok username is required');
}
if (cleaned.length > 64 || /\s/.test(cleaned)) {
throw new Error('Invalid username format');
}
return cleaned;
}

