import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

const account = 'abhisheksharmaug25-ship-it';
const dayMs = 86_400_000;
const destination = process.argv[2] ?? 'assets/activity.svg';
const today = new Date().toISOString().slice(0, 10);
const colors = [
  ['#283351', '#222b46', '#1c2540'],
  ['#669bf0', '#4675c0', '#334d8e'],
  ['#75d3fb', '#479ec8', '#346caa'],
  ['#73ead6', '#3fb9af', '#288085'],
  ['#c49dff', '#9561dc', '#6245a9'],
];

function dateAt(origin, offset) {
  return new Date(Date.parse(origin) + offset * dayMs).toISOString().slice(0, 10);
}

function parseCalendar(html) {
  const accessibleCounts = new Map();
  for (const match of html.matchAll(/<tool-tip\b([^>]*)>([\s\S]*?)<\/tool-tip>/gi)) {
    const target = match[1].match(/\bfor="([^"]+)"/)?.[1];
    const label = match[2].trim();
    const number = label.match(/^([\d,]+)\s+contributions?\b/i)?.[1];
    if (target && /^no\s+contributions?\b/i.test(label)) accessibleCounts.set(target, 0);
    if (target && number) accessibleCounts.set(target, Number(number.replaceAll(',', '')));
  }

  const days = new Map();
  for (const [tag] of html.matchAll(/<td\b[^>]*\bdata-date="\d{4}-\d{2}-\d{2}"[^>]*>/gi)) {
    const date = tag.match(/\bdata-date="([^"]+)"/)[1];
    const level = Number(tag.match(/\bdata-level="([0-4])"/)?.[1] ?? -1);
    if (level < 0 || date > today) continue;
    const id = tag.match(/\bid="([^"]+)"/)?.[1];
    days.set(date, { level, count: level === 0 ? 0 : accessibleCounts.get(id) });
  }
  if (days.size < 300) throw new Error(`GitHub calendar returned only ${days.size} days. Existing artwork was kept.`);
  const windowStart = dateAt(today, -364);
  return new Map([...days].filter(([date]) => date >= windowStart));
}

async function loadCalendar() {
  const url = `https://github.com/users/${account}/contributions`;
  const response = await fetch(url, {
    headers: { 'Accept-Language': 'en-US', 'User-Agent': 'github-profile-contribution-art' },
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) throw new Error(`GitHub calendar returned HTTP ${response.status}`);
  return parseCalendar(await response.text());
}

function tower(x, y, level) {
  const [roof, right, left] = colors[level];
  const top = y - [2, 14, 27, 43, 61][level];
  return `<path fill="${left}" d="M${x} ${top}l8 4v${y - top}l-8 -4z"/><path fill="${right}" d="M${x + 8} ${top + 4}l6 -4v${y - top}l-6 4z"/><path fill="${roof}" d="M${x} ${top}l6 -4 8 4 -6 4z"/>`;
}

function fishTrail(calendar) {
  const route = [];
  for (let row = 0; row < 7; row++) {
    for (let step = 0; step < 28; step++) {
      const col = row % 2 ? 27 - step : step;
      route.push({ x: 56 + col * 31, y: 456 + row * 16, day: calendar[col * 7 + row] });
    }
  }

  const duration = 28;
  const mark = ({ x, y, day }, index, motion) => {
    if (!day) return '';
    if (day.level) return `<rect x="${x - 3}" y="${y - 3}" width="6" height="6" rx="2" fill="${colors[day.level][0]}"/>`;
    if (motion && index === 0) return '';
    const time = (index / route.length).toFixed(5);
    const eat = motion ? `<animate attributeName="opacity" calcMode="discrete" values="1;0" keyTimes="0;${time}" dur="${duration}s" repeatCount="indefinite"/>` : '';
    return `<circle cx="${x}" cy="${y}" r="3" fill="none" stroke="#8492b4">${eat}</circle>`;
  };

  const positions = [...route, route.at(-1)].map(({ x, y }) => `${x} ${y}`).join(';');
  const turns = route.map((_, index) => Math.floor(index / 28) % 2 ? '-1 1' : '1 1').join(';');
  const frames = route.map((day, index) => mark(day, index, true)).join('');
  const staticMarks = route.map((day, index) => mark(day, index, false)).join('');
  return `<g class="static-trail">${staticMarks}</g><g class="animated-trail">${frames}<g transform="translate(56 456)"><animateTransform attributeName="transform" type="translate" values="${positions}" dur="${duration}s" repeatCount="indefinite"/><g><animateTransform attributeName="transform" type="scale" calcMode="discrete" values="${turns}" dur="${duration}s" repeatCount="indefinite"/><path d="M9 0C4 -8 -4 -7 -8 -2L-13 -6v12l5 -4C-4 7 4 8 9 0Z" fill="#ffd477"/><circle cx="4" cy="-2" r="1.3" fill="#18162c"/></g></g></g>`;
}

function render(days) {
  const dates = [...days.keys()].sort();
  const end = dates.at(-1);
  const start = dateAt(end, -new Date(end).getUTCDay() - 52 * 7);
  const ordered = Array.from({ length: 53 * 7 }, (_, slot) => days.get(dateAt(start, slot)));
  const city = ordered.flatMap((day, slot) => {
    if (!day) return [];
    const week = Math.floor(slot / 7);
    const weekday = slot % 7;
    return [{ x: 84 + week * 14 + weekday * 12, y: 218 + week * 1.6 + weekday * 9, level: day.level }];
  }).sort((a, b) => a.y - b.y).map(({ x, y, level }) => tower(x, Math.round(y), level)).join('');

  const knownCounts = [...days.values()].every(({ count }) => Number.isFinite(count));
  const total = [...days.values()].reduce((sum, day) => sum + (day.count ?? 0), 0);
  const activeDays = [...days.values()].filter(({ level }) => level > 0).length;
  const stats = `${knownCounts ? `${new Intl.NumberFormat('en-US').format(total)} contributions  ·  ` : ''}${activeDays} active days`;
  const period = `${dates[0]} — ${end}`;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="591" viewBox="0 0 960 591" role="img" aria-labelledby="title desc">
  <title id="title">Contribution city and fish trail</title><desc id="desc">GitHub activity for the past year. ${stats}. Taller buildings indicate more activity. The fish removes only zero-contribution dots.</desc>
  <defs><linearGradient id="night" x2="1" y2="1" gradientUnits="objectBoundingBox"><stop stop-color="#111a2c"/><stop offset="1" stop-color="#221936"/></linearGradient><linearGradient id="water"><stop stop-color="#111f36"/><stop offset="1" stop-color="#271c41"/></linearGradient></defs>
  <style>.static-trail { display:none } @media (prefers-reduced-motion: reduce) { .static-trail { display:inline } .animated-trail { display:none } }</style>
  <rect x=".5" y=".5" width="959" height="384" rx="20" fill="url(#night)" stroke="#40486b"/>
  <rect x=".5" y="394.5" width="959" height="196" rx="20" fill="url(#water)" stroke="#40486b"/>
  <g font-family="system-ui, Segoe UI, sans-serif">
    <text x="38" y="42" fill="#8ae5d9" font-size="14" font-weight="700" letter-spacing="1.5">GITHUB ACTIVITY · PAST YEAR</text>
    <text x="37" y="91" fill="#f7f5ff" font-size="38" font-weight="700">Contribution city</text>
    <text x="38" y="120" fill="#c2c9e3" font-size="18">${stats}</text>
    <text x="922" y="42" fill="#a5aed1" font-size="15" text-anchor="end">${period}</text>
    <text x="38" y="430" fill="#f7f5ff" font-size="22" font-weight="650">Fish trail</text>
    <text x="922" y="429" fill="#c2c9e3" font-size="15" text-anchor="end">Recent weeks · Hollow dots are empty days</text>
  </g>
  <path d="M80 213 L824 296 L903 358 L149 274 Z" fill="#151b36" stroke="#44456f"/>
  ${city}
  ${fishTrail(ordered.slice(-28 * 7))}
</svg>\n`;
}

const days = await loadCalendar();
await mkdir(dirname(destination), { recursive: true });
await writeFile(destination, render(days));
