import crypto from 'node:crypto';
//===============
const P = Buffer.from(
'176397dc01ab6f5a28eee4f15692ff6c86770f54efc8ad47bdf0f84d1881a87fa6fcf9161232c9b2a5e631c32e1bc47476f64a90a7ddafbadac0e9aa5530d6eb10b36d44cd8a1d20d35f69bc43509a34488480ecb7db962d5eb54c23954f060c2b7b0d491c13ea88d48d7d622a2ce56a073b40b4d84ea3051a658efe42097139227ee7c19814c2e1ca6703c5acb627a9e3578f6852663c53199d158bf4a4aed9792f896e3e25299ebe5cbfcee0f7d7df58a2fa240e1e9961cb8c021f7a64d53a359b70e237f53f5d85a051750af3fd7c94d0086b04c74593b0de8300b15b87b8597841fb0bf23326c6bba19c9136d14bd2cccfb93821116072e8ed82733d9f46',
'hex',
);
//===============
function powP(k: number): Uint8Array {
const r = new Uint8Array(256);
for (let i = 0; i < 256; i++) r[i] = i;
for (let n = 0; n < k; n++) {
const t = new Uint8Array(256);
for (let i = 0; i < 256; i++) t[i] = r[P[i]];
r.set(t);
}
return r;
}
//===============
const P3 = powP(3);
const P5 = powP(5);
const P7 = powP(7);
const P9 = powP(9);
//===============
function mkT(t0: Uint8Array, t1: Uint8Array, t2: Uint8Array, t3: Uint8Array) {
return function (x: number): number {
return (
((t0[x & 0xff] << 24) |
(t1[(x >>> 8) & 0xff] << 16) |
(t2[(x >>> 16) & 0xff] << 8) |
t3[(x >>> 24) & 0xff]) >>>
0
);
};
}
//===============
const T3 = mkT(P3, P5, P7, P9);
const T5 = mkT(P5, P7, P9, P3);
const T7 = mkT(P7, P9, P3, P5);
const T9 = mkT(P9, P3, P5, P7);
//===============
export function E(k: Uint32Array, iw: Uint32Array): Uint32Array {
const w = new Uint32Array(27);
const ow = new Uint32Array(4);
let x0 = 0;
x0 = 0;
w[0] = iw[x0 >> 2];
w[22] = w[0];
x0 = 4;
w[0] = iw[x0 >> 2];
w[23] = w[0];
x0 = 8;
w[0] = iw[x0 >> 2];
w[24] = w[0];
x0 = 12;
w[0] = iw[x0 >> 2];
w[8] = k[0];
w[25] = w[0];
w[0] = (w[8] + w[22]) >>> 0;
w[0] = T3(w[0]);
w[8] = k[1];
w[23] = (w[0] ^ w[23]) >>> 0;
w[0] = (w[8] + w[25]) >>> 0;
w[0] = T5(w[0]);
w[8] = k[2];
w[24] = (w[0] ^ w[24]) >>> 0;
w[0] = (w[8] + w[23]) >>> 0;
w[0] = T7(w[0]);
w[8] = k[3];
w[9] = (w[24] + w[23]) >>> 0;
w[22] = (w[22] - w[0]) >>> 0;
w[0] = (w[9] + w[8]) >>> 0;
w[0] = T9(w[0]);
w[8] = k[4];
w[9] = (w[0] ^ 1) >>> 0;
w[24] = (w[24] - w[9]) >>> 0;
w[23] = (w[9] + w[23]) >>> 0;
w[0] = (w[24] + w[8]) >>> 0;
w[0] = T7(w[0]);
w[8] = k[5];
w[25] = (w[0] + w[25]) >>> 0;
w[0] = (w[8] + w[22]) >>> 0;
w[0] = T5(w[0]);
w[8] = k[6];
w[23] = (w[0] ^ w[23]) >>> 0;
w[0] = (w[8] + w[25]) >>> 0;
w[0] = T3(w[0]);
w[8] = k[7];
w[24] = (w[0] ^ w[24]) >>> 0;
w[0] = (w[8] + w[23]) >>> 0;
w[0] = T3(w[0]);
w[8] = k[0];
w[25] = (w[0] ^ w[25]) >>> 0;
w[0] = (w[8] + w[24]) >>> 0;
w[0] = T5(w[0]);
w[8] = k[1];
w[22] = (w[0] ^ w[22]) >>> 0;
w[0] = (w[8] + w[25]) >>> 0;
w[0] = T7(w[0]);
w[8] = k[2];
w[9] = (w[22] + w[25]) >>> 0;
w[23] = (w[23] - w[0]) >>> 0;
w[0] = (w[9] + w[8]) >>> 0;
w[0] = T9(w[0]);
w[8] = k[3];
w[9] = (w[0] ^ 2) >>> 0;
w[22] = (w[22] - w[9]) >>> 0;
w[25] = (w[9] + w[25]) >>> 0;
w[0] = (w[22] + w[8]) >>> 0;
w[0] = T7(w[0]);
w[8] = k[4];
w[24] = (w[0] + w[24]) >>> 0;
w[0] = (w[8] + w[23]) >>> 0;
w[0] = T5(w[0]);
w[8] = k[5];
w[25] = (w[0] ^ w[25]) >>> 0;
w[0] = (w[8] + w[24]) >>> 0;
w[0] = T3(w[0]);
w[8] = k[6];
w[22] = (w[0] ^ w[22]) >>> 0;
w[0] = (w[8] + w[25]) >>> 0;
w[0] = T3(w[0]);
w[8] = k[7];
w[24] = (w[0] ^ w[24]) >>> 0;
w[0] = (w[8] + w[22]) >>> 0;
w[0] = T5(w[0]);
w[8] = k[0];
w[23] = (w[0] ^ w[23]) >>> 0;
w[0] = (w[8] + w[24]) >>> 0;
w[0] = T7(w[0]);
w[8] = k[1];
w[9] = (w[23] + w[24]) >>> 0;
w[25] = (w[25] - w[0]) >>> 0;
w[0] = (w[9] + w[8]) >>> 0;
w[0] = T9(w[0]);
w[8] = k[2];
w[9] = (w[0] ^ 3) >>> 0;
w[23] = (w[23] - w[9]) >>> 0;
w[24] = (w[9] + w[24]) >>> 0;
w[0] = (w[23] + w[8]) >>> 0;
w[0] = T7(w[0]);
w[8] = k[3];
w[22] = (w[0] + w[22]) >>> 0;
w[0] = (w[8] + w[25]) >>> 0;
w[0] = T5(w[0]);
w[8] = k[4];
w[24] = (w[0] ^ w[24]) >>> 0;
w[0] = (w[8] + w[22]) >>> 0;
w[0] = T3(w[0]);
w[8] = k[5];
w[23] = (w[0] ^ w[23]) >>> 0;
w[0] = (w[8] + w[24]) >>> 0;
w[0] = T3(w[0]);
w[8] = k[6];
w[22] = (w[0] ^ w[22]) >>> 0;
w[0] = (w[8] + w[23]) >>> 0;
w[0] = T5(w[0]);
w[8] = k[7];
w[25] = (w[0] ^ w[25]) >>> 0;
w[0] = (w[8] + w[22]) >>> 0;
w[0] = T7(w[0]);
w[8] = k[0];
w[9] = (w[25] + w[22]) >>> 0;
w[24] = (w[24] - w[0]) >>> 0;
w[0] = (w[9] + w[8]) >>> 0;
w[0] = T9(w[0]);
w[8] = k[1];
w[9] = (w[0] ^ 4) >>> 0;
w[25] = (w[25] - w[9]) >>> 0;
w[22] = (w[9] + w[22]) >>> 0;
w[0] = (w[25] + w[8]) >>> 0;
w[0] = T7(w[0]);
w[8] = k[2];
w[23] = (w[0] + w[23]) >>> 0;
w[0] = (w[8] + w[24]) >>> 0;
w[0] = T5(w[0]);
w[8] = k[3];
w[22] = (w[0] ^ w[22]) >>> 0;
w[0] = (w[8] + w[23]) >>> 0;
w[0] = T3(w[0]);
w[8] = k[4];
w[25] = (w[0] ^ w[25]) >>> 0;
w[0] = (w[8] + w[22]) >>> 0;
w[0] = T3(w[0]);
w[8] = k[5];
w[23] = (w[0] ^ w[23]) >>> 0;
w[0] = (w[8] + w[25]) >>> 0;
w[0] = T5(w[0]);
w[8] = k[6];
w[24] = (w[0] ^ w[24]) >>> 0;
w[0] = (w[8] + w[23]) >>> 0;
w[0] = T7(w[0]);
w[8] = k[7];
w[9] = (w[24] + w[23]) >>> 0;
w[22] = (w[22] - w[0]) >>> 0;
w[0] = (w[9] + w[8]) >>> 0;
w[0] = T9(w[0]);
w[9] = k[0];
w[8] = 5;
w[8] = (w[0] ^ w[8]) >>> 0;
w[24] = (w[24] - w[8]) >>> 0;
w[0] = (w[24] + w[9]) >>> 0;
w[23] = (w[8] + w[23]) >>> 0;
w[0] = T7(w[0]);
w[8] = k[1];
w[25] = (w[0] + w[25]) >>> 0;
w[0] = (w[8] + w[22]) >>> 0;
w[0] = T5(w[0]);
w[8] = k[2];
w[23] = (w[0] ^ w[23]) >>> 0;
w[0] = (w[8] + w[25]) >>> 0;
w[0] = T3(w[0]);
w[8] = k[3];
w[24] = (w[0] ^ w[24]) >>> 0;
w[0] = (w[8] + w[23]) >>> 0;
w[0] = T3(w[0]);
w[8] = k[4];
w[25] = (w[0] ^ w[25]) >>> 0;
w[0] = (w[8] + w[24]) >>> 0;
w[0] = T5(w[0]);
w[8] = k[5];
w[22] = (w[0] ^ w[22]) >>> 0;
w[0] = (w[8] + w[25]) >>> 0;
w[0] = T7(w[0]);
w[8] = k[6];
w[9] = (w[22] + w[25]) >>> 0;
w[23] = (w[23] - w[0]) >>> 0;
w[0] = (w[9] + w[8]) >>> 0;
w[0] = T9(w[0]);
w[8] = k[7];
w[9] = (w[0] ^ 6) >>> 0;
w[22] = (w[22] - w[9]) >>> 0;
w[25] = (w[9] + w[25]) >>> 0;
w[0] = (w[22] + w[8]) >>> 0;
w[0] = T7(w[0]);
w[8] = k[0];
w[24] = (w[0] + w[24]) >>> 0;
w[0] = (w[8] + w[23]) >>> 0;
w[0] = T5(w[0]);
w[8] = k[1];
w[25] = (w[0] ^ w[25]) >>> 0;
w[0] = (w[8] + w[24]) >>> 0;
w[0] = T3(w[0]);
w[8] = k[2];
w[22] = (w[0] ^ w[22]) >>> 0;
w[0] = (w[8] + w[25]) >>> 0;
w[0] = T3(w[0]);
w[8] = k[3];
w[24] = (w[0] ^ w[24]) >>> 0;
w[0] = (w[8] + w[22]) >>> 0;
w[0] = T5(w[0]);
w[8] = k[4];
w[23] = (w[0] ^ w[23]) >>> 0;
w[0] = (w[8] + w[24]) >>> 0;
w[0] = T7(w[0]);
w[8] = k[5];
w[9] = (w[23] + w[24]) >>> 0;
w[25] = (w[25] - w[0]) >>> 0;
w[0] = (w[9] + w[8]) >>> 0;
w[0] = T9(w[0]);
w[8] = k[6];
w[9] = (w[0] ^ 7) >>> 0;
w[23] = (w[23] - w[9]) >>> 0;
w[24] = (w[9] + w[24]) >>> 0;
w[0] = (w[23] + w[8]) >>> 0;
w[0] = T7(w[0]);
w[8] = k[7];
w[22] = (w[0] + w[22]) >>> 0;
w[0] = (w[8] + w[25]) >>> 0;
w[0] = T5(w[0]);
w[8] = k[0];
w[24] = (w[0] ^ w[24]) >>> 0;
w[0] = (w[8] + w[22]) >>> 0;
w[0] = T3(w[0]);
w[8] = k[1];
w[23] = (w[0] ^ w[23]) >>> 0;
w[0] = (w[8] + w[24]) >>> 0;
w[0] = T3(w[0]);
w[8] = k[2];
w[26] = (w[0] ^ w[22]) >>> 0;
w[0] = (w[8] + w[23]) >>> 0;
w[0] = T5(w[0]);
w[8] = k[3];
w[25] = (w[0] ^ w[25]) >>> 0;
w[0] = (w[8] + w[26]) >>> 0;
w[0] = T7(w[0]);
w[8] = k[4];
w[9] = (w[25] + w[26]) >>> 0;
w[22] = (w[24] - w[0]) >>> 0;
w[0] = (w[9] + w[8]) >>> 0;
w[0] = T9(w[0]);
w[8] = k[5];
w[9] = (w[0] ^ 8) >>> 0;
w[25] = (w[25] - w[9]) >>> 0;
w[24] = (w[9] + w[26]) >>> 0;
w[0] = (w[25] + w[8]) >>> 0;
w[0] = T7(w[0]);
w[8] = k[6];
w[23] = (w[0] + w[23]) >>> 0;
w[0] = (w[8] + w[22]) >>> 0;
w[0] = T5(w[0]);
w[8] = k[7];
w[24] = (w[0] ^ w[24]) >>> 0;
w[0] = (w[8] + w[23]) >>> 0;
w[0] = T3(w[0]);
w[25] = (w[0] ^ w[25]) >>> 0;
x0 = 0;
w[1] = w[23];
ow[x0 >> 2] = w[1];
x0 = 4;
w[1] = w[25];
ow[x0 >> 2] = w[1];
x0 = 8;
w[1] = w[24];
ow[x0 >> 2] = w[1];
x0 = 12;
w[1] = w[22];
ow[x0 >> 2] = w[1];
return ow;
}
//===============
const KEY = Buffer.from(
'35b6c832c7a4e18175ea7e3548420a6ede046cb8eaa5b8f5425165c5ec656e8f',
'hex',
);
const DEVICE_TOKEN = Buffer.from('a10109d34a13cdc352a72b01afff559b', 'hex');
export const DEFAULT_ANDROID_ID = '900830ae006b9553';
const PACKAGE_NAME = 'com.tikboost.fantik';
const VERSION_NAME = '1.15.10';
const VERSION_CODE = 609;
const FLAG7 = 0;
//===============
function varint(n: number): Buffer {
n = Math.floor(n);
const out: number[] = [];
while (n > 0x7f) {
out.push((n & 0x7f) | 0x80);
n >>>= 7;
}
out.push(n);
return Buffer.from(out);
}
//===============
function fieldVarint(num: number, value: number): Buffer {
return Buffer.concat([varint((num << 3) | 0), varint(value)]);
}
//===============
function fieldBytes(num: number, data: Buffer): Buffer {
return Buffer.concat([varint((num << 3) | 2), varint(data.length), data]);
}
//===============
function md5(buf: Buffer): Buffer {
return crypto.createHash('md5').update(buf).digest();
}
//===============
export function buildPlaintext(
url: string,
body?: string | Buffer | null,
tsSeconds: number = Math.floor(Date.now() / 1000),
androidId: string = DEFAULT_ANDROID_ID,
): Buffer {
const parts = [
fieldVarint(1, tsSeconds),
fieldBytes(2, DEVICE_TOKEN),
fieldBytes(3, Buffer.from(androidId, 'utf8')),
fieldBytes(4, Buffer.from(PACKAGE_NAME, 'utf8')),
fieldBytes(5, Buffer.from(VERSION_NAME, 'utf8')),
fieldVarint(6, VERSION_CODE),
fieldVarint(7, FLAG7),
fieldBytes(8, Buffer.from(url, 'utf8')),
];
if (body !== null && body !== undefined) {
parts.push(
fieldBytes(
9,
md5(Buffer.isBuffer(body) ? body : Buffer.from(String(body), 'utf8')),
),
);
}
return Buffer.concat(parts);
}
//===============
function keyWords(key: Buffer): Uint32Array {
const k = new Uint32Array(8);
for (let i = 0; i < 8; i++) k[i] = key.readUInt32LE(i * 4);
return k;
}
//===============
function encryptBlock(kw: Uint32Array, block: Buffer): Buffer {
const iw = new Uint32Array(4);
for (let i = 0; i < 4; i++) iw[i] = block.readUInt32LE(i * 4);
const out = E(kw, iw);
const b = Buffer.alloc(16);
for (let i = 0; i < 4; i++) b.writeUInt32LE(out[i] >>> 0, i * 4);
return b;
}
//===============
function cfbEncrypt(kw: Uint32Array, iv: Buffer, plaintext: Buffer): Buffer {
const out = Buffer.alloc(plaintext.length);
let prev = iv;
for (let off = 0; off < plaintext.length; off += 16) {
const ks = encryptBlock(kw, prev);
const n = Math.min(16, plaintext.length - off);
for (let i = 0; i < n; i++) out[off + i] = plaintext[off + i] ^ ks[i];
prev = out.subarray(off, off + 16);
}
return out;
}
//===============
export interface SignDeterministicOptions {
url?: string;
body?: string | Buffer | null;
tsSeconds?: number;
iv?: Buffer;
androidId?: string;
}
//===============
export function signDeterministic(opts: SignDeterministicOptions = {}): string {
const url = opts.url ?? '';
const ts = opts.tsSeconds ?? Math.floor(Date.now() / 1000);
const iv = opts.iv ?? crypto.randomBytes(16);
if (iv.length !== 16) {
throw new Error('IV must be exactly 16 bytes');
}
const pt = buildPlaintext(url, opts.body, ts, opts.androidId ?? DEFAULT_ANDROID_ID);
return Buffer.concat([iv, cfbEncrypt(keyWords(KEY), iv, pt)]).toString('hex');
}
//===============
export function sign(url = '', body?: string | Buffer | null, androidId?: string): string {
return signDeterministic({ url, body, androidId });
}
