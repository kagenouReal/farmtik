import { useEffect, useMemo, useState, type FormEvent } from "react";
import { AlertCircle, ArrowUpRight, Sparkles, Eye, UserPlus, Check, Coins, RefreshCw, Bookmark, CheckCircle2, Clock, Heart, MessageSquare, Plus, Film } from "lucide-react";
import { PageHero } from "../lib/shared";
import { fantikApi } from "../lib/api";
import { formatFantikEnumStatus } from "../lib/utils";
import type { SessionInfo, AccountInfo, TikTokVideoItem, OrderPrefill, OrderCostsResponse, ActiveOrderDetail, OrderCostDto } from "../lib/types";
//===============
interface OrdersViewProps {
session: SessionInfo;
account: AccountInfo | null;
sharedVideos?: TikTokVideoItem[];
prefill?: OrderPrefill | null;
onRefreshAccount: () => void;
onOpenProfile: () => void;
}
//===============
interface ServiceTypeConfig {
id: number;
label: string;
unitLabel: string;
icon: typeof UserPlus;
defaultPrice: number;
factor: number;
}
//===============
const SERVICE_CONFIGS: ServiceTypeConfig[] = [
{
id: 4,
label: 'Followers',
unitLabel: 'followers',
icon: UserPlus,
defaultPrice: 4,
factor: 1,
},
{
id: 1,
label: 'Likes',
unitLabel: 'likes',
icon: Heart,
defaultPrice: 3,
factor: 1,
},
{
id: 2,
label: 'Favorites',
unitLabel: 'bookmarks',
icon: Bookmark,
defaultPrice: 3,
factor: 1,
},
{
id: 3,
label: 'Comments',
unitLabel: 'comments',
icon: MessageSquare,
defaultPrice: 3,
factor: 1,
},
{
id: 5,
label: 'Views',
unitLabel: 'views',
icon: Eye,
defaultPrice: 120,
factor: 1000,
},
];
//===============
function formatDuration(minutes: number): string {
if (minutes < 60)
return `${minutes}m`;
const hours = Math.floor(minutes / 60);
const remainingMinutes = minutes % 60;
if (remainingMinutes === 0)
return `${hours}h`;
return `${hours}h ${remainingMinutes}m`;
}
//===============
function formatDate(timestamp: number): string {
if (!timestamp)
return '-';
try {
const d = new Date(timestamp);
return d.toLocaleDateString(undefined, {
month: 'short',
day: 'numeric',
hour: '2-digit',
minute: '2-digit',
});
}
catch {
return String(timestamp);
}
}
//===============
export function OrdersView({ session, account, sharedVideos = [], prefill, onRefreshAccount, onOpenProfile, }: OrdersViewProps) {
const [costsData, setCostsData] = useState<OrderCostsResponse | null>(null);
const [selectedServiceId, setSelectedServiceId] = useState<number>(4);
const [selectedAmount, setSelectedAmount] = useState<number>(200);
const [selectedDuration, setSelectedDuration] = useState<number>(180);
const [orderName, setOrderName] = useState<string>('');
const [videoLink, setVideoLink] = useState<string>('');
const [submitting, setSubmitting] = useState(false);
const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);
const [submitError, setSubmitError] = useState<string | null>(null);
const [activeOrders, setActiveOrders] = useState<ActiveOrderDetail[]>([]);
const [activeLoading, setActiveLoading] = useState(true);
const [tiktokVideos, setTiktokVideos] = useState<TikTokVideoItem[]>(sharedVideos.slice(0, 8));
const [videosLoading, setVideosLoading] = useState(false);
const [videosError, setVideosError] = useState<string | null>(null);
const [videosLoadedOnce, setVideosLoadedOnce] = useState(sharedVideos.length > 0);
useEffect(() => {
if (sharedVideos.length > 0 && tiktokVideos.length === 0) {
setTiktokVideos(sharedVideos.slice(0, 8));
setVideosLoadedOnce(true);
}
}, [sharedVideos, tiktokVideos.length]);
useEffect(() => {
if (!prefill)
return;
if (typeof prefill.serviceId === 'number') {
setSelectedServiceId(prefill.serviceId);
}
else if (prefill.url) {
setSelectedServiceId(1);
}
if (prefill.url) {
setVideoLink(prefill.url);
}
setSubmitError(null);
setSubmitSuccess(null);
}, [prefill]);
useEffect(() => {
let active = true;
async function loadCosts() {
try {
const res = await fantikApi.getOrderCosts();
if (active)
setCostsData(res);
}
catch {
}
}
void loadCosts();
return () => {
active = false;
};
}, []);
async function loadActiveOrders() {
setActiveLoading(true);
try {
const res = await fantikApi.getActiveOrders();
setActiveOrders(res.orderDetailsDtoList || []);
}
catch {
setActiveOrders([]);
}
finally {
setActiveLoading(false);
}
}
async function loadTikTokVideos() {
setVideosLoading(true);
setVideosError(null);
try {
const res = await fantikApi.getTikTokPosts();
setTiktokVideos((res.videos || []).slice(0, 8));
}
catch (err) {
setVideosError(err instanceof Error ? err.message : 'Failed to load TikTok videos');
}
finally {
setVideosLoading(false);
setVideosLoadedOnce(true);
}
}
useEffect(() => {
void loadActiveOrders();
}, []);
useEffect(() => {
if (selectedServiceId !== 4 && !videosLoadedOnce && !videosLoading) {
void loadTikTokVideos();
}
}, [selectedServiceId, videosLoadedOnce, videosLoading]);
const currentCostDto: OrderCostDto | undefined = useMemo(() => {
return costsData?.orderCostDtoList?.find((c) => c.actionTypeId === selectedServiceId);
}, [costsData, selectedServiceId]);
const currentServiceConfig = useMemo(() => {
return (SERVICE_CONFIGS.find((s) => s.id === selectedServiceId) ?? SERVICE_CONFIGS[0]!);
}, [selectedServiceId]);
const availableAmounts = useMemo(() => {
if (currentCostDto && Array.isArray(currentCostDto.amounts) && currentCostDto.amounts.length > 0) {
return [...currentCostDto.amounts].sort((a, b) => a.actions_amount - b.actions_amount);
}
if (selectedServiceId === 5) {
return [
{ actions_amount: 1000, minutes: [15, 30, 60, 120, 180] },
{ actions_amount: 2000, minutes: [30, 60, 120, 180, 240] },
{ actions_amount: 5000, minutes: [60, 120, 180, 240, 360] },
{ actions_amount: 10000, minutes: [120, 180, 240, 360, 480] },
{ actions_amount: 20000, minutes: [240, 360, 480, 720, 1440] },
{ actions_amount: 50000, minutes: [480, 720, 960, 1440, 2880] },
];
}
return [
{ actions_amount: 10, minutes: [20, 60, 120] },
{ actions_amount: 20, minutes: [40, 120, 240] },
{ actions_amount: 50, minutes: [60, 180, 300] },
{ actions_amount: 100, minutes: [120, 240, 480] },
{ actions_amount: 200, minutes: [180, 360, 720] },
{ actions_amount: 500, minutes: [300, 480, 960] },
{ actions_amount: 1000, minutes: [600, 960, 2160] },
];
}, [currentCostDto, selectedServiceId]);
useEffect(() => {
const exists = availableAmounts.some((a) => a.actions_amount === selectedAmount);
if (!exists && availableAmounts[0]) {
setSelectedAmount(availableAmounts[0].actions_amount);
}
}, [availableAmounts, selectedAmount]);
const availableDurations = useMemo(() => {
const match = availableAmounts.find((a) => a.actions_amount === selectedAmount);
const mins = match?.minutes && match.minutes.length > 0 ? match.minutes : [60, 180, 360];
return [...mins].sort((a, b) => a - b);
}, [availableAmounts, selectedAmount]);
useEffect(() => {
if (!availableDurations.includes(selectedDuration) && availableDurations[0]) {
setSelectedDuration(availableDurations[0]);
}
}, [availableDurations, selectedDuration]);
const calculatedCost = useMemo(() => {
const factor = currentCostDto?.factor ?? (selectedServiceId === 5 ? 1000 : 1);
const heartPrice = currentCostDto?.heartPrice ?? currentServiceConfig.defaultPrice;
if (factor > 1) {
return Math.round((selectedAmount / factor) * heartPrice);
}
return selectedAmount * heartPrice;
}, [currentCostDto, currentServiceConfig.defaultPrice, selectedAmount, selectedServiceId]);
const userDeposit = Number(account?.amountUserDeposit) || 0;
const hasEnoughCoins = userDeposit >= calculatedCost;
async function handleCreateOrder(e: FormEvent) {
e.preventDefault();
setSubmitError(null);
setSubmitSuccess(null);
if (selectedServiceId !== 4 && !videoLink.trim()) {
setSubmitError(`TikTok video link (VT link) is required for ${currentServiceConfig.label}.`);
return;
}
if (!hasEnoughCoins) {
setSubmitError(`Insufficient coins. You have ${userDeposit} coins but need ${calculatedCost} coins.`);
return;
}
setSubmitting(true);
try {
const factor = currentCostDto?.factor ?? (selectedServiceId === 5 ? 1000 : 1);
const res = await fantikApi.createOrder({
actionTypeId: selectedServiceId,
actionsAmount: selectedAmount,
actionsFactor: factor,
orderDurationMinutes: selectedDuration,
orderName: orderName.trim(),
shortLink: selectedServiceId !== 4 ? videoLink.trim() : null,
awemeId: selectedServiceId !== 4 ? videoLink.trim() : null,
rewardId: null,
});
setSubmitSuccess(`Order created successfully! Order #${res.orderId}`);
setOrderName('');
setVideoLink('');
onRefreshAccount();
void loadActiveOrders();
}
catch (err) {
setSubmitError(err instanceof Error ? err.message : 'Failed to create order');
}
finally {
setSubmitting(false);
}
}
return (<div className="space-y-6">
<PageHero kicker="Promotion Manager" title="Orders & Boosts" subtitle="Create TikTok follower or post engagement orders linked directly with your account posts and coin balance." actions={<>
<button type="button" onClick={onOpenProfile} className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-neutral-700 bg-neutral-900 px-3.5 py-2 text-xs font-bold text-white transition-colors hover:bg-neutral-800">
<span>Pick From Profile</span>
<ArrowUpRight className="h-3.5 w-3.5" />
</button>
<button type="button" onClick={() => {
onRefreshAccount();
void loadActiveOrders();
}} className="inline-flex items-center gap-2 whitespace-nowrap rounded-md bg-white px-3.5 py-2 text-xs font-bold text-neutral-950 transition-colors hover:bg-neutral-200">
<RefreshCw className="h-3.5 w-3.5" />
Refresh
</button>
</>} metrics={[
{
label: 'Target Account',
value: session.username ? `@${session.username}` : 'Unbound',
},
{
label: 'Deposit Balance',
value: String(userDeposit),
hint: 'coins',
},
{
label: 'Active Orders',
value: String(activeOrders.length),
hint: 'in progress',
},
]} />
<section className="rounded-lg border border-neutral-200 bg-white overflow-hidden">
<div className="border-b border-neutral-200 px-6 py-4 flex items-center gap-3">
<div className="flex h-9 w-9 items-center justify-center rounded-md bg-neutral-950 text-white">
<Plus className="h-5 w-5" />
</div>
<div>
<h2 className="font-display text-base font-bold uppercase tracking-wide text-neutral-950">
Create New Order
</h2>
<p className="text-xs text-neutral-500">
Boost followers on your profile or promote likes, views, comments, and favorites on a specific post
</p>
</div>
</div>
{submitSuccess && (<div className="border-b border-neutral-200 bg-neutral-50 px-6 py-3 text-xs font-semibold text-neutral-950 flex items-center gap-2">
<CheckCircle2 className="h-4 w-4 shrink-0" />
<span>{submitSuccess}</span>
</div>)}
{submitError && (<div role="alert" className="border-b border-neutral-200 bg-neutral-100 px-6 py-3 text-xs font-semibold text-neutral-950 flex items-center gap-2">
<AlertCircle className="h-4 w-4 shrink-0" />
<span>{submitError}</span>
</div>)}
<form onSubmit={handleCreateOrder} className="p-6 space-y-6">
<div>
<label className="block text-xs font-bold uppercase tracking-wider text-neutral-600 mb-2.5">
1. Select Service Type
</label>
<div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
{SERVICE_CONFIGS.map((service) => {
const Icon = service.icon;
const isSelected = selectedServiceId === service.id;
const costItem = costsData?.orderCostDtoList?.find((c) => c.actionTypeId === service.id);
const price = costItem?.heartPrice ?? service.defaultPrice;
const rateText = service.factor > 1
? `${price} coins / 1k`
: `${price} coins / each`;
return (<button key={service.id} type="button" onClick={() => setSelectedServiceId(service.id)} className={`choice-option flex flex-col items-start rounded-lg border p-3.5 text-left transition-colors ${isSelected
? 'border-neutral-950 bg-neutral-950 text-white'
: 'border-neutral-200 bg-white text-neutral-950 hover:border-neutral-400 hover:bg-neutral-50'}`}>
<div className={`flex h-8 w-8 items-center justify-center rounded-md mb-2 ${isSelected
? 'bg-white text-neutral-950'
: 'bg-neutral-100 text-neutral-900 border border-neutral-200'}`}>
<Icon className="h-4 w-4" />
</div>
<span className="font-bold text-sm tracking-tight">{service.label}</span>
<span className={`text-[11px] font-medium mt-0.5 tabular-nums ${isSelected ? 'text-neutral-300' : 'text-neutral-500'}`}>
{rateText}
</span>
</button>);
})}
</div>
</div>
{selectedServiceId !== 4 && (<div className="space-y-4">
<TikTokVideoPicker videos={tiktokVideos} loading={videosLoading} error={videosError} selectedLink={videoLink} accountUsername={session.username} onSelectVideo={(video) => {
setVideoLink(video.shareUrl || video.awemeId);
setSubmitError(null);
}} onRefresh={() => void loadTikTokVideos()} onSelectFollowers={() => setSelectedServiceId(4)} />
<div>
<label htmlFor="vt-video-link-input" className="block text-xs font-bold uppercase tracking-wider text-neutral-600 mb-1.5">
TikTok Video Link (VT Link) *
</label>
<input id="vt-video-link-input" type="text" value={videoLink} onChange={(e) => setVideoLink(e.target.value)} placeholder="https://vm.tiktok.com/... or https://www.tiktok.com/@user/video/..." className="w-full max-w-lg rounded-md border border-neutral-300 bg-white px-3 py-2 text-xs font-medium text-neutral-950 placeholder-neutral-400 focus:border-neutral-950 focus:outline-none" />
<p className="text-[11px] text-neutral-500 mt-1">
Required for {currentServiceConfig.label}. Pick an account video above or paste any public TikTok video/photo URL.
</p>
</div>
</div>)}
<div>
<div className="flex items-center justify-between mb-2.5">
<label className="text-xs font-bold uppercase tracking-wider text-neutral-600">
2. Order Quantity ({currentServiceConfig.unitLabel})
</label>
<span className="text-xs font-semibold text-neutral-600 tabular-nums">
{selectedAmount.toLocaleString()} {currentServiceConfig.unitLabel}
</span>
</div>
<div className="flex flex-wrap gap-2">
{availableAmounts.map((opt) => {
const isSelected = selectedAmount === opt.actions_amount;
return (<button key={opt.actions_amount} type="button" onClick={() => setSelectedAmount(opt.actions_amount)} className={`choice-option rounded-md px-3.5 py-1.5 text-xs font-bold tabular-nums transition-colors ${isSelected
? 'bg-neutral-950 text-white'
: 'border border-neutral-300 bg-white text-neutral-900 hover:bg-neutral-100'}`}>
{opt.actions_amount >= 1000
? `${(opt.actions_amount / 1000).toLocaleString()}k`
: opt.actions_amount}
</button>);
})}
</div>
</div>
<div>
<label className="block text-xs font-bold uppercase tracking-wider text-neutral-600 mb-2.5">
3. Completion Speed / Duration
</label>
<div className="flex flex-wrap gap-2">
{availableDurations.map((mins) => {
const isSelected = selectedDuration === mins;
return (<button key={mins} type="button" onClick={() => setSelectedDuration(mins)} className={`choice-option inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-bold tabular-nums transition-colors ${isSelected
? 'bg-neutral-950 text-white'
: 'border border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-100'}`}>
<Clock className="h-3.5 w-3.5" />
<span>{formatDuration(mins)}</span>
</button>);
})}
</div>
</div>
<div>
<label className="block text-xs font-bold uppercase tracking-wider text-neutral-600 mb-1.5">
Order Label (Optional)
</label>
<input type="text" value={orderName} onChange={(e) => setOrderName(e.target.value)} placeholder={`e.g. Campaign ${selectedAmount} ${currentServiceConfig.label}`} className="w-full max-w-md rounded-md border border-neutral-300 bg-white px-3 py-2 text-xs font-medium text-neutral-950 placeholder-neutral-400 focus:border-neutral-950 focus:outline-none" />
</div>
<div className="bubble-summary flex flex-wrap items-center justify-between gap-4 rounded-lg border border-neutral-200 p-4">
<div className="flex items-center gap-6">
<div>
<p className="text-[11px] font-bold uppercase tracking-wider text-neutral-500">
Required Coins
</p>
<div className="flex items-center gap-1.5 mt-0.5">
<Coins className="h-4 w-4 text-neutral-950" />
<span className="font-mono text-xl font-extrabold text-neutral-950 tabular-nums">
{calculatedCost}
</span>
<span className="text-xs text-neutral-500">coins</span>
</div>
</div>
<div className="border-l border-neutral-300 pl-6">
<p className="text-[11px] font-bold uppercase tracking-wider text-neutral-500">
Your Balance
</p>
<p className="font-mono text-sm font-bold text-neutral-950 mt-0.5 tabular-nums">
{userDeposit} coins
{!hasEnoughCoins && (<span className="ml-1.5 text-xs font-semibold text-neutral-700">
(Need {calculatedCost - userDeposit} more)
</span>)}
</p>
</div>
</div>
<button type="submit" disabled={submitting || !hasEnoughCoins} className="bubble-submit inline-flex items-center gap-2 whitespace-nowrap rounded-md px-6 py-2.5 text-xs font-bold transition-colors disabled:opacity-50">
<Sparkles className="h-4 w-4" />
{submitting ? 'Placing Order...' : `Create Order (${calculatedCost} Coins)`}
</button>
</div>
</form>
</section>
<section className="rounded-lg border border-neutral-200 bg-white overflow-hidden">
<div className="border-b border-neutral-200 px-6 py-4 flex items-center justify-between">
<div className="flex items-center gap-2 text-xs text-neutral-600">
<h2 className="font-display text-base font-bold uppercase tracking-wide text-neutral-950">
Active Orders in Progress
</h2>
<span aria-hidden="true">·</span>
<span className="font-mono tabular-nums">{activeOrders.length} active</span>
</div>
<button type="button" onClick={loadActiveOrders} disabled={activeLoading} className="text-xs font-bold text-neutral-600 hover:text-neutral-950 transition-colors flex items-center gap-1">
<RefreshCw className={`h-3 w-3 ${activeLoading ? 'animate-spin' : ''}`} />
Refresh
</button>
</div>
<div className="p-6">
{!activeOrders.length ? (<div className="flex flex-col items-center justify-center rounded-md border border-dashed border-neutral-300 bg-neutral-50 p-8 text-center">
<Clock className="h-7 w-7 text-neutral-400 mb-2" />
<p className="text-xs font-bold text-neutral-950">No orders currently running</p>
<p className="text-xs text-neutral-500 mt-0.5">
Place an order above to start boosting your TikTok account.
</p>
</div>) : (<div className="grid grid-cols-1 gap-3 md:grid-cols-2">
{activeOrders.map((order) => {
const progress = order.actionsAmount > 0
? Math.min(100, Math.round((order.doneActionsAmount / order.actionsAmount) * 100))
: 0;
const srv = SERVICE_CONFIGS.find((s) => s.id === order.actionTypeId);
return (<div key={order.orderId} className="rounded-md border border-neutral-200 bg-white p-4 space-y-3">
<div className="flex items-center justify-between gap-2">
<div className="min-w-0">
<span className="font-bold text-sm text-neutral-950 truncate block">
{order.orderName || `Order #${order.orderId}`}
</span>
<span className="text-xs text-neutral-500 tabular-nums">
{srv?.label ?? `Service #${order.actionTypeId}`} · {order.cost} coins
</span>
</div>
<span className="text-xs font-bold text-neutral-950 shrink-0">
{formatFantikEnumStatus(order.orderStatusName, 'In Progress')}
</span>
</div>
<div className="space-y-1">
<div className="flex items-center justify-between text-xs">
<span className="text-neutral-500">Delivered</span>
<span className="font-mono font-bold text-neutral-950 tabular-nums">
{order.doneActionsAmount} / {order.actionsAmount} ({progress}%)
</span>
</div>
<div className="h-2 w-full overflow-hidden rounded bg-neutral-200">
<div className="h-full bg-neutral-950 transition-all duration-200" style={{ width: `${progress}%` }} />
</div>
</div>
<div className="flex items-center justify-between text-[11px] text-neutral-500 pt-2 border-t border-neutral-100 tabular-nums">
<span>Started: {formatDate(order.startDate)}</span>
<span>Finish: {formatDate(order.finishDate)}</span>
</div>
</div>);
})}
</div>)}
</div>
</section>
</div>);
}
//===============
interface TikTokVideoPickerProps {
videos: TikTokVideoItem[];
loading: boolean;
error: string | null;
selectedLink: string;
accountUsername?: string | null;
onSelectVideo: (video: TikTokVideoItem) => void;
onRefresh: () => void;
onSelectFollowers?: () => void;
}
//===============
function formatCompactCount(value: number): string {
if (!Number.isFinite(value) || value <= 0)
return '0';
if (value >= 1000000)
return `${(value / 1000000).toFixed(1).replace(/\.0$/, '')}M`;
if (value >= 1000)
return `${(value / 1000).toFixed(1).replace(/\.0$/, '')}k`;
return String(value);
}
//===============
function TikTokVideoPicker({ videos, loading, error, selectedLink, accountUsername, onSelectVideo, onRefresh, onSelectFollowers, }: TikTokVideoPickerProps) {
const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
const visibleVideos = videos.slice(0, 8);
return (<div className="max-w-lg space-y-2.5" data-testid="tiktok-video-picker">
<div className="flex flex-wrap items-center justify-between gap-2">
<div>
<span className="block text-xs font-bold uppercase tracking-wider text-neutral-700">
Choose Video (Max 8 Latest)
</span>
<p className="text-[11px] text-neutral-500 mt-0.5">
Click a video to auto-fill, or paste a link below.
</p>
</div>
<button type="button" onClick={onRefresh} disabled={loading} className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md border border-neutral-300 bg-white px-2.5 py-1 text-[11px] font-bold text-neutral-900 transition-colors hover:bg-neutral-100 disabled:opacity-50">
<RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
<span>{loading ? 'Loading...' : 'Refresh'}</span>
</button>
</div>
{loading && visibleVideos.length === 0 ? (<div className="grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="Loading TikTok videos">
{Array.from({ length: 8 }).map((_, idx) => (<div key={idx} className="overflow-hidden rounded-md border border-neutral-200 bg-neutral-50 animate-pulse">
<div className="aspect-square w-full bg-neutral-200" />
<div className="p-1.5 space-y-1">
<div className="h-2.5 w-4/5 rounded bg-neutral-200" />
</div>
</div>))}
</div>) : error ? (<div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-neutral-300 bg-neutral-50 px-3 py-2.5 text-xs text-neutral-700">
<span className="break-words max-w-sm">{error}</span>
<button type="button" onClick={onRefresh} className="whitespace-nowrap shrink-0 rounded bg-neutral-950 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-neutral-800">
Try Again
</button>
</div>) : visibleVideos.length === 0 ? (<div className="rounded-md border border-dashed border-neutral-300 bg-neutral-50 p-4 text-center space-y-2">
<div className="mx-auto flex h-8 w-8 items-center justify-center rounded-full bg-neutral-200 text-neutral-600">
<Film className="h-4 w-4" />
</div>
<p className="text-xs font-bold text-neutral-950">
No public videos found on this account
</p>
<p className="text-[11px] text-neutral-500 max-w-sm mx-auto leading-relaxed">
Your bound account{accountUsername ? ` (@${accountUsername})` : ''} has no public videos yet. Paste any public TikTok video or photo link below, or switch to Followers Boost.
</p>
{onSelectFollowers && (<div className="pt-0.5">
<button type="button" onClick={onSelectFollowers} className="inline-flex items-center gap-1.5 rounded bg-neutral-950 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-neutral-800 transition-colors">
<UserPlus className="h-3 w-3" />
<span>Switch to Followers Boost</span>
</button>
</div>)}
</div>) : (<div className="grid grid-cols-2 gap-2 sm:grid-cols-4" data-testid="tiktok-video-grid">
{visibleVideos.map((video, index) => {
const trimmedSelected = selectedLink.trim();
const isSelected = trimmedSelected.length > 0 &&
(trimmedSelected === video.shareUrl ||
trimmedSelected === video.awemeId ||
trimmedSelected.includes(`/video/${video.awemeId}`));
const showFallback = !video.coverUrl || failedImages[video.awemeId] === true;
const label = video.desc || `TikTok video #${index + 1}`;
return (<button key={video.awemeId} type="button" onClick={() => onSelectVideo(video)} aria-pressed={isSelected} aria-label={`Select video ${index + 1}: ${label}`} data-testid="tiktok-video-card" className={`group flex flex-col overflow-hidden rounded-md border text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-950 ${isSelected
? 'border-neutral-950 bg-neutral-950 text-white ring-2 ring-neutral-950'
: 'border-neutral-200 bg-white text-neutral-950 hover:border-neutral-400'}`}>
<div className="relative aspect-square w-full overflow-hidden bg-neutral-950">
{!showFallback ? (<img src={video.coverUrl!} alt={label} referrerPolicy="no-referrer" loading="lazy" onError={() => setFailedImages((prev) => ({ ...prev, [video.awemeId]: true }))} className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.04]" />) : (<div className="flex h-full w-full flex-col items-center justify-center bg-neutral-900 p-2 text-center">
<Film className="h-5 w-5 text-neutral-300 mb-1" />
<span className="font-mono text-[9px] text-neutral-400 tracking-tight">
#{video.awemeId.slice(-6)}
</span>
</div>)}
<div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/45 to-transparent px-1.5 pb-1.5 pt-4">
<div className="flex items-center gap-1.5 text-[10px] font-semibold text-white tabular-nums">
<span>{formatCompactCount(video.playCount)}</span>
<span aria-hidden="true" className="text-white/50">·</span>
<span>{formatCompactCount(video.diggCount)} likes</span>
</div>
</div>
{isSelected && (<div className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded bg-white text-neutral-950">
<Check className="h-3.5 w-3.5 stroke-[2.75]" />
</div>)}
</div>
<div className="px-2 py-1.5">
<p className={`truncate text-[11px] font-semibold leading-tight ${isSelected ? 'text-white' : 'text-neutral-950'}`}>
{video.desc || 'Untitled video'}
</p>
</div>
</button>);
})}
</div>)}
</div>);
}
