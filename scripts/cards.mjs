// Generates the profile cards in /cards from live GitHub data.
// Run by .github/workflows/cards.yml. Local preview: SAMPLE=1 node scripts/cards.mjs
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const LOGIN = process.env.GH_LOGIN || 'Shahikjahan100';
const OUT = path.resolve('cards');

// ---------- what the cards say about you (edit freely) ----------
const PROFILE = {
  name: 'Muhammad Shahik Jahan',
  handle: 'shahikjahan100',
  role: 'Flutter & SaaS engineer',
  tagline: 'I build white-label platforms that ship one codebase to every store.',
  host: 'DYO App | WASA Rajanpur',
  location: 'Pakistan',
  about: 'One codebase, 25+ branded apps, 50,000+ users.',
  website: 'shahikjahan100.github.io',
  linkedin: 'in/shahik-jahan-370570260',
  chips: ['Flutter', 'Dart', 'Firebase', 'Node.js', 'React'],
  shipped: '25+',
  users: '50K+',
};
const PROJECTS = [
  { repo: 'langswitch', desc: 'Per-app language switching for Flutter on Android and iOS. Published on pub.dev.' },
  { repo: 'Shahikjahan100.github.io', title: 'portfolio', desc: 'My portfolio: WebGL shader, GSAP motion and generative music, no framework.' },
  { repo: 'FYP-AI-POWERED-ASSESSMENT', title: 'ai-assessment', desc: 'AI-powered assessment module, built as my final year project.' },
  { repo: 'CARWASH-FINAL', title: 'carwash-lights', desc: 'Flutter app that drives car-wash lighting hardware, with an admin side.' },
];

// ---------- palette ----------
const C = {
  bg: '#15120F', panel: '#1C1814', panel2: '#231F1A', line: '#3A332C', line2: '#2C2621',
  champ: '#E8D5B7', bone: '#EFE9DF', dust: '#8C7D66', dim: '#62584B',
  teal: '#5E7C79', tealHi: '#8FB3AE', amber: '#D9A85B',
};
const MONO = "ui-monospace,SFMono-Regular,'SF Mono',Menlo,Consolas,'Liberation Mono',monospace";
const SANS = "-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif";
const LEVELS = ['#26221E', '#34504D', '#4F7470', '#86AAA4', '#E8D5B7'];

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const fmt = (n) => n.toLocaleString('en-US');
const short = (n) => (n >= 1000 ? (n / 1000).toFixed(n >= 10000 ? 0 : 1).replace(/\.0$/, '') + 'K' : String(n));
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dlabel = (iso) => { const [, m, d] = iso.split('-'); return `${MON[+m - 1]} ${+d}`; };

// ---------- data ----------
async function gql(query, variables) {
  const r = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { Authorization: `bearer ${process.env.GITHUB_TOKEN}`, 'Content-Type': 'application/json', 'User-Agent': 'profile-cards' },
    body: JSON.stringify({ query, variables }),
  });
  const j = await r.json();
  if (j.errors) throw new Error(JSON.stringify(j.errors));
  return j.data;
}

async function loadLive() {
  const d = await gql(`query($login:String!){ user(login:$login){
    name createdAt avatarUrl(size:256) followers{totalCount}
    repositories(ownerAffiliations:OWNER, privacy:PUBLIC, first:100, orderBy:{field:PUSHED_AT,direction:DESC}){
      totalCount
      nodes{ name description stargazerCount isFork
        primaryLanguage{name color}
        languages(first:6, orderBy:{field:SIZE,direction:DESC}){ edges{ size node{name} } }
        defaultBranchRef{ target{ ... on Commit { history(first:3){ nodes{ messageHeadline } } } } } } }
    contributionsCollection{ contributionCalendar{ totalContributions weeks{ contributionDays{ date contributionCount } } } }
  }}`, { login: LOGIN });
  const u = d.user;
  const nodes = u.repositories.nodes;
  const own = nodes.filter((r) => !r.isFork);
  const langs = {};
  // rank by how many repos use a language as their main one (ignores vendored code)
  for (const r of own) {
    const p = r.primaryLanguage?.name;
    if (!p) continue;
    const sz = r.languages.edges.find((e) => e.node.name === p)?.size || 0;
    langs[p] = langs[p] || [0, 0];
    langs[p][0]++; langs[p][1] += sz;
  }
  const commits = [];
  for (const r of own.slice(0, 8)) for (const c of r.defaultBranchRef?.target?.history?.nodes || []) {
    if (!/^(Refresh profile cards|Merge )/.test(c.messageHeadline)) commits.push(c.messageHeadline);
  }
  const avatar = Buffer.from(await (await fetch(u.avatarUrl)).arrayBuffer());
  return {
    login: LOGIN, name: u.name || PROFILE.name, createdAt: u.createdAt, followers: u.followers.totalCount,
    repoCount: u.repositories.totalCount,
    days: u.contributionsCollection.contributionCalendar.weeks.flatMap((w) => w.contributionDays).map((x) => ({ date: x.date, count: x.contributionCount })),
    repos: nodes.map((r) => ({ name: r.name, stars: r.stargazerCount, lang: r.primaryLanguage?.name || '', langColor: r.primaryLanguage?.color || C.dust, description: r.description || '' })),
    languages: Object.entries(langs).sort((a, b) => b[1][0] - a[1][0] || b[1][1] - a[1][1]),
    totalStars: own.reduce((s, r) => s + r.stargazerCount, 0),
    commits, avatar,
  };
}

async function loadSample() {
  const d = JSON.parse(await fs.readFile('scripts/sample.json', 'utf8'));
  d.avatar = await fs.readFile('scripts/sample-avatar.jpg');
  return d;
}

function stats(days) {
  const total = days.reduce((s, d) => s + d.count, 0);
  const active = days.filter((d) => d.count > 0).length;
  let busiest = days[0];
  for (const d of days) if (d.count >= busiest.count) busiest = d;
  let longest = 0, run = 0;
  for (const d of days) { run = d.count > 0 ? run + 1 : 0; longest = Math.max(longest, run); }
  let i = days.length - 1;
  if (days[i].count === 0) i--; // today may not have activity yet
  let current = 0;
  for (; i >= 0 && days[i].count > 0; i--) current++;
  const last90 = days.slice(-90);
  let best90 = last90[0];
  for (const d of last90) if (d.count >= best90.count) best90 = d;
  return {
    total, active, busiest, longest, current, last90, best90,
    total90: last90.reduce((s, d) => s + d.count, 0),
    active90: last90.filter((d) => d.count > 0).length,
    max: Math.max(1, ...days.map((d) => d.count)),
  };
}

function level(count, max) {
  if (count === 0) return 0;
  const q = count / max;
  return q > 0.55 ? 4 : q > 0.3 ? 3 : q > 0.12 ? 2 : 1;
}

function uptime(createdAt) {
  const a = new Date(createdAt), b = new Date();
  let m = (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth());
  if (b.getDate() < a.getDate()) m--;
  const y = Math.floor(m / 12); m %= 12;
  return `${y} year${y === 1 ? '' : 's'}, ${m} month${m === 1 ? '' : 's'} on GitHub`;
}

// ---------- shared svg parts ----------
const frame = (w, h, body, extraDefs = '', css = '') => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img">
<defs>
  <linearGradient id="bgg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1F1B17"/><stop offset="1" stop-color="${C.bg}"/></linearGradient>
  <radialGradient id="glow" cx="0.12" cy="0" r="0.9"><stop offset="0" stop-color="${C.champ}" stop-opacity="0.09"/><stop offset="1" stop-color="${C.champ}" stop-opacity="0"/></radialGradient>
  ${extraDefs}
</defs>
<style>text{font-family:${SANS}} .m{font-family:${MONO}} ${css}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}</style>
<rect x="0.5" y="0.5" width="${w - 1}" height="${h - 1}" rx="14" fill="url(#bgg)" stroke="${C.line}"/>
<rect x="0.5" y="0.5" width="${w - 1}" height="${h - 1}" rx="14" fill="url(#glow)"/>
${body}
</svg>`;

function identicon(name, x, y, size) {
  let h = 2166136261;
  for (const ch of name) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
  const cell = size / 7;
  const cols = [C.tealHi, C.champ, C.teal];
  let out = `<rect x="${x}" y="${y}" width="${size}" height="${size}" rx="6" fill="#12100D" stroke="${C.line2}"/>`;
  for (let r = 0; r < 5; r++) for (let c = 0; c < 3; c++) {
    const bit = (h >>> ((r * 3 + c) % 31)) & 1;
    if (!bit) continue;
    const col = cols[(h >>> (r + c * 2)) % 3];
    for (const cc of c === 2 ? [2] : [c, 4 - c]) {
      out += `<rect x="${(x + cell * (cc + 1)).toFixed(1)}" y="${(y + cell * (r + 1)).toFixed(1)}" width="${cell.toFixed(1)}" height="${cell.toFixed(1)}" fill="${col}"/>`;
    }
  }
  return out;
}

function wrap(text, max) {
  const words = text.split(' '), lines = [];
  let cur = '';
  for (const w of words) { if ((cur + ' ' + w).trim().length > max) { lines.push(cur.trim()); cur = w; } else cur += ' ' + w; }
  if (cur.trim()) lines.push(cur.trim());
  return lines;
}

// ---------- 1. hero ----------
async function hero(d, s) {
  const W = 840, H = 300;
  const av = (await sharp(d.avatar).resize(176, 176, { fit: 'cover' }).jpeg({ quality: 82 }).toBuffer()).toString('base64');
  const chips = [];
  let cx = 196;
  for (const c of PROFILE.chips) {
    const w = c.length * 7.2 + 22;
    chips.push(`<rect x="${cx}" y="150" width="${w}" height="24" rx="12" fill="none" stroke="${C.line}"/><text x="${cx + w / 2}" y="166" text-anchor="middle" class="m" font-size="11.5" fill="${C.dust}">${esc(c)}</text>`);
    cx += w + 8;
  }
  const weeks = [];
  for (let i = 0; i < d.days.length; i += 7) weeks.push(d.days.slice(i, i + 7).reduce((a, b) => a + b.count, 0));
  const wmax = Math.max(1, ...weeks);
  const tw = 188.5, th = 70;
  const sp = weeks.map((v, i) => `${((i / (weeks.length - 1)) * (tw - 28)).toFixed(1)},${(22 - (v / wmax) * 20).toFixed(1)}`).join(' ');
  const tiles = [
    { v: fmt(s.total), l: 'contributions this year', extra: `<polyline points="${sp}" fill="none" stroke="${C.tealHi}" stroke-width="1.4" stroke-linejoin="round" transform="translate(14,${th - 26})"/>` },
    { v: String(s.active), l: 'active days this year', extra: `<rect x="14" y="${th - 14}" width="${tw - 28}" height="4" rx="2" fill="${C.line2}"/><rect x="14" y="${th - 14}" width="${((tw - 28) * s.active / d.days.length).toFixed(1)}" height="4" rx="2" fill="${C.champ}"/>` },
    { v: PROFILE.shipped, l: 'apps shipped to the stores', extra: '' },
    { v: PROFILE.users, l: 'users served in production', extra: '' },
  ];
  const tileSvg = tiles.map((t, i) => {
    const x = 28 + i * (tw + 10), y = 202;
    return `<g class="tile" style="animation-delay:${0.15 + i * 0.08}s"><g transform="translate(${x},${y})"><rect width="${tw}" height="${th}" rx="10" fill="${C.panel}" stroke="${C.line2}"/>
<text x="14" y="${t.extra ? 26 : 32}" font-size="${t.extra ? 20 : 24}" font-weight="650" fill="${C.bone}">${esc(t.v)}</text>
<text x="14" y="${t.extra ? 41 : 52}" font-size="11.5" fill="${C.dust}">${esc(t.l)}</text>${t.extra}</g></g>`;
  }).join('\n');
  const body = `
<clipPath id="avc"><circle cx="102" cy="112" r="68"/></clipPath>
<circle cx="102" cy="112" r="75" fill="none" stroke="${C.champ}" stroke-opacity="0.55" stroke-width="1.2" stroke-dasharray="3 5" class="spin"/>
<image href="data:image/jpeg;base64,${av}" x="34" y="44" width="136" height="136" clip-path="url(#avc)" preserveAspectRatio="xMidYMid slice"/>
<text x="196" y="62" class="m" font-size="12.5" fill="${C.dust}">@${esc(PROFILE.handle)}</text>
<text x="196" y="98" font-size="31" font-weight="700" fill="${C.bone}" letter-spacing="-0.5">${esc(d.name)}</text>
<text x="196" y="128" font-size="14" fill="${C.champ}" fill-opacity="0.85">${esc(PROFILE.tagline)}</text>
${chips.join('\n')}
<circle cx="${W - 38 - PROFILE.website.length * 7}" cy="58" r="3.5" fill="${C.tealHi}" class="pulse"/>
<text x="${W - 28}" y="62" text-anchor="end" class="m" font-size="11.5" fill="${C.dust}">${esc(PROFILE.website)}</text>
${tileSvg}`;
  return frame(W, H, body, '', `
.spin{transform-origin:102px 112px;animation:spin 40s linear infinite}@keyframes spin{to{transform:rotate(360deg)}}
.pulse{animation:pulse 2.4s ease-in-out infinite}@keyframes pulse{50%{opacity:.25}}
.tile{animation:in .6s ease-out backwards}@keyframes in{from{opacity:0}}`);
}

// ---------- 2. terminal bio ----------
async function terminal(d, s) {
  const W = 840, H = 400;
  // left panel: ANSI-shadow monogram + live 30-day bars (no photo)
  const ROWS = 37, lh = 8.1;
  const MONO_ART = [
    '███████╗     ██╗',
    '██╔════╝     ██║',
    '███████╗     ██║',
    '╚════██║██   ██║',
    '███████║╚█████╔╝',
    '╚══════╝ ╚════╝ ',
  ];
  const fs2 = 20, cw2 = fs2 * 0.6, artW = 16 * cw2;
  const ax = 179 - artW / 2, ay = 112;
  const ascii = MONO_ART.map((l, i) => `<text x="${ax.toFixed(1)}" y="${ay + i * 21}" class="m" font-size="${fs2}" fill="url(#ag)" style="white-space:pre" xml:space="preserve" textLength="${artW.toFixed(1)}" lengthAdjust="spacingAndGlyphs">${esc(l)}</text>`).join('\n')
    + `\n<text x="179" y="268" text-anchor="middle" class="m" font-size="12" font-weight="700" fill="${C.champ}" letter-spacing="4">${esc(PROFILE.name.split(' ').slice(-2).join(' ').toUpperCase())}</text>`
    + `\n<text x="179" y="286" text-anchor="middle" class="m" font-size="10" fill="${C.dust}">${esc(PROFILE.role.toLowerCase())}</text>`;
  const last30 = d.days.slice(-30), m30 = Math.max(1, ...last30.map((x) => x.count));
  const bw = 7, bg = 2.4, bx0 = 179 - (30 * (bw + bg) - bg) / 2, bBase = 340;
  const bars = last30.map((x, i) => {
    const h = x.count ? 3 + (x.count / m30) * 26 : 1.5;
    return `<rect x="${(bx0 + i * (bw + bg)).toFixed(1)}" y="${(bBase - h).toFixed(1)}" width="${bw}" height="${h.toFixed(1)}" rx="1" fill="${LEVELS[Math.max(1, level(x.count, m30))]}" opacity="${x.count ? 1 : 0.5}"/>`;
  }).join('');
  const dots = Array.from({ length: 13 }, (_, r) => Array.from({ length: 13 }, (_, c) => `<circle cx="${30 + c * 25}" cy="${66 + r * 24}" r="0.9" fill="${C.line}"/>`).join('')).join('');
  const leftExtra = `${dots}${bars}<text x="${bx0.toFixed(1)}" y="${bBase + 14}" class="m" font-size="9" fill="${C.dim}">last 30 days</text><text x="${(bx0 + 30 * (bw + bg) - bg).toFixed(1)}" y="${bBase + 14}" text-anchor="end" class="m" font-size="9" fill="${C.dim}">${last30.reduce((a, b) => a + b.count, 0)} contributions</text>`;

  const KW = 60;
  const kv = (k, v) => { const dots = Math.max(2, KW - k.length - String(v).length - 2); return `<tspan fill="${C.tealHi}">${esc(k)}</tspan><tspan fill="${C.dim}"> ${'.'.repeat(dots)} </tspan><tspan fill="${C.bone}">${esc(v)}</tspan>`; };
  const half = (k, v) => { const dots = Math.max(2, 28 - k.length - String(v).length - 2); return `<tspan fill="${C.tealHi}">${esc(k)}</tspan><tspan fill="${C.dim}"> ${'.'.repeat(dots)} </tspan><tspan fill="${C.bone}">${esc(v)}</tspan>`; };
  const sec = (t) => `<tspan fill="${C.dust}">— ${esc(t)} </tspan><tspan fill="${C.line}">${'─'.repeat(KW - t.length - 3)}</tspan>`;
  const langs = d.languages.slice(0, 4).map((l) => l[0]).join(', ');
  const info = [
    `<tspan fill="${C.champ}" font-weight="700">${esc(PROFILE.handle)}@github</tspan>`,
    `<tspan fill="${C.line}">${'─'.repeat(KW)}</tspan>`,
    kv('Name', d.name), kv('Role', PROFILE.role), kv('Host', PROFILE.host), kv('Location', PROFILE.location),
    kv('Uptime', uptime(d.createdAt)), kv('Languages', langs),
    '',
    sec('About'),
    `<tspan fill="${C.bone}">${esc(PROFILE.about)}</tspan>`,
    '',
    sec('Contact'),
    kv('Website', PROFILE.website), kv('LinkedIn', PROFILE.linkedin),
    '',
    sec('GitHub stats'),
    `${half('Repos', d.repoCount)}<tspan fill="${C.line}"> │ </tspan>${half('Contributions', fmt(s.total))}`,
    `${half('Active days', s.active)}<tspan fill="${C.line}"> │ </tspan>${half('Best day', s.busiest.count)}`,
    `${half('Streak', s.current + 'd')}<tspan fill="${C.line}"> │ </tspan>${half('Best streak', s.longest + 'd')}`,
  ];
  const ix = 358, iy = 72, ilh = 15;
  const infoSvg = info.map((t, i) => t ? `<text x="${ix}" y="${(iy + i * ilh).toFixed(1)}" class="m" font-size="10.8" style="white-space:pre" xml:space="preserve">${t}</text>` : '').join('\n');
  const cursorY = iy + info.length * ilh + 6;
  const body = `
<path d="M1,14 a13,13 0 0 1 13,-13 H${W - 14} a13,13 0 0 1 13,13 V39 H1 Z" fill="#1A1613"/>
<line x1="1" y1="39" x2="${W - 1}" y2="39" stroke="${C.line}"/>
<circle cx="24" cy="20" r="5.5" fill="#C4604F"/><circle cx="42" cy="20" r="5.5" fill="#D9A85B"/><circle cx="60" cy="20" r="5.5" fill="#6E9A6A"/>
<rect x="84" y="10" width="104" height="20" rx="5" fill="${C.panel2}" stroke="${C.line2}"/>
<text x="136" y="24" text-anchor="middle" class="m" font-size="11" fill="${C.dust}">README.md</text>
<text x="${W - 22}" y="24" text-anchor="end" class="m" font-size="11" fill="${C.dim}">~/${esc(PROFILE.handle)}</text>
<rect x="18" y="54" width="322" height="${ROWS * lh + 14}" rx="10" fill="#110F0C" stroke="${C.line2}"/>
<clipPath id="asc"><rect x="18" y="54" width="322" height="${ROWS * lh + 14}" rx="10"/></clipPath>
<g clip-path="url(#asc)">${leftExtra}${ascii}<rect x="18" y="54" width="322" height="2" fill="${C.tealHi}" opacity="0.45" class="beam"/></g>
${infoSvg}
<text x="${ix}" y="${cursorY.toFixed(1)}" class="m" font-size="10.8"><tspan fill="${C.tealHi}">$</tspan><tspan fill="${C.bone}"> ship --everywhere</tspan><tspan fill="${C.champ}" class="blink"> ▋</tspan></text>`;
  return frame(W, H, body,
    `<linearGradient id="ag" gradientUnits="userSpaceOnUse" x1="18" y1="54" x2="340" y2="370"><stop offset="0" stop-color="${C.champ}"/><stop offset="0.6" stop-color="${C.tealHi}"/><stop offset="1" stop-color="${C.teal}"/></linearGradient>`,
    `.blink{animation:blink 1.1s steps(1) infinite}@keyframes blink{50%{opacity:0}}
.beam{animation:beam 5s linear infinite}@keyframes beam{from{transform:translateY(0)}to{transform:translateY(${ROWS * lh + 12}px)}}`);
}

// ---------- 3. contribution city ----------
function city(d, s) {
  const W = 840, H = 360;
  const u = { x: 9.8, y: 4.2 }, v = { x: 5.6, y: -2.6 }, gap = 0.84;
  const ox = 262, oy = 116, HMAX = 92;
  const cells = d.days.map((day, i) => ({ ...day, c: Math.floor(i / 7), r: i % 7 }));
  cells.sort((a, b) => (a.c * u.y + a.r * v.y) - (b.c * u.y + b.r * v.y));
  const shade = (hex, k) => '#' + hex.slice(1).match(/../g).map((h) => Math.round(parseInt(h, 16) * k).toString(16).padStart(2, '0')).join('');
  const pt = (p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
  const parts = cells.map((cell) => {
    const lv = level(cell.count, s.max);
    const h = cell.count ? 3 + Math.sqrt(cell.count / s.max) * HMAX : 1.2;
    const bx = ox + cell.c * u.x + cell.r * v.x, by = oy + cell.c * u.y + cell.r * v.y;
    const U = { x: u.x * gap, y: u.y * gap }, V = { x: v.x * gap, y: v.y * gap };
    const P0 = { x: bx, y: by }, P1 = { x: bx + U.x, y: by + U.y }, P2 = { x: bx + U.x + V.x, y: by + U.y + V.y }, P3 = { x: bx + V.x, y: by + V.y };
    const up = (p) => ({ x: p.x, y: p.y - h });
    const col = LEVELS[lv];
    const top = `<polygon points="${pt(up(P0))} ${pt(up(P1))} ${pt(up(P2))} ${pt(up(P3))}" fill="${col}"/>`;
    if (!cell.count) return top;
    return `<g class="b" style="animation-delay:${(cell.c * 0.025).toFixed(2)}s"><polygon points="${pt(P0)} ${pt(P1)} ${pt(up(P1))} ${pt(up(P0))}" fill="${shade(col, 0.62)}"/><polygon points="${pt(P1)} ${pt(P2)} ${pt(up(P2))} ${pt(up(P1))}" fill="${shade(col, 0.42)}"/>${top}</g>`;
  }).join('');
  const body = `
<text x="30" y="46" class="m" font-size="11" fill="${C.dust}" letter-spacing="1.5">contribution city</text>
<text x="30" y="92" font-size="40" font-weight="700" fill="${C.bone}">${short(s.total)}</text>
<text x="30" y="114" font-size="12.5" fill="${C.dust}">contributions in the last year</text>
<text x="30" y="150" font-size="12.5" fill="${C.bone}">${s.active} <tspan fill="${C.dust}">active days</tspan></text>
<text x="30" y="170" font-size="12.5" fill="${C.bone}">${s.busiest.count} <tspan fill="${C.dust}">on the busiest day, ${dlabel(s.busiest.date)}</tspan></text>
<text x="30" y="190" font-size="12.5" fill="${C.bone}">${s.longest} <tspan fill="${C.dust}">day longest streak</tspan></text>
<text x="30" y="${H - 24}" class="m" font-size="11" fill="${C.dim}">@${esc(PROFILE.handle)}</text>
<g>${parts}</g>`;
  return frame(W, H, body, '', `.b{animation:rise .5s ease-out backwards}@keyframes rise{from{opacity:0;transform:translateY(8px)}}`);
}

// ---------- 4. activity ----------
function activity(d, s) {
  const W = 840, H = 360;
  const L = s.last90;
  const cx = 56, cy = 112, cw = 754, ch = 116;
  const m = Math.max(4, ...L.map((x) => x.count));
  const top = Math.ceil(m / 4) * 4;
  const X = (i) => cx + (i / (L.length - 1)) * cw, Y = (v) => cy + ch - (v / top) * ch;
  const P = L.map((x, i) => [X(i), Y(x.count)]);
  let dPath = `M${P[0][0].toFixed(1)},${P[0][1].toFixed(1)}`;
  for (let i = 0; i < P.length - 1; i++) {
    const p0 = P[i - 1] || P[i], p1 = P[i], p2 = P[i + 1], p3 = P[i + 2] || p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6], c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    c1[1] = Math.min(c1[1], cy + ch); c2[1] = Math.min(c2[1], cy + ch);
    dPath += ` C${c1[0].toFixed(1)},${c1[1].toFixed(1)} ${c2[0].toFixed(1)},${c2[1].toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
  }
  const area = `${dPath} L${X(L.length - 1).toFixed(1)},${cy + ch} L${cx},${cy + ch} Z`;
  const grid = [0, 1, 2, 3, 4].map((k) => { const v = (top / 4) * k, y = Y(v); return `<line x1="${cx}" y1="${y.toFixed(1)}" x2="${cx + cw}" y2="${y.toFixed(1)}" stroke="${C.line2}"${k ? ' stroke-dasharray="2 4"' : ''}/><text x="${cx - 10}" y="${(y + 4).toFixed(1)}" text-anchor="end" class="m" font-size="10" fill="${C.dim}">${v}</text>`; }).join('');
  const months = []; let lastM = '';
  L.forEach((x, i) => { const mm = x.date.slice(5, 7); if (mm !== lastM) { lastM = mm; if (i > 2) months.push(`<text x="${X(i).toFixed(1)}" y="${cy + ch + 18}" class="m" font-size="10" fill="${C.dim}">${MON[+mm - 1]}</text>`); } });
  const bi = L.indexOf(s.best90);
  const [px, py] = [X(bi), Y(s.best90.count)];
  const pill = `Peak · ${dlabel(s.best90.date)} · ${s.best90.count}`;
  const pw = pill.length * 6.4 + 16;
  const pxL = px > cx + cw / 2 ? px - pw - 14 : px + 14;
  const head = [
    [fmt(s.total90), 'contributions, last 90 days'], [String(s.active90), 'active days'],
    [String(s.best90.count), `best day, ${dlabel(s.best90.date)}`], [s.current + 'd', 'current streak'],
  ].map(([v, l], i) => `<text x="${30 + i * 200}" y="68" font-size="21" font-weight="700" fill="${i === 0 ? C.champ : C.bone}">${esc(v)}</text><text x="${30 + i * 200}" y="86" font-size="11" fill="${C.dust}">${esc(l)}</text>`).join('');
  const hx = 30, hy = 284, cs = 11.6, cg = 2.8;
  const heat = d.days.map((day, i) => `<rect x="${(hx + Math.floor(i / 7) * (cs + cg)).toFixed(1)}" y="${(hy + (i % 7) * (cs * 0.5 + 1.3)).toFixed(1)}" width="${cs}" height="${(cs * 0.5).toFixed(1)}" rx="1.5" fill="${LEVELS[level(day.count, s.max)]}"/>`).join('');
  const legend = LEVELS.map((c, i) => `<rect x="${W - 112 + i * 13}" y="${H - 24}" width="10" height="10" rx="2" fill="${c}"/>`).join('');
  const body = `
<text x="30" y="36" class="m" font-size="11" fill="${C.dust}" letter-spacing="1.5">contribution activity · @${esc(PROFILE.handle)}</text>
${head}
${grid}${months}
<path d="${area}" fill="url(#ar)"/>
<path d="${dPath}" fill="none" stroke="${C.tealHi}" stroke-width="1.8" filter="url(#gl)" pathLength="1" class="draw"/>
<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="4" fill="${C.champ}"/><circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="9" fill="none" stroke="${C.champ}" stroke-opacity="0.4" class="ring"/>
<rect x="${pxL.toFixed(1)}" y="${(py - 9.5).toFixed(1)}" width="${pw.toFixed(1)}" height="19" rx="9.5" fill="${C.panel2}" stroke="${C.champ}" stroke-opacity="0.5"/>
<text x="${(pxL + pw / 2).toFixed(1)}" y="${(py + 3.5).toFixed(1)}" text-anchor="middle" class="m" font-size="10.5" fill="${C.champ}">${esc(pill)}</text>
<text x="30" y="274" font-size="11.5" fill="${C.dust}"><tspan fill="${C.bone}">${fmt(s.total)}</tspan> contributions in the last year · longest streak ${s.longest} days</text>
${heat}
<text x="${W - 140}" y="${H - 15}" class="m" font-size="10" fill="${C.dim}">less</text>${legend}<text x="${W - 44}" y="${H - 15}" class="m" font-size="10" fill="${C.dim}">more</text>`;
  return frame(W, H, body,
    `<linearGradient id="ar" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.tealHi}" stop-opacity="0.28"/><stop offset="1" stop-color="${C.tealHi}" stop-opacity="0"/></linearGradient>
<filter id="gl" x="-5%" y="-30%" width="110%" height="160%"><feGaussianBlur stdDeviation="2.2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`,
    `.draw{stroke-dasharray:1;animation:draw 2.4s ease-out backwards}@keyframes draw{from{stroke-dashoffset:1}}
.ring{transform-origin:${px.toFixed(1)}px ${py.toFixed(1)}px;animation:ring 2s ease-out infinite}@keyframes ring{from{transform:scale(.6);opacity:1}to{transform:scale(1.8);opacity:0}}`);
}

// ---------- 5. projects ----------
function projects(d) {
  const W = 840, H = 292;
  const cards = PROJECTS.map((p, i) => {
    const r = d.repos.find((x) => x.name.toLowerCase() === p.repo.toLowerCase()) || { stars: 0, lang: '', langColor: C.dust };
    const x = 22 + (i % 2) * 404, y = 58 + Math.floor(i / 2) * 112;
    const desc = wrap(p.desc, 50).slice(0, 2).map((l, k) => `<text x="${x + 90}" y="${y + 50 + k * 16}" font-size="12" fill="${C.dust}">${esc(l)}</text>`).join('');
    return `<g class="card" style="animation-delay:${0.1 + i * 0.1}s">
<rect x="${x}" y="${y}" width="392" height="100" rx="10" fill="${C.panel}" stroke="${C.line2}"/>
${identicon(p.repo, x + 16, y + 20, 60)}
<text x="${x + 90}" y="${y + 30}" font-size="15" font-weight="650" fill="${C.bone}">${esc(p.title || p.repo)}</text>
${desc}
<circle cx="${x + 95}" cy="${y + 84}" r="4.5" fill="${r.langColor}"/>
<text x="${x + 105}" y="${y + 88}" font-size="11.5" fill="${C.dust}">${esc(r.lang)}</text>
${r.stars ? `<text x="${x + 378}" y="${y + 88}" text-anchor="end" font-size="11.5" fill="${C.champ}">★ ${r.stars}</text>` : ''}</g>`;
  }).join('\n');
  const body = `
<text x="24" y="38" class="m" font-size="13" fill="${C.tealHi}">&gt; <tspan fill="${C.champ}" letter-spacing="2">projects</tspan></text>
<text x="${W - 24}" y="38" text-anchor="end" class="m" font-size="11" fill="${C.dim}">github.com/${LOGIN}</text>
${cards}`;
  return frame(W, H, body, '', `.card{animation:in .6s ease-out backwards}@keyframes in{from{opacity:0}}`);
}

// ---------- 6. pixel room ----------
async function room(d, s) {
  const W = 840, H = 568, P = 6;
  const px = (x, y, w, h, c, extra = '') => `<rect x="${x * P}" y="${y * P}" width="${w * P}" height="${h * P}" fill="${c}"${extra}/>`;
  let sc = '';
  sc += `<path d="M1,14 a13,13 0 0 1 13,-13 H${W - 14} a13,13 0 0 1 13,13 V${45 * P} H1 Z" fill="#1B1814"/>`;
  for (let i = 4; i < 136; i += 8) sc += px(i, 0, 1, 36, '#1F1B17');
  sc += px(0, 36, 140, 9, '#241E19') + px(0, 36, 140, 1, '#2E2620');
  // window
  sc += px(5, 4, 28, 18, '#3A3029') + px(6, 5, 26, 16, '#0F1620') + px(18, 5, 2, 16, '#3A3029') + px(6, 12, 26, 1, '#3A3029');
  sc += px(26, 7, 3, 3, '#E8D5B7') + px(27, 7, 2, 1, '#0F1620');
  [[8, 7], [13, 10], [10, 15], [15, 18], [23, 15], [29, 18], [15, 6], [30, 13], [22, 9]].forEach(([x, y], i) => { sc += px(x, y, 1, 1, '#EFE9DF', ` class="tw" style="animation-delay:${(i * 0.37).toFixed(2)}s"`); });
  // shelf
  sc += px(96, 13, 34, 1, '#5A4232') + px(96, 14, 34, 1, '#3E2E23');
  [['#5E7C79', 3, 6], ['#D9A85B', 2, 5], ['#8C7D66', 3, 7], ['#C4604F', 2, 6], ['#86AAA4', 3, 5]].reduce((x, [c, w, h]) => { sc += px(x, 13 - h, w, h, c); return x + w + 1; }, 98);
  sc += px(119, 10, 3, 3, '#D9A85B') + px(120, 9, 1, 1, '#D9A85B') + px(124, 8, 4, 5, '#3A3029') + px(125, 9, 2, 3, '#E8D5B7');
  // clock
  sc += px(40, 1, 8, 8, '#3A3029') + px(41, 2, 6, 6, '#EFE9DF') + px(44, 3, 1, 3, '#15120F') + px(44, 5, 2, 1, '#15120F');
  // desk
  sc += px(14, 28, 112, 2, '#6B4E3A') + px(14, 30, 112, 1, '#4A3628') + px(18, 31, 3, 14, '#4A3628') + px(119, 31, 3, 14, '#4A3628');
  // monitor
  sc += px(50, 9, 42, 18, '#2A2520') + px(52, 11, 38, 14, '#0D1312') + px(69, 27, 4, 1, '#2A2520');
  // lamp
  sc += px(36, 27, 6, 1, '#3A3029') + px(38, 19, 1, 8, '#3A3029') + px(38, 19, 6, 1, '#3A3029') + px(43, 17, 5, 3, '#D9A85B');
  sc += `<polygon points="${43 * P},${20 * P} ${48 * P},${20 * P} ${52 * P},${28 * P} ${38 * P},${28 * P}" fill="#D9A85B" opacity="0.08" class="lamp"/>`;
  // keyboard, mug
  sc += px(57, 27, 28, 1, '#3A3029') + px(58, 26, 26, 1, '#4A4038');
  sc += px(88, 25, 4, 3, '#E8D5B7') + px(92, 26, 1, 1, '#E8D5B7');
  sc += `<g class="steam">${px(89, 22, 1, 2, '#EFE9DF', ' opacity="0.35"')}${px(90, 20, 1, 2, '#EFE9DF', ' opacity="0.25"')}</g>`;
  // plant
  sc += px(98, 24, 6, 4, '#8C5A3C') + px(99, 19, 1, 5, '#5E7C79') + px(101, 17, 1, 7, '#86AAA4') + px(103, 20, 1, 4, '#5E7C79') + px(97, 20, 2, 1, '#5E7C79') + px(102, 18, 2, 1, '#86AAA4');
  // cat
  sc += px(108, 25, 9, 3, '#D9A85B') + px(115, 23, 4, 3, '#D9A85B') + px(115, 22, 1, 1, '#D9A85B') + px(118, 22, 1, 1, '#D9A85B') + px(106, 27, 3, 1, '#D9A85B') + px(116, 24, 1, 1, '#15120F');
  sc += `<text x="${120 * P}" y="${21 * P}" class="m zz" font-size="12" font-weight="700" fill="#EFE9DF">z</text>`;
  // monitor text
  const msgs = (d.commits.length ? d.commits : ['git push']).slice(0, 10).map((m) => m.length > 40 ? m.slice(0, 39) + '…' : m);
  const loop = [...msgs, ...msgs];
  const tl = loop.map((m, i) => `<text x="${53 * P}" y="${(11 * P + 12 + i * 11).toFixed(0)}" class="m" font-size="8" fill="${i % msgs.length % 3 === 0 ? C.champ : C.tealHi}" style="white-space:pre" xml:space="preserve">${esc((i % msgs.length % 3 === 0 ? '$ ' : '> ') + m)}</text>`).join('');
  sc += `<clipPath id="scr"><rect x="${52 * P}" y="${11 * P}" width="${38 * P}" height="${14 * P}"/></clipPath><g clip-path="url(#scr)"><g class="scroll">${tl}</g></g>`;
  // name plate
  const nm = PROFILE.name.split(' ').slice(-2).join(' ').toUpperCase();
  const npw = nm.length * 11 + 30;
  sc += `<rect x="${(W - npw) / 2}" y="16" width="${npw}" height="28" fill="#EFE9DF" stroke="#15120F" stroke-width="3"/><text x="${W / 2}" y="35" text-anchor="middle" class="m" font-size="15" font-weight="700" fill="#15120F" letter-spacing="2">${esc(nm)}</text>`;

  const tiny = await sharp(d.avatar).resize(22, 22, { fit: 'cover' }).png().toBuffer();
  const pav = (await sharp(tiny).resize(88, 88, { kernel: 'nearest' }).png().toBuffer()).toString('base64');
  const y0 = 45 * P + 14;
  const langs = d.languages.slice(0, 3).map((l) => l[0]).join(' · ');
  let lo = `<rect x="18" y="${y0}" width="${W - 36}" height="104" rx="8" fill="${C.panel}" stroke="${C.line2}"/>
<text x="34" y="${y0 + 24}" class="m" font-size="11.5" fill="${C.tealHi}">&gt; ABOUT</text>
<text x="34" y="${y0 + 50}" font-size="19" font-weight="700" fill="${C.bone}">${esc(d.name)}</text>
<text x="34" y="${y0 + 70}" font-size="12.5" fill="${C.dust}">${esc(PROFILE.role)} at DYO App. ${esc(PROFILE.about)}</text>
<text x="34" y="${y0 + 90}" class="m" font-size="11" fill="${C.dim}">${esc(PROFILE.location)} · ${esc(langs)} · ${d.repoCount} repositories</text>
<rect x="${W - 124}" y="${y0 + 6}" width="92" height="92" fill="${C.champ}"/>
<image href="data:image/png;base64,${pav}" x="${W - 122}" y="${y0 + 8}" width="88" height="88" style="image-rendering:pixelated"/>`;
  const y1 = y0 + 116;
  const st = [[short(s.total), 'contributions'], [String(s.active), 'active days'], [String(s.busiest.count), 'best day'], [s.longest + 'd', 'best streak']];
  lo += `<rect x="18" y="${y1}" width="${W - 36}" height="62" rx="8" fill="${C.panel}" stroke="${C.line2}"/>` +
    st.map(([v, l], i) => `<text x="${40 + i * 200}" y="${y1 + 30}" class="m" font-size="22" font-weight="700" fill="${C.bone}">${esc(v)}</text><text x="${40 + i * 200}" y="${y1 + 48}" class="m" font-size="10.5" fill="${C.dust}" letter-spacing="1">${esc(l.toUpperCase())}</text>`).join('');
  const y2 = y1 + 74;
  lo += PROJECTS.slice(0, 2).map((p, i) => {
    const r = d.repos.find((x) => x.name.toLowerCase() === p.repo.toLowerCase()) || { stars: 0, lang: '' };
    const x = 18 + i * 406;
    return `<rect x="${x}" y="${y2}" width="396" height="70" rx="8" fill="${C.panel}" stroke="${C.line2}"/>${identicon(p.repo, x + 12, y2 + 11, 48)}
<text x="${x + 72}" y="${y2 + 26}" class="m" font-size="13" font-weight="700" fill="${C.bone}">${esc(p.title || p.repo)}</text>
<text x="${x + 72}" y="${y2 + 44}" font-size="11" fill="${C.dust}">${esc(wrap(p.desc, 52)[0] + (wrap(p.desc, 52).length > 1 ? '…' : ''))}</text>
<text x="${x + 72}" y="${y2 + 60}" class="m" font-size="10.5" fill="${C.dim}">${r.stars ? `<tspan fill="${C.champ}">★ ${r.stars}</tspan> · ` : ''}${esc(r.lang)}</text>`;
  }).join('');
  return frame(W, H, `<g shape-rendering="crispEdges">${sc}</g>${lo}`, '', `
.tw{animation:tw 3s ease-in-out infinite}@keyframes tw{50%{opacity:.15}}
.zz{animation:zz 3s ease-out infinite}@keyframes zz{from{opacity:0;transform:translate(0,6px)}40%{opacity:1}to{opacity:0;transform:translate(8px,-14px)}}
.steam{animation:st 2.6s ease-in-out infinite}@keyframes st{50%{transform:translateY(-4px);opacity:.4}}
.lamp{animation:lp 4s ease-in-out infinite}@keyframes lp{50%{opacity:.14}}
.scroll{animation:sc ${msgs.length * 2.2}s linear infinite}@keyframes sc{to{transform:translateY(-${msgs.length * 11}px)}}`);
}


// ---------- 7. social preview image (og.png, 1200x627) ----------
async function og(d, s) {
  const W = 1200, H = 627;
  const cityInner = city(d, s)
    .replace(/<style>[\s\S]*?<\/style>/, '')
    .replace(/<rect x="0\.5"[^>]*\/>/g, '')
    .replace(/<text[\s\S]*?<\/text>/g, '')
    .replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
  const F = "DejaVu Sans, Helvetica, Arial, sans-serif", M = "DejaVu Sans Mono, Menlo, monospace";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<defs>
  <radialGradient id="g1" cx="0.7" cy="0" r="0.8"><stop offset="0" stop-color="${C.champ}" stop-opacity="0.14"/><stop offset="1" stop-color="${C.champ}" stop-opacity="0"/></radialGradient>
  <radialGradient id="g2" cx="1" cy="1" r="0.7"><stop offset="0" stop-color="${C.tealHi}" stop-opacity="0.12"/><stop offset="1" stop-color="${C.tealHi}" stop-opacity="0"/></radialGradient>
</defs>
<rect width="${W}" height="${H}" fill="${C.bg}"/><rect width="${W}" height="${H}" fill="url(#g1)"/><rect width="${W}" height="${H}" fill="url(#g2)"/>
<svg x="560" y="250" width="860" height="370" viewBox="240 0 800 344">${cityInner}</svg>
<text x="70" y="120" font-family="${M}" font-size="24" fill="${C.dust}"><tspan fill="${C.tealHi}">$</tspan> whoami</text>
<text x="70" y="205" font-family="${F}" font-weight="bold" font-size="72" fill="${C.bone}" letter-spacing="-2">Shahik Jahan</text>
<text x="70" y="262" font-family="${F}" font-size="34" fill="${C.champ}">Flutter &amp; SaaS Engineer</text>
<text x="70" y="350" font-family="${F}" font-size="26" fill="${C.dust}"><tspan font-weight="bold" fill="${C.bone}">${PROFILE.shipped}</tspan> apps shipped</text>
<text x="70" y="395" font-family="${F}" font-size="26" fill="${C.dust}"><tspan font-weight="bold" fill="${C.bone}">${PROFILE.users}</tspan> users served</text>
<text x="70" y="440" font-family="${F}" font-size="26" fill="${C.dust}"><tspan font-weight="bold" fill="${C.bone}">${fmt(s.total)}</tspan> contributions this year</text>
<circle cx="78" cy="545" r="6" fill="${C.tealHi}"/>
<text x="96" y="553" font-family="${M}" font-size="24" fill="${C.dust}">${esc(PROFILE.website)}</text>
</svg>`;
  return sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toBuffer();
}

// ---------- main ----------
const d = process.env.SAMPLE ? await loadSample() : await loadLive();
const s = stats(d.days);
await fs.mkdir(OUT, { recursive: true });
const files = {
  'hero.svg': await hero(d, s),
  'terminal.svg': await terminal(d, s),
  'city.svg': city(d, s),
  'activity.svg': activity(d, s),
  'projects.svg': projects(d),
  'room.svg': await room(d, s),
};
files['og.png'] = await og(d, s);
for (const [f, svg] of Object.entries(files)) await fs.writeFile(path.join(OUT, f), svg);
console.log(`wrote ${Object.keys(files).length} cards, ${s.total} contributions, ${s.active} active days`);
