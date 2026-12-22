import { fantikRequest, type SessionRecord } from './fantikClient.ts';
//===============l
export interface FarmLogEntry {
id: string;
time: string;
text: string;
type: 'info' | 'success' | 'error';
username?: string;
cost?: number;
balance?: number;
statusText?: string;
}
//===============
export interface FarmStatus {
running: boolean;
target: number;
processed: number;
successCount: number;
errorCount: number;
balanceBefore: number | null;
currentBalance: number | null;
coinsEarned: number;
emptyRounds: number;
startedAt: number | null;
stoppedAt: number | null;
logs: FarmLogEntry[];
}
//===============
interface FarmExecutionTask {
orderId: number | string;
tiktokUsername?: string;
cost?: number | string;
actionTypeId?: number;
[key: string]: unknown;
}
//===============
const MAX_LOGS = 5000;
const COMPLETE_CONCURRENCY = 5;
const MAX_EMPTY_ROUNDS = 3;
const RETRY_DELAY_MS = 6000;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
//===============
function getTimestamp(): string {
const d = new Date();
return d.toTimeString().split(' ')[0] ?? '';
}
//===============
export class FarmManager {
private statusMap = new Map<string, FarmStatus>();
private abortMap = new Map<string, () => void>();
getStatus(sessionToken: string, initialLoad: boolean = false): FarmStatus {
const existing = this.statusMap.get(sessionToken);
if (existing) {
if (initialLoad && !existing.running) {
existing.logs = [];
existing.processed = 0;
existing.successCount = 0;
existing.errorCount = 0;
existing.coinsEarned = 0;
existing.emptyRounds = 0;
existing.startedAt = null;
existing.stoppedAt = null;
}
return existing;
}
const initial: FarmStatus = {
running: false,
target: 10,
processed: 0,
successCount: 0,
errorCount: 0,
balanceBefore: null,
currentBalance: null,
coinsEarned: 0,
emptyRounds: 0,
startedAt: null,
stoppedAt: null,
logs: [],
};
this.statusMap.set(sessionToken, initial);
return initial;
}
clearLogs(sessionToken: string): FarmStatus {
const status = this.getStatus(sessionToken);
if (!status.running) {
status.logs = [];
status.processed = 0;
status.successCount = 0;
status.errorCount = 0;
status.coinsEarned = 0;
status.emptyRounds = 0;
status.startedAt = null;
status.stoppedAt = null;
}
return status;
}
private addLog(
status: FarmStatus,
text: string,
type: 'info' | 'success' | 'error' = 'info',
meta: {
username?: string;
cost?: number;
balance?: number;
statusText?: string;
} = {},
) {
status.logs.unshift({
id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
time: getTimestamp(),
text,
type,
...meta,
});
if (status.logs.length > MAX_LOGS) {
status.logs.pop();
}
}
stop(sessionToken: string): FarmStatus {
const status = this.getStatus(sessionToken);
if (status.running) {
status.running = false;
status.stoppedAt = Date.now();
const abortFn = this.abortMap.get(sessionToken);
if (abortFn) abortFn();
this.abortMap.delete(sessionToken);
this.addLog(status, 'Auto Farm stopped by user.', 'info');
}
return status;
}
start(session: SessionRecord, targetCount: number = 10): FarmStatus {
const token = session.token;
const current = this.getStatus(token);
if (current.running) {
return current;
}
const safeTarget = Math.max(1, Math.floor(targetCount) || 10);
let aborted = false;
this.abortMap.set(token, () => {
aborted = true;
});
const status: FarmStatus = {
running: true,
target: safeTarget,
processed: 0,
successCount: 0,
errorCount: 0,
balanceBefore: current.currentBalance ?? null,
currentBalance: current.currentBalance ?? null,
coinsEarned: 0,
emptyRounds: 0,
startedAt: Date.now(),
stoppedAt: null,
logs: [],
};
this.statusMap.set(token, status);
this.addLog(status, `Starting Auto Farm (Target: ${safeTarget} orders)...`, 'info');
void (async () => {
try {
await this.runLiveLoop(session, status, () => aborted);
} catch (err) {
this.addLog(
status,
`Auto Farm error: ${err instanceof Error ? err.message : 'Unknown error'}`,
'error',
);
} finally {
status.running = false;
status.stoppedAt = Date.now();
this.abortMap.delete(token);
this.addLog(
status,
`Auto Farm finished: ${status.successCount}/${status.processed} succeeded. Earned +${status.coinsEarned} coins.`,
status.successCount > 0 ? 'success' : 'info',
);
}
})();
return status;
}
private async runLiveLoop(
session: SessionRecord,
status: FarmStatus,
isAborted: () => boolean,
) {
try {
const accRes = await fantikRequest(session, 'GET', '/api/v1/account');
if (accRes.json && typeof accRes.json.amountUserDeposit === 'number') {
status.balanceBefore = accRes.json.amountUserDeposit;
status.currentBalance = accRes.json.amountUserDeposit;
}
} catch {
}
const seen = new Set<string | number>();
let emptyRounds = 0;
while (status.processed < status.target && !isAborted()) {
let ordersRes;
try {
ordersRes = await fantikRequest(session, 'GET', '/api/v1/orders/execution');
} catch (err) {
this.addLog(
status,
`Failed to fetch orders: ${err instanceof Error ? err.message : 'Network error'}`,
'error',
);
await sleep(4000);
continue;
}
if (isAborted()) break;
if (ordersRes.status === 401 || ordersRes.status === 403) {
this.addLog(status, 'FanTik session expired (HTTP 401). Please sign in again.', 'error');
break;
}
if (ordersRes.status < 200 || ordersRes.status >= 300) {
this.addLog(status, `Upstream orders fetch returned HTTP ${ordersRes.status}. Retrying...`, 'error');
await sleep(4000);
continue;
}
const actualOrders: FarmExecutionTask[] = Array.isArray(ordersRes.json?.actualOrders)
? (ordersRes.json!.actualOrders as FarmExecutionTask[])
: [];
const available = actualOrders.filter((o) => o && o.orderId && !seen.has(o.orderId));
const needed = status.target - status.processed;
const tasks = available.slice(0, needed);
if (!tasks.length) {
emptyRounds++;
status.emptyRounds = emptyRounds;
if (emptyRounds >= MAX_EMPTY_ROUNDS) {
this.addLog(status, `No orders available after ${MAX_EMPTY_ROUNDS} checks. Stopping.`, 'info');
break;
}
this.addLog(
status,
`No new orders. Waiting ${RETRY_DELAY_MS / 1000}s (${emptyRounds}/${MAX_EMPTY_ROUNDS})...`,
'info',
);
await sleep(RETRY_DELAY_MS);
continue;
}
emptyRounds = 0;
status.emptyRounds = 0;
for (const t of tasks) {
seen.add(t.orderId);
}
const firstBatch = tasks.slice(0, 5);
const secondBatch = tasks.slice(5, 10);
const runBatch = async (batchTasks: FarmExecutionTask[]) => {
if (!batchTasks.length) return [];
const results = await this.runConcurrent(batchTasks, 5, async (task) => {
if (isAborted()) return null;
return this.completeOrder(session, task);
});
for (let i = 0; i < batchTasks.length; i++) {
if (isAborted()) break;
const task = batchTasks[i]!;
const res = results[i];
status.processed += 1;
const username = task.tiktokUsername ? `@${task.tiktokUsername}` : `@order_${task.orderId}`;
const costNum = Number(task.cost) || 2;
if (res && res.ok) {
status.successCount += 1;
status.coinsEarned += costNum;
if (res.balance !== undefined && res.balance !== null && typeof res.balance === 'number') {
status.currentBalance = res.balance;
} else if (status.currentBalance !== null && status.currentBalance !== undefined) {
status.currentBalance += costNum;
}
this.addLog(
status,
`✓ ${username} | Success (+${costNum}) → Balance: ${status.currentBalance ?? '-'}`,
'success',
{
username,
cost: costNum,
balance: typeof status.currentBalance === 'number' ? status.currentBalance : undefined,
statusText: 'Success',
},
);
} else {
status.errorCount += 1;
const msg = res?.error || 'Failed';
this.addLog(status, `✗ ${username} | ${msg}`, 'error', {
username,
statusText: msg,
});
}
}
};
await runBatch(firstBatch);
if (secondBatch.length > 0 && !isAborted()) {
await sleep(400);
await runBatch(secondBatch);
}
if (status.processed < status.target && !isAborted()) {
await sleep(1500);
}
}
try {
const finalAcc = await fantikRequest(session, 'GET', '/api/v1/account');
if (finalAcc.json && typeof finalAcc.json.amountUserDeposit === 'number') {
status.currentBalance = finalAcc.json.amountUserDeposit;
if (status.balanceBefore !== null) {
status.coinsEarned = Math.max(status.coinsEarned, status.currentBalance - status.balanceBefore);
}
}
} catch {
}
}
private async completeOrder(
session: SessionRecord,
task: FarmExecutionTask,
): Promise<{ ok: boolean; balance?: number; error?: string }> {
const now = Date.now();
const body = JSON.stringify({
isAvailable: true,
isSkipped: false,
orderId: task.orderId,
metricsAmountBefore: 0,
metricsAmountAfter: 1,
startDate: now - 25000,
finishDate: now,
attempt: 1,
});
try {
const r = await fantikRequest(session, 'POST', '/api/v1/orders/execution/complete', body);
const ok = r.status >= 200 && r.status < 300 && r.json && Boolean(r.json.result);
if (ok) {
const balance =
typeof r.json?.balance === 'number'
? r.json.balance
: typeof r.json?.amountUserDeposit === 'number'
? r.json.amountUserDeposit
: undefined;
return { ok: true, balance };
}
const rawDetail =
r.json && (r.json.message || r.json.error || r.json.status_msg)
? String(r.json.message || r.json.error || r.json.status_msg)
: '';
const errMsg = rawDetail
? rawDetail
: r.status === 404
? 'Order unavailable or already completed'
: r.status === 401 || r.status === 403
? 'Session expired'
: `HTTP ${r.status}`;
return { ok: false, error: errMsg };
} catch (err) {
return { ok: false, error: err instanceof Error ? err.message : 'Complete failed' };
}
}
private async runConcurrent<T, R>(
items: T[],
concurrency: number,
fn: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
const results = new Array<R>(items.length);
let cursor = 0;
const worker = async () => {
while (cursor < items.length) {
const index = cursor++;
try {
results[index] = await fn(items[index]!, index);
} catch (error) {
results[index] = { ok: false, error: String(error) } as unknown as R;
}
}
};
await Promise.all(
Array.from({ length: Math.min(concurrency, items.length) }, () => worker()),
);
return results;
}
}
//===============
export const farmManager = new FarmManager();
