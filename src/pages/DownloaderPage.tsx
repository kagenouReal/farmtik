import { useEffect, useRef, useState } from "react";
import { AlertCircle, ArrowUpRight, Download, ExternalLink, ImageIcon, Music, Pause, Play, Search, Sparkles, Video } from "lucide-react";
import { PageHero } from "../lib/shared";
import { fantikApi } from "../lib/api";
import type { SessionInfo, DownloadPrefill, TikTokMediaDetail } from "../lib/types";
//===============
interface DownloaderViewProps {
session: SessionInfo;
prefill: DownloadPrefill | null;
onBoostPost: (url: string) => void;
onOpenProfile: () => void;
}
//===============
function formatNumber(num: number): string {
if (!num)
return '0';
if (num >= 1000000)
return `${(num / 1000000).toFixed(1)}M`;
if (num >= 1000)
return `${(num / 1000).toFixed(1)}K`;
return num.toLocaleString();
}
//===============
export function DownloaderView({ session, prefill, onBoostPost, onOpenProfile, }: DownloaderViewProps) {
const [urlInput, setUrlInput] = useState<string>(prefill?.url || '');
const [resolving, setResolving] = useState(false);
const [resolvedMedia, setResolvedMedia] = useState<TikTokMediaDetail | null>(null);
const [resolveError, setResolveError] = useState<string | null>(null);
const [isPlayingAudio, setIsPlayingAudio] = useState(false);
const audioRef = useRef<HTMLAudioElement | null>(null);
const [activeImageIdx, setActiveImageIdx] = useState(0);
const [imageError, setImageError] = useState(false);
const [avatarError, setAvatarError] = useState(false);
useEffect(() => {
return () => {
if (audioRef.current) {
audioRef.current.pause();
audioRef.current = null;
}
};
}, []);
useEffect(() => {
if (prefill?.url && prefill.url.trim()) {
setUrlInput(prefill.url);
void handleResolveMedia(prefill.url);
}
}, [prefill]);
async function handleResolveMedia(targetUrl?: string) {
const url = (targetUrl ?? urlInput).trim();
if (!url) {
setResolveError('Please enter a valid TikTok video or photo link.');
return;
}
setResolving(true);
setResolveError(null);
if (audioRef.current) {
audioRef.current.pause();
audioRef.current = null;
setIsPlayingAudio(false);
}
try {
const res = await fantikApi.resolveTikTokMedia(url);
setResolvedMedia(res.media);
setActiveImageIdx(0);
setImageError(false);
setAvatarError(false);
if (res.media.music?.playUrl) {
const audio = new Audio(res.media.music.playUrl);
audio.onended = () => setIsPlayingAudio(false);
audioRef.current = audio;
}
}
catch (err) {
setResolveError(err instanceof Error ? err.message : 'Could not resolve TikTok media');
}
finally {
setResolving(false);
}
}
function toggleAudio() {
const audio = audioRef.current;
if (!audio)
return;
if (isPlayingAudio) {
audio.pause();
setIsPlayingAudio(false);
}
else {
audio
.play()
.then(() => setIsPlayingAudio(true))
.catch(() => setIsPlayingAudio(false));
}
}
const activeImageUrl = resolvedMedia?.images[activeImageIdx]?.displayUrl || '';
const activeTypeLabel = !resolvedMedia
? 'None'
: resolvedMedia.images.length > 0
? `Photos (${resolvedMedia.images.length})`
: resolvedMedia.isVideo
? 'Video'
: 'Audio';
return (<div className="space-y-6">
<PageHero kicker="Media Extractor" title="Media & Video Downloader" subtitle="Inspect and download watermark-free TikTok videos, high-resolution photo carousels, and original MP3 audio tracks." actions={<button type="button" onClick={onOpenProfile} className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-neutral-700 bg-neutral-900 px-3.5 py-2 text-xs font-bold text-white transition-colors hover:bg-neutral-800">
<span>Browse Profile Posts</span>
<ArrowUpRight className="h-3.5 w-3.5" />
</button>} metrics={[
{
label: 'Active Post',
value: resolvedMedia ? `@${resolvedMedia.author.uniqueId}` : '-',
},
{
label: 'Media Format',
value: activeTypeLabel,
},
]} />
<section className="rounded-lg border border-neutral-200 bg-white p-6 space-y-4">
<div>
<h2 className="font-display text-base font-bold uppercase tracking-wide text-neutral-950">
Inspect TikTok Link
</h2>
<p className="text-xs text-neutral-500 mt-0.5">
Paste any TikTok video or photo link to preview media assets and engagement stats.
</p>
</div>
<form onSubmit={(e) => {
e.preventDefault();
void handleResolveMedia();
}} className="flex flex-col gap-2 sm:flex-row sm:items-center">
<input type="text" value={urlInput} onChange={(e) => setUrlInput(e.target.value)} placeholder="https://www.tiktok.com/@user/video/... or https://vt.tiktok.com/..." className="flex-1 rounded-md border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-950 placeholder-neutral-400 focus:border-neutral-950 focus:outline-none" />
<button type="submit" disabled={resolving} className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md bg-neutral-950 px-5 py-2.5 text-xs font-bold text-white transition-colors hover:bg-neutral-800 disabled:opacity-50">
<Search className="h-4 w-4" />
{resolving ? 'Inspecting...' : 'Inspect Media'}
</button>
</form>
</section>
{resolveError && (<div role="alert" className="rounded-lg border border-neutral-950 bg-neutral-100 p-4 text-xs font-semibold text-neutral-950 flex items-center gap-2">
<AlertCircle className="h-4 w-4 shrink-0" />
<span>{resolveError}</span>
</div>)}
{resolvedMedia && (<section className="rounded-lg border border-neutral-200 bg-white overflow-hidden">
<div className="flex flex-wrap items-center justify-between gap-4 border-b border-neutral-200 bg-neutral-50 px-6 py-4">
<div className="flex items-center gap-3">
{resolvedMedia.author.avatar && !avatarError ? (<img src={resolvedMedia.author.avatar} alt={resolvedMedia.author.nickname} referrerPolicy="no-referrer" onError={() => setAvatarError(true)} className="h-10 w-10 rounded-full border border-neutral-300 object-cover" />) : (<div className="flex h-10 w-10 items-center justify-center rounded-full bg-neutral-950 text-white font-bold text-sm">
{resolvedMedia.author.nickname.charAt(0).toUpperCase() || '@'}
</div>)}
<div>
<div className="flex items-center gap-2 text-sm">
<h2 className="font-bold text-neutral-950">
{resolvedMedia.author.nickname}
</h2>
<span aria-hidden="true" className="text-neutral-300">·</span>
<span className="text-xs text-neutral-600">
@{resolvedMedia.author.uniqueId}
</span>
</div>
<p className="text-xs text-neutral-500 font-mono tabular-nums">
Aweme ID: {resolvedMedia.awemeId}
</p>
</div>
</div>
<div className="flex flex-wrap items-center gap-2">
<button type="button" onClick={() => onBoostPost(resolvedMedia.shareUrl || urlInput)} className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-xs font-bold text-neutral-950 hover:bg-neutral-100">
<Sparkles className="h-3.5 w-3.5" />
Boost Post
</button>
<a href={resolvedMedia.shareUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-xs font-bold text-neutral-950 hover:bg-neutral-100">
<ExternalLink className="h-3.5 w-3.5" />
Open on TikTok
</a>
</div>
</div>
<div className="p-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
<div className="lg:col-span-7 space-y-4">
{resolvedMedia.images && resolvedMedia.images.length > 0 ? (<div className="space-y-3">
<div className="relative aspect-4/5 w-full max-h-[440px] overflow-hidden rounded-lg bg-neutral-950 flex items-center justify-center border border-neutral-200">
{imageError || !activeImageUrl ? (<div className="flex flex-col items-center justify-center p-6 text-center text-white">
<ImageIcon className="h-10 w-10 text-neutral-400 mb-2" />
<p className="text-sm font-bold">Image Preview Unavailable</p>
<p className="mt-1 max-w-xs text-xs text-neutral-400">
CDN blocked direct image embedding in the browser. Use the download button to save the file directly.
</p>
</div>) : (<img src={activeImageUrl} alt={`Slide ${activeImageIdx + 1}`} referrerPolicy="no-referrer" onError={() => setImageError(true)} className="max-h-full max-w-full object-contain" />)}
<div className="absolute top-3 left-3 rounded bg-black/80 px-2.5 py-1 text-xs font-bold text-white flex items-center gap-1.5 tabular-nums">
<ImageIcon className="h-3.5 w-3.5" />
<span>
Photo {activeImageIdx + 1} of {resolvedMedia.images.length}
</span>
</div>
{activeImageUrl && (<a href={fantikApi.getMediaDownloadUrl(activeImageUrl, `tiktok_${resolvedMedia.awemeId}_slide_${activeImageIdx + 1}.webp`)} className="absolute bottom-3 right-3 rounded-md bg-white px-3 py-1.5 text-xs font-bold text-neutral-950 hover:bg-neutral-200 flex items-center gap-1.5">
<Download className="h-3.5 w-3.5" />
Download Slide
</a>)}
</div>
{resolvedMedia.images.length > 1 && (<div className="flex items-center gap-2 overflow-x-auto pb-1">
{resolvedMedia.images.map((img, idx) => (<button key={`${img.displayUrl}-${idx}`} type="button" onClick={() => {
setActiveImageIdx(idx);
setImageError(false);
}} className={`relative h-16 w-16 shrink-0 overflow-hidden rounded-md border-2 transition-all ${activeImageIdx === idx
? 'border-neutral-950'
: 'border-transparent opacity-60 hover:opacity-100'}`}>
<img src={img.thumbUrl || img.displayUrl} alt={`Thumb ${idx + 1}`} referrerPolicy="no-referrer" className="h-full w-full object-cover" />
</button>))}
</div>)}
</div>) : resolvedMedia.isVideo && resolvedMedia.videoUrl ? (<div className="relative aspect-video w-full overflow-hidden rounded-lg bg-neutral-950 border border-neutral-200">
<video src={resolvedMedia.videoUrl} controls poster={resolvedMedia.coverUrl || undefined} className="h-full w-full object-contain" />
</div>) : (<div className="aspect-video w-full rounded-lg bg-neutral-50 border border-neutral-200 flex items-center justify-center p-6 text-center">
<div>
<Video className="h-10 w-10 text-neutral-400 mx-auto mb-2" />
<p className="text-xs font-bold text-neutral-950">Media Resolved</p>
<p className="text-xs text-neutral-500 mt-0.5 max-w-xs">
Use the asset download actions on the right.
</p>
</div>
</div>)}
{resolvedMedia.desc && (<div className="rounded-md bg-neutral-50 p-3.5 text-xs text-neutral-800 border border-neutral-200">
<p className="font-medium">{resolvedMedia.desc}</p>
</div>)}
</div>
<div className="lg:col-span-5 space-y-4">
<div className="rounded-lg border border-neutral-200 bg-neutral-50 p-4 space-y-3">
<p className="text-xs font-bold uppercase tracking-wider text-neutral-500">
Engagement Statistics
</p>
<div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
<div>
<p className="text-xs text-neutral-500">Plays</p>
<p className="mt-0.5 font-mono text-sm font-bold text-neutral-950 tabular-nums">
{formatNumber(resolvedMedia.stats.playCount)}
</p>
</div>
<div>
<p className="text-xs text-neutral-500">Likes</p>
<p className="mt-0.5 font-mono text-sm font-bold text-neutral-950 tabular-nums">
{formatNumber(resolvedMedia.stats.diggCount)}
</p>
</div>
<div>
<p className="text-xs text-neutral-500">Saves</p>
<p className="mt-0.5 font-mono text-sm font-bold text-neutral-950 tabular-nums">
{formatNumber(resolvedMedia.stats.collectCount)}
</p>
</div>
<div>
<p className="text-xs text-neutral-500">Shares</p>
<p className="mt-0.5 font-mono text-sm font-bold text-neutral-950 tabular-nums">
{formatNumber(resolvedMedia.stats.shareCount)}
</p>
</div>
<div>
<p className="text-xs text-neutral-500">Comments</p>
<p className="mt-0.5 font-mono text-sm font-bold text-neutral-950 tabular-nums">
{formatNumber(resolvedMedia.stats.commentCount)}
</p>
</div>
<div>
<p className="text-xs text-neutral-500">Downloads</p>
<p className="mt-0.5 font-mono text-sm font-bold text-neutral-950 tabular-nums">
{formatNumber(resolvedMedia.stats.downloadCount)}
</p>
</div>
</div>
</div>
{resolvedMedia.music && (<div className="rounded-lg border border-neutral-200 bg-neutral-50 p-4 space-y-3">
<div className="flex items-center justify-between">
<div className="flex items-center gap-2">
<div className="flex h-7 w-7 items-center justify-center rounded-md bg-neutral-950 text-white">
<Music className="h-4 w-4" />
</div>
<span className="text-xs font-bold uppercase tracking-wider text-neutral-700">
Background Track
</span>
</div>
{resolvedMedia.music.duration > 0 && (<span className="text-[11px] font-mono text-neutral-500 tabular-nums">
{resolvedMedia.music.duration}s
</span>)}
</div>
<div>
<p className="font-bold text-sm text-neutral-950 truncate">
{resolvedMedia.music.title}
</p>
<p className="text-xs text-neutral-600 truncate">
{resolvedMedia.music.author}
</p>
</div>
<div className="flex items-center gap-2 pt-1">
{resolvedMedia.music.playUrl ? (<>
<button type="button" onClick={toggleAudio} className="inline-flex items-center gap-1.5 rounded-md bg-neutral-950 px-3 py-1.5 text-xs font-bold text-white hover:bg-neutral-800 transition-colors">
{isPlayingAudio ? (<>
<Pause className="h-3.5 w-3.5 fill-current" />
Pause Audio
</>) : (<>
<Play className="h-3.5 w-3.5 fill-current" />
Play Track
</>)}
</button>
<a href={fantikApi.getMediaDownloadUrl(resolvedMedia.music.playUrl, `tiktok_audio_${resolvedMedia.awemeId}.mp3`)} className="inline-flex items-center gap-1.5 rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-xs font-bold text-neutral-900 hover:bg-neutral-100 transition-colors">
<Download className="h-3.5 w-3.5" />
Download MP3
</a>
</>) : (<span className="text-xs text-neutral-500">
Audio stream unavailable
</span>)}
</div>
</div>)}
<div className="rounded-lg border border-neutral-200 bg-white p-4 space-y-2.5">
<p className="text-xs font-bold uppercase tracking-wider text-neutral-500">
Available Assets
</p>
{resolvedMedia.isVideo && resolvedMedia.videoUrl && (<a href={fantikApi.getMediaDownloadUrl(resolvedMedia.videoUrl, `tiktok_video_${resolvedMedia.awemeId}.mp4`)} className="flex items-center justify-between rounded-md border border-neutral-200 p-3 text-xs font-bold text-neutral-950 hover:border-neutral-950 hover:bg-neutral-50 transition-colors">
<div className="flex items-center gap-2">
<Video className="h-4 w-4 text-neutral-700" />
<span>HD Video (No Watermark)</span>
</div>
<Download className="h-4 w-4 text-neutral-500" />
</a>)}
{resolvedMedia.images && resolvedMedia.images.length > 0 && activeImageUrl && (<a href={fantikApi.getMediaDownloadUrl(activeImageUrl, `tiktok_${resolvedMedia.awemeId}_slide_${activeImageIdx + 1}.webp`)} className="flex items-center justify-between rounded-md border border-neutral-200 p-3 text-xs font-bold text-neutral-950 hover:border-neutral-950 hover:bg-neutral-50 transition-colors">
<div className="flex items-center gap-2">
<ImageIcon className="h-4 w-4 text-neutral-700" />
<span>Current Slide #{activeImageIdx + 1} (HD Image)</span>
</div>
<Download className="h-4 w-4 text-neutral-500" />
</a>)}
{resolvedMedia.coverUrl && (<a href={fantikApi.getMediaDownloadUrl(resolvedMedia.coverUrl, `tiktok_cover_${resolvedMedia.awemeId}.webp`)} className="flex items-center justify-between rounded-md border border-neutral-200 p-3 text-xs font-bold text-neutral-950 hover:border-neutral-950 hover:bg-neutral-50 transition-colors">
<div className="flex items-center gap-2">
<ImageIcon className="h-4 w-4 text-neutral-700" />
<span>Cover Poster Thumbnail</span>
</div>
<Download className="h-4 w-4 text-neutral-500" />
</a>)}
{!(resolvedMedia.isVideo && resolvedMedia.videoUrl) &&
resolvedMedia.images.length === 0 &&
!resolvedMedia.coverUrl && (<p className="text-xs text-neutral-500">
No direct CDN media URLs attached to this item.
</p>)}
</div>
</div>
</div>
</section>)}
</div>);
}
