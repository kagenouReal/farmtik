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
export interface AccountInfo {
status?: string | number | null;
amountUserDeposit?: number | string | null;
giftCoinsCount?: number | string | null;
giftForRatingAvailable?: boolean | number | string | null;
sid?: string | null;
booster?: unknown;
bonus?: unknown;
[key: string]: unknown;
}
//===============
export interface UserExistsResult {
exists: boolean;
email: string;
rawEmailAvailable: boolean;
status?: string | number | null;
username?: string | null;
secUserId: string;
}
//===============
export interface EmailStatusResult {
statusCode: number;
bound: boolean;
data: unknown;
}
//===============
export interface NonceResponse {
result: unknown;
expiresAfter: unknown;
nonce: string | null;
nonceToken: string | null;
secUserId: string;
}
//===============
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
export interface OrderCostAmountOption {
actions_amount: number;
minutes: number[];
}
//===============
export interface OrderCostDto {
actionTypeId: number;
heartPrice: number;
factor: number;
discount: boolean;
amounts: OrderCostAmountOption[];
}
//===============
export interface OrderCostsResponse {
orderCostDtoList: OrderCostDto[];
discountOrderCostDtoList?: unknown[];
}
//===============
export interface CreateOrderPayload {
actionTypeId: number;
actionsAmount: number;
actionsFactor?: number;
orderDurationMinutes?: number;
orderName?: string;
awemeId?: string | null;
shortLink?: string | null;
rewardId?: null;
}
//===============
export interface ActiveOrderDetail {
orderId: number;
orderName: string;
orderStatusName: string;
startDate: number;
finishDate: number;
doneActionsAmount: number;
actionsAmount: number;
cost: number;
awemeId?: string | null;
actionTypeId: number;
}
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
export interface AccountProfileResponse {
account: AccountInfo;
profile: TikTokUserProfile | null;
profileError?: string | null;
posts: TikTokVideoItem[];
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
export type AppTab = 'farm' | 'orders' | 'downloader' | 'profile' | 'security';
//===============
export interface OrderPrefill {
url?: string;
serviceId?: number;
nonce: number;
}
//===============
export interface DownloadPrefill {
url: string;
nonce: number;
}
