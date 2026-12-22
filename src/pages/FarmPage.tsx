import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { AlertCircle, ArrowUpRight, Play, Check, Coins, Info, ListFilter, RefreshCw, Square, Trash2, X } from "lucide-react";
import { PageHero } from "../lib/shared";
import { fantikApi } from "../lib/api";
import type { SessionInfo, AccountInfo, FarmStatus, FarmLogEntry } from "../lib/types";
//===============
interface MainDashboardViewProps {
session: SessionInfo;
account: AccountInfo | null;
accountLoading: boolean;
accountError: string | null;
onRefreshAccount: () => void;
onOpenOrders: () => void;
}
//===============
const TARGET_PRESETS = [10, 25, 50, 100, 500, 1000];
type LogFilter = 'all' | 'success' | 'error' | 'system';
//===============
interface ParsedLog {
raw: FarmLogEntry;
isOrder: boolean;
isSuccess: boolean;
isError: boolean;
isFinished: boolean;
isStarting: boolean;
username?: string;
cost?: number;
balance?: number;
statusText?: string;
}
//===============
function parseLog(log: FarmLogEntry): ParsedLog {
const text = log.text.trim();
if (log.username) {
return {
raw: log,
isOrder: true,
isSuccess: log.type === 'success',
isError: log.type === 'error',
isFinished: false,
isStarting: false,
username: log.username,
cost: log.cost,
balance: log.balance,
statusText: log.statusText || (log.type === 'success' ? 'Success' : 'Error'),
};
}
const successMatch = text.match(/^[✓✔]\s*(@?[a-zA-Z0-9_.-]+)\s*\|\s*(.*?)\s*\(\+(\d+)\)\s*→\s*Balance:\s*(\d+|-)/i);
if (successMatch) {
const rawUser = successMatch[1] ?? '';
const username = rawUser.startsWith('@') ? rawUser : `@${rawUser}`;
return {
raw: log,
isOrder: true,
isSuccess: true,
isError: false,
isFinished: false,
isStarting: false,
username,
statusText: successMatch[2]?.trim() || 'Success',
cost: Number(successMatch[3]) || 2,
balance: successMatch[4] !== '-' ? Number(successMatch[4]) : undefined,
};
}
const errorMatch = text.match(/^[✗✘]\s*(@?[a-zA-Z0-9_.-]+)\s*\|\s*(.*)/i);
if (errorMatch) {
const rawUser = errorMatch[1] ?? '';
const username = rawUser.startsWith('@') ? rawUser : `@${rawUser}`;
return {
raw: log,
isOrder: true,
isSuccess: false,
isError: true,
isFinished: false,
isStarting: false,
username,
statusText: errorMatch[2]?.trim() || 'Failed',
};
}
const isFinished = text.toLowerCase().includes('finished');
const isStarting = text.toLowerCase().includes('starting auto farm');
return {
raw: log,
isOrder: false,
isSuccess: log.type === 'success',
isError: log.type === 'error',
isFinished,
isStarting,
};
}
//===============
export function MainDashboardView({ session, account, accountLoading, accountError, onRefreshAccount, onOpenOrders, }: MainDashboardViewProps) {
const [farmStatus, setFarmStatus] = useState<FarmStatus | null>(null);
const [target, setTarget] = useState<number>(10);
const [actionLoading, setActionLoading] = useState(false);
const [farmError, setFarmError] = useState<string | null>(null);
const [filter, setFilter] = useState<LogFilter>('all');
const prevRunningRef = useRef(false);
const prevCoinsRef = useRef(0);
const isFirstFetchRef = useRef(true);
useEffect(() => {
let active = true;
async function fetchStatus() {
try {
const isInitial = isFirstFetchRef.current;
isFirstFetchRef.current = false;
const res = await fantikApi.getFarmStatus(isInitial);
if (!active)
return;
setFarmStatus(res.status);
if (prevRunningRef.current && !res.status.running) {
onRefreshAccount();
}
else if (res.status.coinsEarned > prevCoinsRef.current) {
onRefreshAccount();
}
prevRunningRef.current = res.status.running;
prevCoinsRef.current = res.status.coinsEarned;
}
catch {
}
}
void fetchStatus();
const interval = setInterval(() => {
void fetchStatus();
}, farmStatus?.running ? 1500 : 5000);
return () => {
active = false;
clearInterval(interval);
};
}, [farmStatus?.running, onRefreshAccount]);
async function handleClearLogs() {
try {
const res = await fantikApi.clearFarmLogs();
setFarmStatus(res.status);
}
catch {
}
}
async function handleStartFarm(e?: FormEvent) {
if (e)
e.preventDefault();
setFarmError(null);
setActionLoading(true);
try {
const res = await fantikApi.startFarm(target);
setFarmStatus(res.status);
}
catch (err) {
setFarmError(err instanceof Error ? err.message : 'Failed to start auto farm');
}
finally {
setActionLoading(false);
}
}
async function handleStopFarm() {
setFarmError(null);
setActionLoading(true);
try {
const res = await fantikApi.stopFarm();
setFarmStatus(res.status);
onRefreshAccount();
}
catch (err) {
setFarmError(err instanceof Error ? err.message : 'Failed to stop auto farm');
}
finally {
setActionLoading(false);
}
}
const isRunning = Boolean(farmStatus?.running);
const processed = farmStatus?.processed ?? 0;
const currentTarget = isRunning ? (farmStatus?.target ?? target) : target;
const progressPercent = currentTarget > 0 ? Math.min(100, Math.round((processed / currentTarget) * 100)) : 0;
const successCount = farmStatus?.successCount ?? 0;
const errorCount = farmStatus?.errorCount ?? 0;
const coinsEarned = farmStatus?.coinsEarned ?? 0;
const parsedLogs = useMemo(() => {
return (farmStatus?.logs ?? []).map(parseLog);
}, [farmStatus?.logs]);
const filteredLogs = useMemo(() => {
if (filter === 'all')
return parsedLogs;
if (filter === 'success')
return parsedLogs.filter((l) => l.isSuccess && l.isOrder);
if (filter === 'error')
return parsedLogs.filter((l) => l.isError);
if (filter === 'system')
return parsedLogs.filter((l) => !l.isOrder);
return parsedLogs;
}, [parsedLogs, filter]);
const handle = session.username || 'account';
return (<div className="space-y-6">
<PageHero kicker="Execution" title="Farm" subtitle={`Automated order execution and synchronized balance for @${handle}.`} alert={accountError} actions={<>
<button type="button" onClick={onOpenOrders} className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-neutral-700 bg-neutral-900 px-3.5 py-2 text-xs font-bold text-white transition-colors hover:bg-neutral-800">
<span>Spend Coins</span>
<ArrowUpRight className="h-3.5 w-3.5" />
</button>
<button type="button" onClick={onRefreshAccount} disabled={accountLoading} className="inline-flex items-center gap-2 whitespace-nowrap rounded-md bg-white px-3.5 py-2 text-xs font-bold text-neutral-950 transition-colors hover:bg-neutral-200 disabled:opacity-50">
<RefreshCw className={`h-3.5 w-3.5 ${accountLoading ? 'animate-spin' : ''}`} />
Refresh
</button>
</>} metrics={[
{
label: 'Deposit Balance',
value: accountLoading ? '...' : String(account?.amountUserDeposit ?? '0'),
hint: 'coins',
},
{
label: 'Gift Coins',
value: accountLoading ? '...' : String(account?.giftCoinsCount ?? '0'),
hint: 'coins',
},
]} />
<section className="rounded-lg border border-neutral-200 bg-white overflow-hidden">
<div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 px-6 py-4">
<div className="flex items-center gap-3">
<div className="flex h-9 w-9 items-center justify-center rounded-md bg-neutral-950 text-white">
<Coins className="h-5 w-5" />
</div>
<div>
<div className="flex flex-wrap items-center gap-2">
<h2 className="font-display text-base font-bold uppercase tracking-wide text-neutral-950">
Auto Farm
</h2>
<span aria-hidden="true" className="text-neutral-300">·</span>
<span className="text-xs font-semibold text-neutral-600">
{isRunning ? 'Farming' : farmStatus && farmStatus.processed > 0 ? 'Finished' : 'Idle'}
</span>
</div>
<p className="text-xs text-neutral-500">
Automatic Coin Farming.
</p>
</div>
</div>
<div>
{isRunning ? (<button type="button" onClick={handleStopFarm} disabled={actionLoading} className="inline-flex items-center gap-2 whitespace-nowrap rounded-md border border-neutral-950 bg-white px-4 py-2 text-xs font-bold text-neutral-950 transition-colors hover:bg-neutral-100 disabled:opacity-50">
<Square className="h-3.5 w-3.5 fill-current" />
{actionLoading ? 'Stopping...' : 'Stop Farm'}
</button>) : (<button type="button" onClick={() => void handleStartFarm()} disabled={actionLoading} className="inline-flex items-center gap-2 whitespace-nowrap rounded-md bg-neutral-950 px-5 py-2 text-xs font-bold text-white transition-colors hover:bg-neutral-800 disabled:opacity-50">
<Play className="h-3.5 w-3.5 fill-current" />
{actionLoading ? 'Starting...' : 'Start Farm'}
</button>)}
</div>
</div>
{farmError && (<div role="alert" className="border-b border-neutral-200 bg-neutral-100 px-6 py-2.5 text-xs font-semibold text-neutral-950 flex items-center gap-2">
<AlertCircle className="h-4 w-4 shrink-0" />
<span>{farmError}</span>
</div>)}
{!isRunning && (<div className="border-b border-neutral-200 bg-neutral-50 px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
<div className="flex flex-wrap items-center gap-2">
<span className="text-xs font-bold text-neutral-700">Target Orders:</span>
<div className="flex flex-wrap items-center gap-1.5">
{TARGET_PRESETS.map((val) => (<button key={val} type="button" onClick={() => setTarget(val)} className={`choice-option rounded-md px-2.5 py-1 text-xs font-bold transition-colors ${target === val
? 'bg-neutral-950 text-white'
: 'border border-neutral-300 bg-white text-neutral-800 hover:bg-neutral-100'}`}>
{val}
</button>))}
</div>
</div>
<div className="flex items-center gap-2">
<span className="text-xs font-bold text-neutral-700">Custom:</span>
<input type="number" min={1} value={target} onChange={(e) => setTarget(Math.max(1, Number(e.target.value) || 1))} className="w-24 rounded-md border border-neutral-300 bg-white px-2.5 py-1 text-xs font-bold text-neutral-950 tabular-nums focus:border-neutral-950 focus:outline-none" />
</div>
</div>)}
<div className="grid grid-cols-1 divide-y divide-neutral-200 border-b border-neutral-200 sm:grid-cols-3 sm:divide-y-0 sm:divide-x">
<div className="p-4 space-y-1.5">
<div className="flex items-center justify-between text-xs text-neutral-600">
<span className="font-bold">Progress</span>
<span className="font-mono font-bold text-neutral-950 tabular-nums">
{processed} / {currentTarget}
</span>
</div>
<div className="h-2 w-full overflow-hidden rounded bg-neutral-200">
<div className="h-full bg-neutral-950 transition-all duration-200" style={{ width: `${progressPercent}%` }} />
</div>
</div>
<div className="p-4 flex items-center justify-between sm:justify-around">
<div>
<p className="text-xs font-bold text-neutral-600">Completed</p>
<p className="font-mono text-base font-bold text-neutral-950 tabular-nums">
{successCount}
</p>
</div>
<div>
<p className="text-xs font-bold text-neutral-600">Errors</p>
<p className="font-mono text-base font-bold text-neutral-700 tabular-nums">
{errorCount}
</p>
</div>
</div>
<div className="p-4 flex items-center justify-between">
<div>
<p className="text-xs font-bold text-neutral-600">Coins Earned</p>
<p className="font-mono text-lg font-extrabold text-neutral-950 tabular-nums">
+{coinsEarned}
</p>
</div>
<div className="rounded-md border border-neutral-200 bg-neutral-100 p-2 text-neutral-950">
<Coins className="h-5 w-5" />
</div>
</div>
</div>
<div className="p-6 space-y-3.5">
<div className="flex flex-wrap items-center justify-between gap-3">
<div className="flex items-center gap-2 text-xs text-neutral-600">
<h3 className="font-display text-sm font-bold uppercase tracking-wider text-neutral-950">
Activity Log
</h3>
<span aria-hidden="true">·</span>
<span className="font-mono tabular-nums">{parsedLogs.length} events</span>
</div>
{parsedLogs.length > 0 && (<div className="flex items-center gap-1 rounded-md bg-neutral-100 p-1 text-xs">
<button type="button" onClick={() => setFilter('all')} className={`rounded px-2.5 py-1 text-xs font-bold transition-colors ${filter === 'all'
? 'bg-white text-neutral-950 shadow-2xs'
: 'text-neutral-600 hover:text-neutral-950'}`}>
All ({parsedLogs.length})
</button>
<button type="button" onClick={() => setFilter('success')} className={`rounded px-2.5 py-1 text-xs font-bold transition-colors ${filter === 'success'
? 'bg-white text-neutral-950 shadow-2xs'
: 'text-neutral-600 hover:text-neutral-950'}`}>
Success ({successCount})
</button>
{errorCount > 0 && (<button type="button" onClick={() => setFilter('error')} className={`rounded px-2.5 py-1 text-xs font-bold transition-colors ${filter === 'error'
? 'bg-white text-neutral-950 shadow-2xs'
: 'text-neutral-600 hover:text-neutral-950'}`}>
Errors ({errorCount})
</button>)}
<button type="button" onClick={() => setFilter('system')} className={`rounded px-2.5 py-1 text-xs font-bold transition-colors ${filter === 'system'
? 'bg-white text-neutral-950 shadow-2xs'
: 'text-neutral-600 hover:text-neutral-950'}`}>
System
</button>
{!isRunning && (<button type="button" onClick={handleClearLogs} title="Clear logs" className="ml-1 inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-bold text-neutral-600 hover:bg-white hover:text-neutral-950 transition-colors">
<Trash2 className="h-3 w-3" />
<span>Clear</span>
</button>)}
</div>)}
</div>
<div className="max-h-80 overflow-y-auto space-y-1.5 pr-1">
{!filteredLogs.length ? (<div className="flex flex-col items-center justify-center rounded-md border border-dashed border-neutral-300 bg-neutral-50 p-6 text-center">
<ListFilter className="h-5 w-5 text-neutral-400 mb-1.5" />
<p className="text-xs font-bold text-neutral-950">No activity to display</p>
<p className="text-xs text-neutral-500 mt-0.5">
{parsedLogs.length === 0
? 'Select your target orders and click Start Auto Farm to see live results.'
: 'No events match the selected filter.'}
</p>
</div>) : (filteredLogs.map((item) => {
if (item.isFinished) {
return (<div key={item.raw.id} className="flex items-center justify-between gap-2 rounded-md border border-neutral-900 bg-neutral-950 px-3 py-2 text-white">
<div className="flex items-center gap-2 min-w-0">
<Check className="h-3.5 w-3.5 shrink-0 text-white" />
<p className="text-xs font-semibold truncate">
<span className="font-bold uppercase tracking-wide mr-1.5">Finished:</span>
<span className="text-neutral-300">{item.raw.text}</span>
</p>
</div>
<span className="font-mono text-[11px] text-neutral-400 shrink-0 tabular-nums">
{item.raw.time}
</span>
</div>);
}
if (item.isOrder && item.isSuccess) {
const statusLabel = item.statusText && item.statusText.toLowerCase() !== 'success'
? item.statusText
: 'Success';
return (<div key={item.raw.id} className="flex items-center justify-between gap-2 rounded border border-neutral-200 bg-white px-2.5 py-1.5 hover:border-neutral-300">
<div className="flex items-center gap-2 min-w-0">
<div className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-neutral-950 text-white">
<Check className="h-3 w-3" />
</div>
<span className="font-bold text-xs text-neutral-950 truncate">
{item.username}
</span>
<span aria-hidden="true" className="text-neutral-300 text-xs hidden sm:inline">·</span>
<span className="text-[11px] font-medium text-neutral-500 truncate hidden sm:inline">
{statusLabel}
</span>
</div>
<div className="flex items-center gap-2 shrink-0 text-[11px] font-mono tabular-nums">
<span className="font-bold text-neutral-950">
+{item.cost ?? 2}
</span>
{item.balance !== undefined && (<span className="text-neutral-500">
Bal {item.balance}
</span>)}
<span className="text-neutral-400 pl-2 border-l border-neutral-200">
{item.raw.time}
</span>
</div>
</div>);
}
if (item.isOrder && item.isError) {
return (<div key={item.raw.id} className="flex items-center justify-between gap-2 rounded border border-neutral-300 bg-neutral-50 px-2.5 py-1.5">
<div className="flex items-center gap-2 min-w-0">
<div className="flex h-5 w-5 shrink-0 items-center justify-center rounded border border-neutral-300 bg-white text-neutral-950">
<X className="h-3 w-3" />
</div>
<span className="font-bold text-xs text-neutral-950 truncate">
{item.username}
</span>
<span aria-hidden="true" className="text-neutral-300 text-xs">·</span>
<span className="text-[11px] text-neutral-600 truncate">
{item.statusText || 'Order failed'}
</span>
</div>
<span className="font-mono text-[11px] text-neutral-500 shrink-0 tabular-nums">
{item.raw.time}
</span>
</div>);
}
return (<div key={item.raw.id} className="flex items-center justify-between gap-2 rounded border border-neutral-200 bg-neutral-50 px-2.5 py-1.5">
<div className="flex items-center gap-2 text-[11px] text-neutral-600 min-w-0">
<Info className="h-3.5 w-3.5 text-neutral-500 shrink-0" />
<span className="truncate">{item.raw.text}</span>
</div>
<span className="font-mono text-[11px] text-neutral-400 shrink-0 tabular-nums">
{item.raw.time}
</span>
</div>);
}))}
</div>
</div>
</section>
</div>);
}
