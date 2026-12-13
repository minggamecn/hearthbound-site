/**
 * Localized game screenshots of the store colony, the changing seasons and the raid scenario.
 * Uses the same iPhone size as the smoke tests (390 x 844 CSS px at 3x). Set HB_LANGS to filter, e.g. de,fr.
 * Needs the game's web build and the store colony's saves:
 *
 *   (in sims) ./tools/build.ps1 web-mobile; npx tsx tools/store/colony.ts
 *   node tools/season-shots.mjs [path to sims]     # writes sims/build/site/*.png, then run make-images.py
 */
import { createReadStream, existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = resolve(process.argv[2] ?? join(import.meta.dirname, '../../sims'));
const { chromium } = await import(pathToFileURL(join(ROOT, 'node_modules/playwright-core/index.mjs')).href);
const BUILD = join(ROOT, 'build/web-mobile');
const SAVES = join(ROOT, 'build/store/saves');
const OUT = join(ROOT, 'build/site');
mkdirSync(OUT, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.wasm': 'application/wasm', '.bin': 'application/octet-stream', '.cconb': 'application/octet-stream' };
const LANGS = ['en', 'de', 'fr', 'es', 'pt-BR', 'ja', 'ko', 'zh-Hans', 'zh-Hant'];
const SHOTS = [
    { name: 'raid' },
    { name: 'colony', save: 'colony', season: 'summer:0.4' },
    { name: 'night', save: 'night', season: 'summer:0.4' },
    { name: 'autumn', save: 'colony', season: 'autumn:0.75' },
    { name: 'winter', save: 'winter', season: 'winter:0.4' },
];

// Reuse the in-game encounter from the game's defence smoke test.
function showRaid() {
    const { world: w, root } = globalThis.hearthbound;
    if (w.clock.speed !== 0) root.togglePause();
    for (const event of w.narrator.awaitingChoice()) w.chooseEvent(event.id, w.content.events[event.def].default);
    const [x, y] = w.colonyCenter();
    w.research.done.push('palisades', 'watchtower');
    w.placeDefence('palisade', { x: x - 7, y: y - 5, w: 15, h: 13 });
    w.placeDefence('watchtower', { x: x + 9, y: y + 2, w: 2, h: 2 });
    w.mind.run(w);
    for (const piece of Array.from(w.structures.all())) if (!piece.built) w.completeStructure(piece);
    const event = w.narrator.fire(w, w.content.events.raid);
    event.aim = 'plunder';
    w.chooseEvent(event.id, 0);
    for (let i = 0; i < 24000; i++) {
        w.tick();
        if (w.raid?.enemies.some(e => Math.hypot(e.x - x, e.y - y) < 11)) break;
    }
    if (!w.raid) throw new Error('Raid scene did not start');
    root.zoom = 1.4;
    root.focusRect(x - 6, y, 14, 14);
}

const server = await new Promise((resolve) => {
    const s = createServer((req, res) => {
        const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^([/\\])+/, '');
        let file = join(BUILD, path || 'index.html');
        if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
        if (!existsSync(file)) return res.writeHead(404).end();
        res.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream' });
        createReadStream(file).pipe(res);
    });
    s.listen(0, '127.0.0.1', () => resolve(s));
});
const url = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch({ executablePath: process.env.HB_BROWSER ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
async function capture(lang) {
    const suffix = lang === 'en' ? '' : lang === 'zh-Hans' ? '-zh' : '-' + lang.toLowerCase();
    for (const shot of SHOTS) {
        // The English smoke suite already captures these three scenes.
        if (lang === 'en' && !['autumn', 'winter'].includes(shot.name)) continue;
        if (process.env.HB_SHOTS && !process.env.HB_SHOTS.split(',').includes(shot.name)) continue;
        const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, locale: lang });
        await context.addInitScript((text) => {
            localStorage.clear();
            if (text) localStorage.setItem('hearthbound.save.1', text);
            // The game's guide (sims docs/GUIDE.md): no tip, advice, welcome or "what's new" line over the shots.
            localStorage.setItem('hearthbound.settings', JSON.stringify({ tips: false, advice: false }));
            localStorage.setItem('hearthbound.guide.1', JSON.stringify({ seen: [], welcomed: true }));
        }, shot.save ? readFileSync(join(SAVES, `${shot.save}.json`), 'utf8') : null);
        const page = await context.newPage();
        page.on('pageerror', (e) => console.log(`page error: ${e.message}`));
        await page.goto(`${url}?lang=${lang}` + (shot.season ? '&season=' + shot.season : ''));
        await page.waitForFunction(() => globalThis.hearthbound?.artReady === true, null, { timeout: 60000 });
        const raid = shot.name === 'raid';
        if (raid) await page.evaluate(showRaid);
        await page.waitForTimeout(1000);
        await page.evaluate((name) => {
            const g = globalThis.hearthbound;
            const r = g.root;
            for (let i = 0; i < 40 && r.cards.isOpen; i++) r.cards.showNext();
            const events = g.world.events;
            for (let i = events.length - 1; i >= 0; i--) if (events[i].text?.k === 'root.welcomeBack') events.splice(i, 1);
            if (name === 'raid') return;
            const xs = [], ys = [];
            for (const room of g.world.structures.rooms) { xs.push(room.x, room.x + room.def.width - 1); ys.push(room.y, room.y + room.def.height - 1); }
            const pad = ['colony', 'night'].includes(name) ? 0.5 : 2;
            const x0 = Math.min(...xs) - pad, y0 = Math.min(...ys) - pad;
            r.focusRect(x0, y0, Math.max(...xs) - x0 + pad + 1, Math.max(...ys) - y0 + pad + 1);
        }, shot.name);
        await page.waitForFunction(() => !globalThis.hearthbound.root.camGoal, null, { timeout: 10000 }).catch(() => console.log('camera did not settle'));
        // Let the fades finish (FADE_SECONDS) and particles fill the air.
        await page.waitForTimeout(['autumn', 'winter'].includes(shot.name) ? 3500 : 900);
        const file = join(OUT, `${shot.name}${suffix}.png`);
        await page.screenshot({ path: file });
        console.log(file, await page.evaluate(() => { const w = globalThis.hearthbound.world; return `day ${w.clock.day} ${w.clock.hour}:00 ${w.season}`; }));
        await context.close();
    }
}
try {
    const langs = process.env.HB_LANGS?.split(',') ?? LANGS;
    if (langs.some(lang => !LANGS.includes(lang))) throw new Error('Unknown locale in HB_LANGS');
    for (let i = 0; i < langs.length; i += 2) await Promise.all(langs.slice(i, i + 2).map(capture));
} finally {
    await browser.close();
    server.close();
}
