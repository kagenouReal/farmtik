const NS = "http://www.w3.org/2000/svg";
const DEFS = `<defs>
<filter id="bgn-torn" x="-5%" y="-25%" width="110%" height="150%"><feTurbulence type="fractalNoise" baseFrequency="0.03 0.4" numOctaves="2" seed="7" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="14"/></filter>
<filter id="bgn-soft" x="-5%" y="-30%" width="110%" height="160%"><feGaussianBlur stdDeviation="7"/></filter>
<linearGradient id="bgn-under" x1="0" y1="0" x2="1" y2="1"><stop offset="0" style="stop-color:var(--bg-under)"/><stop offset="1" style="stop-color:var(--bg-under);stop-opacity:.8"/></linearGradient>
<pattern id="bgn-dots" width="8" height="8" patternUnits="userSpaceOnUse"><circle cx="4" cy="4" r="1.9" class="a4"/></pattern>
<g id="bgn-l" class="a3"><rect width="150" height="5" rx="2"/><rect y="12" width="140" height="5" rx="2"/><rect y="24" width="150" height="5" rx="2"/><rect y="36" width="120" height="5" rx="2"/><rect y="48" width="145" height="5" rx="2"/><rect y="60" width="130" height="5" rx="2"/><rect y="72" width="146" height="5" rx="2"/></g>
</defs>`;
type Block = "headline" | "paint" | "paragraph" | "halftone" | "divider";
//===============
function rng(seed: number) {
return () => {
seed |= 0;
seed = seed + 1831565813 | 0;
let value = Math.imul(seed ^ seed >>> 15, 1 | seed);
value = value + Math.imul(value ^ value >>> 7, 61 | value) ^ value;
return ((value ^ value >>> 14) >>> 0) / 4294967296;
};
}
//===============
function addSvgElement<K extends keyof SVGElementTagNameMap>(
name: K,
attributes: Record<string, string>,
parent?: SVGElement,
): SVGElementTagNameMap[K] {
const element = document.createElementNS(NS, name);
for (const [key, value] of Object.entries(attributes)) {
element.setAttribute(key, value);
}
parent?.appendChild(element);
return element;
}
//===============
export function initNewsBackground(): () => void {
const root = document.getElementById("bg-news");
if (!root) {
  return () => {};
}
const backgroundRoot = root;
let currentWidth = 0;
let currentHeight = 0;
let timer = 0;
function build() {
const width = Math.max(document.documentElement.clientWidth, 1);
const height = Math.min(Math.max(window.innerHeight, window.screen.height || 0), 3200);
currentWidth = width;
currentHeight = height;
const stripeHeight = width < 600 ? 96 : width < 1000 ? 120 : 150;
const pitch = stripeHeight * .88;
const rowCount = Math.ceil(height / pitch) + 2;
const random = rng(7);
const tilt = width < 1000 ? 1 : .55;
const svg = addSvgElement("svg", {
width: String(width),
height: String(height),
viewBox: `0 0 ${width} ${height}`,
"aria-hidden": "true",
});
svg.innerHTML = DEFS;
addSvgElement("rect", { width: String(width), height: String(height), fill: "url(#bgn-under)" }, svg);
for (let row = 0; row < rowCount; row++) {
const centerY = row * pitch + stripeHeight * .3;
const angle = (row % 2 ? 1 : -1) * (1.6 + random() * 2.4) * tilt;
const group = addSvgElement("g", {
transform: `rotate(${angle.toFixed(2)} ${width / 2} ${centerY})`,
}, svg);
const x0 = -width * .25;
const stripeWidth = width * 1.5;
const y0 = centerY - stripeHeight / 2;
addSvgElement("rect", {
x: String(x0), y: String(y0 + 8), width: String(stripeWidth), height: String(stripeHeight),
class: "sh", filter: "url(#bgn-soft)",
}, group);
addSvgElement("rect", {
x: String(x0), y: String(y0), width: String(stripeWidth), height: String(stripeHeight),
class: `s${row % 3}`, filter: "url(#bgn-torn)",
}, group);
const art = addSvgElement("g", { class: "art" }, group);
const scale = stripeHeight * .62 / 150;
const top = centerY - 75 * scale;
let x = 10 - random() * 120;
let last: Block | null = null;
while (x < width + 40) {
const roll = random();
let type: Block =
roll < .28 ? "headline" :
roll < .52 ? "paint" :
roll < .76 ? "paragraph" :
roll < .9 ? "halftone" : "divider";
if (type === last) {
type = type === "paragraph" ? "headline" : "paragraph";
}
let step: number;
if (type === "headline") {
const w = (150 + random() * 170) * scale;
addSvgElement("rect", { x: String(x), y: String(top + 8 * scale), width: String(w), height: String(44 * scale), rx: String(5 * scale), class: "a4" }, art);
addSvgElement("rect", { x: String(x), y: String(top + 60 * scale), width: String(w * .68), height: String(44 * scale), rx: String(5 * scale), class: "a4" }, art);
addSvgElement("rect", { x: String(x), y: String(top + 116 * scale), width: String(w * .9), height: String(9 * scale), rx: String(4 * scale), class: "a2" }, art);
step = w;
} else if (type === "paint") {
const w = (110 + random() * 110) * scale;
const sweep = (random() - .5) * 36 * scale;
for (let b = 0; b < 8; b++) {
const y = top + (14 + b * 15) * scale;
const sx = x + random() * w * .08;
const ex = x + w - random() * w * .3;
const bend = (random() - .5) * 18 * scale;
addSvgElement("path", {
d: `M${sx.toFixed(1)} ${y.toFixed(1)}Q${((sx + ex) / 2).toFixed(1)} ${(y + sweep / 2 + bend).toFixed(1)} ${ex.toFixed(1)} ${(y + sweep).toFixed(1)}`,
fill: "none",
"stroke-linecap": "round",
"stroke-width": (1.4 + random() * 3).toFixed(2),
"stroke-opacity": (.35 + random() * .65).toFixed(2),
style: "stroke:var(--bg-art)",
}, art);
}
step = w;
} else if (type === "paragraph") {
step = 150 * scale;
addSvgElement("use", { href: "#bgn-l", transform: `translate(${x} ${top + 10 * scale}) scale(${scale})` }, art);
} else if (type === "halftone") {
step = 120 * scale;
addSvgElement("rect", {
width: "120", height: "150", fill: "url(#bgn-dots)",
transform: `translate(${x} ${top}) scale(${scale})`,
}, art);
} else {
step = 2;
addSvgElement("rect", { x: String(x), y: String(top - 4 * scale), width: "2", height: String(158 * scale), class: "a3" }, art);
}
last = type;
x += step + 26 + random() * 44;
}
}
backgroundRoot.replaceChildren(svg);
}
build();
const onResize = () => {
window.clearTimeout(timer);
timer = window.setTimeout(() => {
if (document.documentElement.clientWidth !== currentWidth || window.innerHeight > currentHeight) {
build();
}
}, 150);
};
window.addEventListener("resize", onResize);
return () => {
window.removeEventListener("resize", onResize);
window.clearTimeout(timer);
backgroundRoot.replaceChildren();
};
}
