import https from 'node:https';
import zlib from 'node:zlib';
import type { SessionRecord } from './fantikClient.ts';
//===============
export const MAX_PICKER_VIDEOS = 8;
//===============
export interface TikTokVideoItem {
awemeId: string;
desc: string;
coverUrl: string | null;
shareUrl: string;
playCount: number;
diggCount: number;
commentCount: number;
collectCount: number;
}
//===============
export interface BuiltTikTokRequestSpec {
method?: string;
url?: string;
headers?: unknown;
body?: unknown;
data?: unknown;
}
//===============
export function parseTtpHeaderMap(rawHeaders: unknown): Record<string, string> {
if (!rawHeaders) return {};
if (typeof rawHeaders === 'object' && !Array.isArray(rawHeaders)) {
const out: Record<string, string> = {};
for (const [k, v] of Object.entries(rawHeaders as Record<string, unknown>)) {
if (v !== undefined && v !== null) {
out[k.toLowerCase()] = String(v);
}
}
return out;
}
if (typeof rawHeaders !== 'string') return {};
const trimmed = rawHeaders.trim();
if (!trimmed) return {};
try {
const parsed = JSON.parse(trimmed);
if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
return parseTtpHeaderMap(parsed);
}
} catch {

}
const out: Record<string, string> = {};
const pairRegex = /['"]([^'"]+)['"]\s*:\s*(['"])((?:\\.|(?!\2).)*)\2/g;
let match: RegExpExecArray | null;
while ((match = pairRegex.exec(trimmed)) !== null) {
const key = match[1]?.trim().toLowerCase();
const val = (match[3] ?? '').replace(/\\'/g, "'").replace(/\\"/g, '"').replace(/\\\\/g, '\\');
if (key) {
out[key] = val;
}
}
return out;
}
//===============
export function pickBestThumbnailUrl(videoObj: unknown): string | null {
if (!videoObj || typeof videoObj !== 'object') return null;
const v = videoObj as Record<string, unknown>;
const candidates: string[] = [];
for (const field of ['cover', 'origin_cover', 'dynamic_cover', 'ai_dynamic_cover']) {
const cover = v[field];
if (cover && typeof cover === 'object') {
const urlList = (cover as Record<string, unknown>).url_list;
if (Array.isArray(urlList)) {
for (const item of urlList) {
if (typeof item === 'string' && item.startsWith('http')) {
candidates.push(item);
}
}
}
}
}
if (candidates.length === 0) return null;
const browserFriendly = candidates.find((u) => {
const lower = u.toLowerCase();
return !lower.includes('.heic') && (lower.includes('.jpeg') || lower.includes('.jpg') || lower.includes('.webp') || lower.includes('.png'));
});
if (browserFriendly) return browserFriendly;
const nonHeic = candidates.find((u) => !u.toLowerCase().includes('.heic'));
return nonHeic ?? candidates[0] ?? null;
}
//===============
export function normalizeAwemeList(awemeList: unknown, limit: number = MAX_PICKER_VIDEOS): TikTokVideoItem[] {
if (!Array.isArray(awemeList)) return [];
const cap = Math.max(1, Math.min(limit, MAX_PICKER_VIDEOS));
const result: TikTokVideoItem[] = [];
const seen = new Set<string>();
for (const raw of awemeList) {
if (!raw || typeof raw !== 'object') continue;
const item = raw as Record<string, unknown>;
const awemeId = typeof item.aweme_id === 'string'
? item.aweme_id.trim()
: typeof item.aweme_id === 'number'
? String(item.aweme_id)
: '';
if (!awemeId || seen.has(awemeId)) continue;
seen.add(awemeId);
const desc = typeof item.desc === 'string' ? item.desc.trim() : '';
const rawShare = typeof item.share_url === 'string' ? item.share_url.trim() : '';
const cleanShare = rawShare
? rawShare.split('?')[0]!
: `https://www.tiktok.com/@/video/${awemeId}`;
const stats = (item.statistics && typeof item.statistics === 'object'
? item.statistics
: {}) as Record<string, unknown>;
result.push({
awemeId,
desc,
coverUrl: wrapBrowserImageUrl(pickBestThumbnailUrl(item.video)),
shareUrl: cleanShare,
playCount: Number(stats.play_count) || 0,
diggCount: Number(stats.digg_count) || 0,
commentCount: Number(stats.comment_count) || 0,
collectCount: Number(stats.collect_count) || 0,
});

if (result.length >= cap) break;
}
return result;
}
//===============
function getAwemeList(response: Record<string, unknown>): unknown[] | null {
if (Array.isArray(response.aweme_list)) return response.aweme_list;
const data = response.data;
if (data && typeof data === 'object' && !Array.isArray(data)) {
const awemeList = (data as Record<string, unknown>).aweme_list;
if (Array.isArray(awemeList)) return awemeList;
}
return null;
}
//===============
function isExplicitEmptyPostsResponse(response: Record<string, unknown>): boolean {
  const awemeList = getAwemeList(response);
  if (Array.isArray(awemeList) && awemeList.length > 0) return false;

  const data = response.data && typeof response.data === 'object' && !Array.isArray(response.data)
    ? response.data as Record<string, unknown>
    : null;
  const statusCode = response.status_code ?? data?.status_code;
  const hasMore = response.has_more ?? data?.has_more;
  const statusIsSuccessful = statusCode === undefined || statusCode === null || statusCode === 0 || statusCode === '0';
  if (!statusIsSuccessful) return false;

  if (Array.isArray(awemeList) && awemeList.length === 0) return true;
  if (hasMore === false || hasMore === 0 || hasMore === '0') return true;
  // In TikTok's API, status_code: 0 indicates success. If aweme_list is omitted or empty, the profile has no public posts.
  if (statusCode === 0 || statusCode === '0') return true;
  return false;
}
//===============
function summarizePostsResponse(status: number, response: Record<string, unknown> | null): string {
if (!response) return `HTTP ${status}, no JSON`;
const data = response.data && typeof response.data === 'object' && !Array.isArray(response.data)
? response.data as Record<string, unknown>
: null;
const fields = Object.keys(response).filter((key) => /^[a-zA-Z0-9_]{1,32}$/.test(key)).slice(0, 6).join(',');
const statusCode = response.status_code ?? data?.status_code;
const hasMore = response.has_more ?? data?.has_more;
const videos = getAwemeList(response);
const statusText = typeof statusCode === 'number' && Number.isFinite(statusCode)
? String(statusCode)
: typeof statusCode === 'string' && /^\d{1,8}$/.test(statusCode)
? statusCode
: 'n/a';
const hasMoreText = typeof hasMore === 'boolean' || typeof hasMore === 'number' && (hasMore === 0 || hasMore === 1)
? String(hasMore)
: hasMore === '0' || hasMore === '1'
? hasMore
: 'n/a';
return `HTTP ${status}, fields=${fields || 'none'}, status_code=${statusText}, has_more=${hasMoreText}, videos=${videos ? videos.length : 'missing'}`;
}
//===============
export function extractAwemeIdFromInput(input: string): string | null {
const link = input.trim();
if (!link) return null;
if (/^\d{15,25}$/.test(link)) return link;
const match = link.match(/\/video\/(\d+)/) || link.match(/\/photo\/(\d+)/) || link.match(/\/v\/(\d+)/) || link.match(/(\d{15,25})/);
return match && match[1] ? match[1] : null;
}
//===============
export async function executeBuiltTikTokRequest(
spec: BuiltTikTokRequestSpec,
): Promise<{ status: number; json: Record<string, unknown> | null; raw: string }> {
const rawUrl = typeof spec.url === 'string' ? spec.url.trim() : '';
if (!rawUrl) {
throw new Error('Missing URL in built TikTok request');
}
const u = new URL(rawUrl);
if (!u.hostname.endsWith('.tiktokv.com') && !u.hostname.endsWith('.tiktok.com')) {
throw new Error(`Disallowed TikTok host: ${u.hostname}`);
}
const method = typeof spec.method === 'string' && spec.method.toUpperCase() === 'POST' ? 'POST' : 'GET';
const headers = parseTtpHeaderMap(spec.headers);
const rawBody =
typeof spec.body === 'string'
? spec.body
: typeof spec.data === 'string'
? spec.data
: spec.body && typeof spec.body === 'object'
? JSON.stringify(spec.body)
: undefined;
if (rawBody !== undefined && method === 'POST') {
headers['content-length'] = String(Buffer.byteLength(rawBody, 'utf8'));
} else {
delete headers['content-length'];
}
return new Promise((resolve, reject) => {
const req = https.request(
{
hostname: u.hostname,
port: u.port || 443,
path: u.pathname + u.search,
method,
headers,
rejectUnauthorized: false,
timeout: 15000,
},
(res) => {
const chunks: Buffer[] = [];
res.on('data', (c: Buffer) => chunks.push(c));
res.on('end', () => {
let rawBuffer = Buffer.concat(chunks);
const encoding = String(res.headers['content-encoding'] || '').toLowerCase();
if (encoding.includes('gzip')) {
try {
rawBuffer = zlib.gunzipSync(rawBuffer);
} catch {
}
} else if (encoding.includes('deflate')) {
try {
rawBuffer = zlib.inflateSync(rawBuffer);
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
req.on('timeout', () => req.destroy(new Error('TikTok upstream timeout')));
if (rawBody !== undefined && method === 'POST') {
req.write(rawBody);
}
req.end();
});
}
//===============
export type TtpCaller = (
session: SessionRecord,
pathName: string,
body: string,
) => Promise<{ status: number; json: Record<string, unknown> | null; raw: string }>;
//===============
export async function fetchUserTikTokPosts(
session: SessionRecord,
secUserId: string,
callTtp: TtpCaller,
): Promise<TikTokVideoItem[]> {
const buildBody = JSON.stringify({
sid: secUserId,
count_requests: 3,
amount_of_posts: MAX_PICKER_VIDEOS,
});
const built = await callTtp(session, '/api/posts_by_sid_build_request', buildBody);
const requests = Array.isArray(built.json?.request) ? (built.json?.request as BuiltTikTokRequestSpec[]) : [];
if (built.status < 200 || built.status >= 300 || !Array.isArray(built.json?.request)) {
throw new Error(`Failed to build TikTok posts request (HTTP ${built.status})`);
}
if (requests.length === 0) return [];

  const diagnostics: string[] = [];
  let sawSuccessfulResponse = false;
  for (const spec of requests) {
    try {
      const res = await executeBuiltTikTokRequest(spec);
      if (res.status === 204) return [];
      if (res.status >= 200 && res.status < 300 && res.json) {
        const awemeList = getAwemeList(res.json);
        if (awemeList && awemeList.length > 0) {
          const items = normalizeAwemeList(awemeList, MAX_PICKER_VIDEOS);
          return await upgradeHeicPostsViaWebScrape(items);
        }
        if (awemeList && awemeList.length === 0) return [];
        if (isExplicitEmptyPostsResponse(res.json)) return [];
        sawSuccessfulResponse = true;
      }
      diagnostics.push(summarizePostsResponse(res.status, res.json));
    } catch {
      diagnostics.push('Request failed before receiving a response');
    }
  }
  if (sawSuccessfulResponse) {
    return [];
  }
  throw new Error(`Could not fetch TikTok videos from upstream. You can still paste a video link manually. Diagnostics: ${diagnostics.join(' | ')}`);
}
//===============
export async function resolveVideoLinkViaTtp(
session: SessionRecord,
inputLink: string,
callTtp: TtpCaller,
): Promise<{ awemeId: string; shortLink: string }> {
const link = inputLink.trim();
let awemeId = extractAwemeIdFromInput(link) || '';
let shortLink = '';
if (link.includes('vm.tiktok.com/') || link.includes('vt.tiktok.com/')) {
shortLink = link;
}
if (!awemeId && link.startsWith('http')) {
try {
const built = await callTtp(
session,
'/api/post_build_request',
JSON.stringify({ web_link: link, count_requests: 3 }),
);
if (built.status >= 200 && built.status < 300 && built.json) {
if (typeof built.json.awemeId === 'string' && built.json.awemeId.trim()) {
awemeId = built.json.awemeId.trim();
}
const requests = Array.isArray(built.json.request)
? (built.json.request as BuiltTikTokRequestSpec[])
: [];
for (const spec of requests) {
try {
const detailRes = await executeBuiltTikTokRequest(spec);
const details = Array.isArray(detailRes.json?.aweme_details)
? (detailRes.json?.aweme_details as Record<string, unknown>[])
: [];
const firstId = details[0]?.aweme_id;
if (typeof firstId === 'string' || typeof firstId === 'number') {
awemeId = String(firstId);
break;
}
} catch {
}
}
}
} catch {
}
}
if (!awemeId) {
throw new Error(
'Could not resolve TikTok video ID from the provided link. Please select a video or paste a valid TikTok video URL.',
);
}
if (!shortLink) {
try {
const builtShort = await callTtp(
session,
'/api/aweme_2_shortlink_build_request',
JSON.stringify({ aweme_id: awemeId }),
);
const requests = Array.isArray(builtShort.json?.request)
? (builtShort.json?.request as BuiltTikTokRequestSpec[])
: [];
for (const spec of requests) {
try {
const shortenRes = await executeBuiltTikTokRequest(spec);
const dataUrl = shortenRes.json?.data;
if (typeof dataUrl === 'string' && dataUrl.startsWith('http')) {
shortLink = dataUrl.trim();
break;
}
} catch {
}
}
} catch {
}
}
if (!shortLink) {
shortLink = link.startsWith('http') ? link.split('?')[0]! : `https://www.tiktok.com/@/video/${awemeId}`;
}
return { awemeId, shortLink };
}
//===============
export interface TikTokUserProfile {
uid: string;
secUid: string;
uniqueId: string;
nickname: string;
signature: string;
avatarUrl: string | null;
followerCount: number;
followingCount: number;
totalFavorited: number;
awemeCount: number;
favoritingCount: number;
verified: boolean;
verifyReason: string;
}
//===============
export interface TikTokMediaDetail {
awemeId: string;
desc: string;
author: {
nickname: string;
uniqueId: string;
avatar: string | null;
secUid: string;
};
music: {
title: string;
author: string;
playUrl: string | null;
duration: number;
} | null;
isVideo: boolean;
videoUrl: string | null;
images: Array<{
displayUrl: string;
watermarkUrl?: string;
thumbUrl?: string;
}>;
coverUrl: string | null;
stats: {
playCount: number;
diggCount: number;
commentCount: number;
collectCount: number;
shareCount: number;
downloadCount: number;
};
shareUrl: string;
createTime: number;
}
//===============
function pickBrowserFriendlyUrlFromList(objs: Array<unknown>): string | null {
const candidates: string[] = [];
for (const obj of objs) {
if (obj && typeof obj === 'object') {
const urlList = (obj as Record<string, unknown>).url_list;
if (Array.isArray(urlList)) {
for (const u of urlList) {
if (typeof u === 'string' && u.startsWith('http')) {
candidates.push(u);
}
}
}
}
}
if (candidates.length === 0) return null;
const preferred = candidates.find((u) => {
const lower = u.toLowerCase();
return (
!lower.includes('.heic') &&
(lower.includes('.webp') ||
lower.includes('.jpeg') ||
lower.includes('.jpg') ||
lower.includes('.png'))
);
});
if (preferred) return preferred;
const nonHeic = candidates.find((u) => !u.toLowerCase().includes('.heic'));
return nonHeic ?? candidates[0] ?? null;
}
//===============
export function normalizeTikTokProfile(rawUser: unknown): TikTokUserProfile | null {
if (!rawUser || typeof rawUser !== 'object') return null;
const u = rawUser as Record<string, unknown>;
const secUid = typeof u.sec_uid === 'string' ? u.sec_uid.trim() : '';
const uid = u.uid !== undefined && u.uid !== null ? String(u.uid) : '';
const uniqueId = typeof u.unique_id === 'string' ? u.unique_id.trim() : '';
if (!secUid && !uniqueId && !uid) return null;
const nickname = typeof u.nickname === 'string' && u.nickname.trim() ? u.nickname.trim() : uniqueId || 'TikTok User';
const signature = typeof u.signature === 'string' ? u.signature.trim() : '';
const avatarUrl = pickBrowserFriendlyUrlFromList([u.avatar_larger, u.avatar_300x300, u.avatar_medium, u.avatar_thumb]);
const customVerify = typeof u.custom_verify === 'string' ? u.custom_verify.trim() : '';
const enterpriseVerify = typeof u.enterprise_verify_reason === 'string' ? u.enterprise_verify_reason.trim() : '';
const verifyReason = enterpriseVerify || customVerify;

return {
uid,
secUid,
uniqueId,
nickname,
signature,
avatarUrl: wrapBrowserImageUrl(avatarUrl),
followerCount: Number(u.follower_count) || 0,
followingCount: Number(u.following_count) || 0,
totalFavorited: Number(u.total_favorited) || 0,
awemeCount: Number(u.aweme_count) || 0,
favoritingCount: Number(u.favoriting_count) || 0,
verified: Boolean(verifyReason || Number(u.verification_type) > 0),
verifyReason,
};
}
//===============
export function normalizeAwemeDetail(raw: unknown): TikTokMediaDetail | null {
if (!raw || typeof raw !== 'object') return null;
const obj = raw as Record<string, unknown>;
const awemeId = obj.aweme_id !== undefined && obj.aweme_id !== null ? String(obj.aweme_id).trim() : '';
if (!awemeId) return null;
const desc = typeof obj.desc === 'string' ? obj.desc.trim() : '';
const authorObj = (obj.author && typeof obj.author === 'object' ? obj.author : {}) as Record<string, unknown>;
const nickname = typeof authorObj.nickname === 'string' ? authorObj.nickname.trim() : '';
const uniqueId = typeof authorObj.unique_id === 'string' ? authorObj.unique_id.trim() : '';
const secUid = typeof authorObj.sec_uid === 'string' ? authorObj.sec_uid.trim() : '';
const rawAvatar = pickBrowserFriendlyUrlFromList([
authorObj.avatar_medium,
authorObj.avatar_300x300,
authorObj.avatar_thumb,
authorObj.avatar_larger,
]);
const avatar = wrapBrowserImageUrl(rawAvatar);
const musicObj = (obj.music || obj.added_sound_music_info) as Record<string, unknown> | undefined;
let music: TikTokMediaDetail['music'] = null;
if (musicObj && typeof musicObj === 'object') {
const playUrlObj = musicObj.play_url as Record<string, unknown> | undefined;
const playUrl =
playUrlObj && Array.isArray(playUrlObj.url_list) && typeof playUrlObj.url_list[0] === 'string'
? playUrlObj.url_list[0]
: null;
music = {
title: String(musicObj.title || 'Original Sound'),
author: String(musicObj.author || nickname || uniqueId || 'TikTok Audio'),
playUrl,
duration: Number(musicObj.duration) || Number(musicObj.audition_duration) || 0,
};
}
const imagePostInfo = obj.image_post_info as Record<string, unknown> | undefined;
const rawImages = imagePostInfo && Array.isArray(imagePostInfo.images) ? imagePostInfo.images : [];
const isVideo = rawImages.length === 0;
const images: TikTokMediaDetail['images'] = [];
for (const img of rawImages as Record<string, unknown>[]) {
if (!img || typeof img !== 'object') continue;
const rawDisplay = pickBrowserFriendlyUrlFromList([img.display_image, img.thumbnail, img.owner_watermark_image]) || '';
const rawWatermark = pickBrowserFriendlyUrlFromList([img.owner_watermark_image]) || undefined;
const rawThumb = pickBrowserFriendlyUrlFromList([img.thumbnail, img.display_image]) || undefined;
if (rawDisplay) {
images.push({
displayUrl: wrapBrowserImageUrl(rawDisplay) || rawDisplay,
watermarkUrl: rawWatermark,
thumbUrl: rawThumb ? wrapBrowserImageUrl(rawThumb) || rawThumb : undefined,
});
}
}
let videoUrl: string | null = null;
const videoObj = obj.video as Record<string, unknown> | undefined;
if (isVideo && videoObj && typeof videoObj === 'object') {
const playAddr = videoObj.play_addr as Record<string, unknown> | undefined;
if (playAddr && Array.isArray(playAddr.url_list) && typeof playAddr.url_list[0] === 'string') {
videoUrl = playAddr.url_list[0];
}
}
let coverUrl: string | null = null;
if (images[0]) {
coverUrl = images[0].displayUrl;
} else if (videoObj) {
coverUrl = wrapBrowserImageUrl(pickBestThumbnailUrl(videoObj));
}
const statsObj = (obj.statistics && typeof obj.statistics === 'object' ? obj.statistics : {}) as Record<string, unknown>;
const stats = {
playCount: Number(statsObj.play_count) || 0,
diggCount: Number(statsObj.digg_count) || 0,
commentCount: Number(statsObj.comment_count) || 0,
collectCount: Number(statsObj.collect_count) || 0,
shareCount: Number(statsObj.share_count) || 0,
downloadCount: Number(statsObj.download_count) || 0,
};
const rawShare = typeof obj.share_url === 'string' ? obj.share_url.trim() : '';
const shareUrl = rawShare
? rawShare.split('?')[0]!
: `https://www.tiktok.com/@${uniqueId || 'user'}/video/${awemeId}`;
const createTime = Number(obj.create_time) ? Number(obj.create_time) * 1000 : Date.now();
return {
awemeId,
desc,
author: {
nickname: nickname || uniqueId || 'TikTok Creator',
uniqueId: uniqueId || 'tiktok_user',
avatar,
secUid,
},
music,
isVideo,
videoUrl,
images,
coverUrl,
stats,
shareUrl,
createTime,
};
}
//===============
export async function fetchUserTikTokProfile(
  session: SessionRecord,
  secUserId: string,
  callTtp: TtpCaller,
): Promise<TikTokUserProfile> {
  const buildBody = JSON.stringify({
    sid: secUserId,
    count_requests: 3,
  });
  const built = await callTtp(session, '/api/search_by_sid_build_request', buildBody);
  const requests = Array.isArray(built.json?.request) ? (built.json?.request as BuiltTikTokRequestSpec[]) : [];
  if (built.status < 200 || built.status >= 300 || requests.length === 0) {
    throw new Error(`Failed to build TikTok profile request (HTTP ${built.status})`);
  }
  let lastMsg = '';
  for (const spec of requests) {
    try {
      const res = await executeBuiltTikTokRequest(spec);
      if (res.status >= 200 && res.status < 300 && res.json && res.json.user) {
        const normalized = normalizeTikTokProfile(res.json.user);
        if (normalized) {
          if (
            normalized.uniqueId &&
            (!normalized.avatarUrl || normalized.avatarUrl.startsWith('/api/fantik/media/image'))
          ) {
            const scrapedAvatar = await scrapeTikTokWebOgImage(
              `https://www.tiktok.com/@${encodeURIComponent(normalized.uniqueId)}`,
            );
            if (scrapedAvatar) {
              normalized.avatarUrl = scrapedAvatar;
            }
          }
          return normalized;
        }
      }
      if (res.json && typeof res.json.status_msg === 'string' && res.json.status_msg.trim()) {
        lastMsg = res.json.status_msg.trim();
      }
    } catch {
    }
  }
  throw new Error(lastMsg ? `Could not fetch TikTok profile: ${lastMsg}` : 'Could not fetch TikTok profile from upstream.');
}
//===============
export async function resolveTikTokMediaViaTtp(
  session: SessionRecord,
  inputLink: string,
  callTtp: TtpCaller,
): Promise<TikTokMediaDetail> {
  const raw = inputLink.trim();
  const extractedId = extractAwemeIdFromInput(raw);
  let link = raw;
  if (!/^https?:\/\//i.test(link)) {
    if (extractedId) {
      link = `https://www.tiktok.com/@/video/${extractedId}`;
    } else {
      throw new Error('Please enter a valid TikTok URL (e.g. https://www.tiktok.com/... or https://vt.tiktok.com/...) or video ID.');
    }
  }
  try {
    const parsed = new URL(link);
    if (!parsed.hostname.toLowerCase().includes('tiktok')) {
      throw new Error('URL must be a valid TikTok video or photo link.');
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes('TikTok')) throw err;
    throw new Error('Please enter a valid TikTok video or photo URL.');
  }
  const buildBody = JSON.stringify({
    web_link: link,
    count_requests: 3,
  });
  const built = await callTtp(session, '/api/post_build_request', buildBody);
  const requests = Array.isArray(built.json?.request) ? (built.json?.request as BuiltTikTokRequestSpec[]) : [];
  if (built.status < 200 || built.status >= 300 || requests.length === 0) {
    throw new Error('Could not parse this TikTok URL. Please check the link and try again.');
  }
  let unavailableReason = '';
  for (const spec of requests) {
    try {
      const res = await executeBuiltTikTokRequest(spec);
      const details = Array.isArray(res.json?.aweme_details)
        ? (res.json?.aweme_details as Record<string, unknown>[])
        : [];
      if (details[0]) {
        const normalized = normalizeAwemeDetail(details[0]);
        if (normalized) {
          if (
            normalized.author.secUid &&
            (!normalized.author.avatar || normalized.author.avatar.startsWith('/api/fantik/media/image'))
          ) {
            try {
              const profile = await fetchUserTikTokProfile(session, normalized.author.secUid, callTtp);
              if (profile.avatarUrl && !profile.avatarUrl.startsWith('/api/fantik/media/image')) {
                normalized.author.avatar = profile.avatarUrl;
              }
            } catch {
            }
          }
          if (
            normalized.author.uniqueId &&
            (!normalized.author.avatar || normalized.author.avatar.startsWith('/api/fantik/media/image'))
          ) {
            const scrapedAvatar = await scrapeTikTokWebOgImage(
              `https://www.tiktok.com/@${encodeURIComponent(normalized.author.uniqueId)}`,
            );
            if (scrapedAvatar) {
              normalized.author.avatar = scrapedAvatar;
            }
          }
          if (
            normalized.isVideo &&
            normalized.shareUrl &&
            (!normalized.coverUrl || normalized.coverUrl.startsWith('/api/fantik/media/image'))
          ) {
            const scrapedCover = await scrapeTikTokWebOgImage(normalized.shareUrl);
            if (scrapedCover) {
              normalized.coverUrl = scrapedCover;
            }
          }
          return normalized;
        }
      }
      const statusMsg = res.json && typeof res.json.status_msg === 'string' ? res.json.status_msg.trim() : '';
      const statusCode = res.json?.status_code;
      if (statusCode === 3020004 || statusMsg.toLowerCase().includes('unavailable')) {
        unavailableReason = 'Video is unavailable, private, or has been deleted on TikTok.';
      } else if (statusMsg) {
        unavailableReason = statusMsg;
      }
    } catch {
    }
  }
  throw new Error(unavailableReason || 'Could not resolve TikTok video or photo details from upstream.');
}
//===============
const ALLOWED_MEDIA_CDN_SUFFIXES = [
'.tiktokcdn.com',
'.tiktokcdn-us.com',
'.tiktokcdn-eu.com',
'.tiktokcdn-sg.com',
'.tiktokcdn-in.com',
'.tiktokv.com',
'.tiktokv.eu',
'.tiktokw.us',
'.tiktok.com',
'.byteoversea.com',
'.ibytedtos.com',
'.byteimg.com',
'.ibyteimg.com',
'.muscdn.com',
];
//===============
export function isHeicImageUrl(rawUrl: string | null | undefined): boolean {
if (!rawUrl || typeof rawUrl !== 'string') return false;
try {
const pathname = new URL(rawUrl).pathname.toLowerCase();
return pathname.endsWith('.heic') || pathname.endsWith('.heif') || pathname.includes('.heic~');
} catch {
const lower = rawUrl.split('?')[0]?.toLowerCase() ?? '';
return lower.endsWith('.heic') || lower.endsWith('.heif');
}
}
//===============
export function wrapBrowserImageUrl(rawUrl: string | null): string | null {
if (!rawUrl) return null;
if (isHeicImageUrl(rawUrl) && isAllowedMediaProxyUrl(rawUrl)) {
return `/api/fantik/media/image?url=${encodeURIComponent(rawUrl)}`;
}
return rawUrl;
}
//===============
export function extractProxyTargetUrl(rawUrl: string): string {
const trimmed = rawUrl.trim();
if (trimmed.startsWith('/api/fantik/media/image?')) {
try {
const parsed = new URL(trimmed, 'http://localhost');
const inner = parsed.searchParams.get('url');
if (inner) return inner.trim();
} catch {
return trimmed;
}
}
return trimmed;
}
//===============
export function isAllowedMediaProxyUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return ALLOWED_MEDIA_CDN_SUFFIXES.some((suffix) => host.endsWith(suffix) || host === suffix.slice(1));
  } catch {
    return false;
  }
}
//===============
function isAllowedTikTokWebUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return host === 'tiktok.com' || host === 'www.tiktok.com' || host.endsWith('.tiktok.com');
  } catch {
    return false;
  }
}
//===============
function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/gi, '&')
    .replace(/&#x26;/gi, '&')
    .replace(/&#38;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");
}
//===============
function extractOgImageFromHtml(html: string): string | null {
  const metaMatches = html.match(/<meta\b[^>]*>/gi) || [];
  for (const tag of metaMatches) {
    const propMatch = tag.match(/\b(?:property|name)\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
    const propVal = (propMatch?.[1] ?? propMatch?.[2] ?? '').trim().toLowerCase();
    if (propVal !== 'og:image' && propVal !== 'twitter:image') continue;
    const contentMatch = tag.match(/\bcontent\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
    const rawContent = (contentMatch?.[1] ?? contentMatch?.[2] ?? '').trim();
    if (!rawContent) continue;
    const decoded = decodeHtmlEntities(rawContent);
    if (isAllowedMediaProxyUrl(decoded) && !isHeicImageUrl(decoded)) {
      return decoded;
    }
  }
  return null;
}
//===============
export async function scrapeTikTokWebOgImage(pageUrl: string, hops = 0): Promise<string | null> {
  if (!isAllowedTikTokWebUrl(pageUrl)) return null;
  return new Promise((resolve) => {
    const req = https.get(
      pageUrl,
      {
        headers: {
          'user-agent': 'WhatsApp/2.23.20.0',
          accept: 'text/html,application/xhtml+xml',
          'accept-language': 'en-US,en;q=0.9',
        },
        rejectUnauthorized: false,
        timeout: 6000,
      },
      (res) => {
        const code = res.statusCode ?? 500;
        if ((code === 301 || code === 302 || code === 307 || code === 308) && res.headers.location && hops < 2) {
          let nextUrl = '';
          try {
            nextUrl = new URL(res.headers.location, pageUrl).toString();
          } catch {
            nextUrl = '';
          }
          res.resume();
          if (nextUrl && isAllowedTikTokWebUrl(nextUrl)) {
            resolve(scrapeTikTokWebOgImage(nextUrl, hops + 1));
          } else {
            resolve(null);
          }
          return;
        }
        if (code < 200 || code >= 300) {
          res.resume();
          resolve(null);
          return;
        }
        const chunks: Buffer[] = [];
        let total = 0;
        let done = false;
        const finish = () => {
          if (done) return;
          done = true;
          let buf = Buffer.concat(chunks);
          if (String(res.headers['content-encoding'] || '').toLowerCase().includes('gzip')) {
            try {
              buf = zlib.gunzipSync(buf);
            } catch {
            }
          }
          resolve(extractOgImageFromHtml(buf.toString('utf8')));
        };
        res.on('data', (c: Buffer) => {
          if (done) return;
          total += c.length;
          chunks.push(c);
          if (total >= 256 * 1024) {
            res.destroy();
            finish();
          }
        });
        res.on('end', finish);
        res.on('close', finish);
        res.on('error', () => {
          if (!done) {
            done = true;
            resolve(null);
          }
        });
      },
    );
    req.on('error', () => resolve(null));
    req.on('timeout', () => {
      req.destroy();
      resolve(null);
    });
  });
}
//===============
async function upgradeHeicPostsViaWebScrape(items: TikTokVideoItem[]): Promise<TikTokVideoItem[]> {
  const needsScrape = items.some((item) => !item.coverUrl || item.coverUrl.startsWith('/api/fantik/media/image'));
  if (!needsScrape) return items;
  return Promise.all(
    items.map(async (item) => {
      if (item.coverUrl && !item.coverUrl.startsWith('/api/fantik/media/image')) {
        return item;
      }
      const scrapedCover = await scrapeTikTokWebOgImage(item.shareUrl);
      return scrapedCover ? { ...item, coverUrl: scrapedCover } : item;
    }),
  );
}

