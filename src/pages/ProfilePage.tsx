import { useState } from "react";
import { ArrowUpRight, Download, ExternalLink, Sparkles, RefreshCw, Film, User } from "lucide-react";
import { PageHero } from "../lib/shared";
import { extractBoundEmail, formatFantikEnumStatus } from "../lib/utils";
import type { SessionInfo, AccountInfo, TikTokUserProfile, TikTokVideoItem, EmailStatusResult } from "../lib/types";
//===============
interface ProfileViewProps {
session: SessionInfo;
account: AccountInfo | null;
profile: TikTokUserProfile | null;
posts: TikTokVideoItem[];
emailStatus: EmailStatusResult | null;
loading: boolean;
error: string | null;
onRefresh: () => void;
onDownloadPost: (url: string) => void;
onBoostPost: (url: string) => void;
onBoostAccount: () => void;
onOpenFarm: () => void;
onOpenSecurity: () => void;
}
//===============
function formatCompactNumber(num: number): string {
if (!num)
return '0';
if (num >= 1000000)
return `${(num / 1000000).toFixed(1)}M`;
if (num >= 1000)
return `${(num / 1000).toFixed(1)}K`;
return num.toLocaleString();
}
//===============
export function ProfileView({ session, account, profile, posts, emailStatus, loading, error, onRefresh, onDownloadPost, onBoostPost, onBoostAccount, onOpenFarm, onOpenSecurity, }: ProfileViewProps) {
const [avatarFailed, setAvatarFailed] = useState(false);
const displayHandle = profile?.uniqueId || session.username || 'tiktok_user';
const displayName = profile?.nickname || displayHandle;
const boundEmail = emailStatus?.bound ? extractBoundEmail(emailStatus.data) : null;
return (<div className="space-y-6">
<PageHero kicker="Account Profile" title={loading && !profile ? 'Loading Profile...' : displayName} avatar={profile?.avatarUrl && !avatarFailed ? (<img src={profile.avatarUrl} alt={displayName} referrerPolicy="no-referrer" onError={() => setAvatarFailed(true)} className="h-14 w-14 rounded-full border border-neutral-700 bg-neutral-900 object-cover" />) : (<div className="flex h-14 w-14 items-center justify-center rounded-full border border-neutral-700 bg-neutral-900 text-lg font-bold text-white">
{displayName.charAt(0).toUpperCase() || <User className="h-6 w-6" />}
</div>)} metaLine={<div className="flex flex-wrap items-center gap-2 font-mono">
<span>@{displayHandle}</span>
{profile?.verified && (<>
<span aria-hidden="true">·</span>
<span>Verified Account</span>
</>)}
</div>} subtitle={profile?.signature ||
'Synchronized TikTok creator identity linked with your FanTik wallet, orders, and downloader.'} alert={error} actions={<>
<button type="button" onClick={onBoostAccount} className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-neutral-700 bg-neutral-900 px-3.5 py-2 text-xs font-bold text-white transition-colors hover:bg-neutral-800">
<Sparkles className="h-3.5 w-3.5" />
Boost Followers
</button>
<button type="button" onClick={onRefresh} disabled={loading} className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-white px-3.5 py-2 text-xs font-bold text-neutral-950 transition-colors hover:bg-neutral-200 disabled:opacity-50">
<RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
Refresh
</button>
</>} metrics={[
{
label: 'Followers',
value: loading && !profile ? '...' : formatCompactNumber(profile?.followerCount ?? 0),
},
{
label: 'Following',
value: loading && !profile ? '...' : formatCompactNumber(profile?.followingCount ?? 0),
},
{
label: 'Total Likes',
value: loading && !profile ? '...' : formatCompactNumber(profile?.totalFavorited ?? 0),
},
{
label: 'Posts',
value: loading && !profile ? '...' : formatCompactNumber(profile?.awemeCount ?? 0),
},
]} />
<section className="rounded-lg border border-neutral-200 bg-white p-6 space-y-5">
<div className="flex flex-wrap items-center justify-between gap-2">
<div>
<h2 className="font-display text-base font-bold uppercase tracking-wide text-neutral-950">
Connected FanTik Account
</h2>
<p className="text-xs text-neutral-500">
Synced wallet, account state, and recovery email across all console tools
</p>
</div>
<span className="ml-auto shrink-0 self-start font-mono text-xs font-bold text-neutral-950">
{formatFantikEnumStatus(account?.status, 'Active')}
</span>
</div>
<div className="bubble-summary grid grid-cols-1 divide-y divide-neutral-200 border-y border-neutral-200 sm:grid-cols-3 sm:divide-y-0 sm:divide-x">
<div className="px-4 py-3 sm:px-4">
<p className="text-xs font-medium text-neutral-500">Deposit Balance</p>
<p className="mt-1 font-mono text-base font-bold text-neutral-950 tabular-nums">
{loading && !account ? '...' : String(account?.amountUserDeposit ?? '0')} coins
</p>
</div>
<div className="px-4 py-3 sm:px-4">
<p className="text-xs font-medium text-neutral-500">Gift Coins</p>
<p className="mt-1 font-mono text-base font-bold text-neutral-950 tabular-nums">
{loading && !account ? '...' : String(account?.giftCoinsCount ?? '0')} coins
</p>
</div>
<div className="min-w-0 px-4 py-3 sm:px-4">
<p className="text-xs font-medium text-neutral-500">Recovery Email</p>
<p className="mt-1 font-mono text-xs font-bold text-neutral-950 truncate">
{boundEmail || 'Not Bound'}
</p>
</div>
</div>
<div className="flex flex-wrap items-center gap-2">
<button type="button" onClick={onOpenFarm} className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-neutral-950 px-3.5 py-2 text-xs font-bold text-white hover:bg-neutral-800">
<span>Open Farm</span>
<ArrowUpRight className="h-3.5 w-3.5" />
</button>
<button type="button" onClick={onOpenSecurity} className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-neutral-300 bg-white px-3.5 py-2 text-xs font-bold text-neutral-900 hover:bg-neutral-100">
<span>Manage Security</span>
<ArrowUpRight className="h-3.5 w-3.5" />
</button>
</div>
</section>
<section className="rounded-lg border border-neutral-200 bg-white overflow-hidden">
<div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 px-6 py-4">
<div className="flex flex-wrap items-center gap-2 text-xs text-neutral-600">
<h2 className="font-display text-base font-bold uppercase tracking-wide text-neutral-950">
Recent Posts · @{displayHandle}
</h2>
<span aria-hidden="true">·</span>
<span className="font-mono tabular-nums">{posts.length} posts</span>
</div>
</div>
<div className="p-5 sm:p-6">
{loading && !posts.length ? (<p className="text-xs font-semibold text-neutral-500">Loading TikTok posts...</p>) : !posts.length ? (<div className="rounded-md border border-dashed border-neutral-300 bg-neutral-50 p-8 text-center">
<Film className="mx-auto mb-2 h-7 w-7 text-neutral-400" />
<p className="text-xs font-bold text-neutral-950">No posts available</p>
<p className="mt-0.5 text-xs text-neutral-500">
This account has no public videos or posts could not be loaded.
</p>
</div>) : (<div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-7">
{posts.map((post) => (<div key={post.awemeId} className="flex flex-col overflow-hidden rounded-md border border-neutral-200 bg-white transition-colors hover:border-neutral-400">
<div className="relative aspect-square w-full bg-neutral-950 flex items-center justify-center overflow-hidden">
{post.coverUrl ? (<img src={post.coverUrl} alt={post.desc || post.awemeId} referrerPolicy="no-referrer" className="h-full w-full object-cover" />) : (<div className="flex flex-col items-center justify-center gap-1 text-neutral-400">
<Film className="h-5 w-5 text-neutral-300" />
<span className="font-mono text-[9px]">{post.awemeId.slice(-6)}</span>
</div>)}
<a href={post.shareUrl} target="_blank" rel="noreferrer" aria-label="Open on TikTok" title="Open on TikTok" className="absolute right-1.5 top-1.5 inline-flex h-6 w-6 items-center justify-center rounded bg-black/65 text-white transition-colors hover:bg-black/90">
<ExternalLink className="h-3 w-3" />
</a>
<div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-black/85 via-black/45 to-transparent px-2 py-1 text-[10px] font-semibold text-white tabular-nums">
<span>{formatCompactNumber(post.playCount)}</span>
<span>{formatCompactNumber(post.diggCount)} likes</span>
</div>
</div>
<div className="flex flex-1 flex-col justify-between p-2 space-y-1.5">
<p className="line-clamp-1 text-[11px] font-medium text-neutral-800">
{post.desc || `TikTok Video #${post.awemeId}`}
</p>
<div className="flex items-center gap-1">
<button type="button" onClick={() => onDownloadPost(post.shareUrl)} className="inline-flex flex-1 items-center justify-center gap-1 whitespace-nowrap rounded bg-neutral-950 px-1.5 py-1 text-[10px] font-bold text-white transition-colors hover:bg-neutral-800">
<Download className="h-2.5 w-2.5 shrink-0" />
<span>Save</span>
</button>
<button type="button" onClick={() => onBoostPost(post.shareUrl)} className="inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded border border-neutral-300 bg-white px-2 py-1 text-[10px] font-bold text-neutral-900 transition-colors hover:bg-neutral-100">
Boost
</button>
</div>
</div>
</div>))}
</div>)}
</div>
</section>
</div>);
}
