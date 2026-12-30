/**
 * Localized game screenshots for the site: the store colony through the year, its people and dog, a Lesson and a raid.
 * Uses the smoke tests' iPhone size (390 x 844 CSS px at 3x). HB_LANGS and HB_SHOTS filter, e.g. de,fr and pets,night.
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
// Without a save, a shot plays a new colony. `frame` fits every room on screen.
const SHOTS = [
    { name: 'raid', save: 'event', setup: showRaid },
    { name: 'lesson', setup: showLesson, card: true },
    { name: 'colony', save: 'colony', season: 'summer:0.4', frame: true },
    { name: 'night', save: 'night', season: 'summer:0.4', frame: true },
    { name: 'autumn', save: 'colony', season: 'autumn:0.92', frame: true },
    { name: 'winter', save: 'winter', season: 'winter:0.4', frame: true },
    { name: 'settler', save: 'settler', setup: showSettler },
    { name: 'region', save: 'later', setup: showRegion },
    { name: 'chronicle', save: 'later', setup: showChronicle },
    { name: 'pets', save: 'pets', setup: showAdoption, card: true },
    { name: 'welcome', save: 'colony', card: true },
];

// Someone at work, the wisest first: their sheet says what they are doing and why.
function showSettler() {
    const { world, root } = globalThis.hearthbound;
    const working = world.settlers.filter(s => s.alive && s.away < 0 && s.activity?.job);
    root.select(working.sort((a, b) => b.wisdom - a.wisdom)[0]);
}

function showRegion() {
    const { world, root } = globalThis.hearthbound;
    root.openRegion();
    root.sheet.setLevel(2);
    root.pickSite(world.region.sites.findIndex(s => s.kind === 'ruin' && s.usesLeft > 0 && !s.explored));
}

function showChronicle() {
    const { root } = globalThis.hearthbound;
    root.openChronicle();
    root.sheet.setLevel(2);
}

// The save is from just before the stray makes up its mind. The simulation picks the companion and the name.
function showAdoption() {
    const { world, root } = globalThis.hearthbound;
    const dog = world.pets.dogs[0];
    for (let tick = 0; tick < 600 && !dog.name; tick++) world.tick();
    if (!dog.name) throw new Error('The stray did not choose anyone');
    root.focusRect(dog.x, dog.y, 1, 1);
}

// Leave the first Lesson card on screen.
function showLesson() {
    const { world } = globalThis.hearthbound;
    for (let i = 0; i < 3 * 14400; i++) {
        world.tick();
        for (const event of world.narrator.awaitingChoice()) world.chooseEvent(event.id, world.content.events[event.def].default);
        const learned = world.events.find(e => e.lesson);
        if (!learned) continue;
        world.events.splice(0, world.events.length, learned);
        return;
    }
    throw new Error('Nobody learned a Lesson');
}

// Ring the village with a palisade and run a band of raiders up to it.
function showRaid() {
    const { world: w, root } = globalThis.hearthbound;
    const rooms = w.structures.rooms;
    const x0 = Math.min(...rooms.map(r => r.x)) - 3, y0 = Math.min(...rooms.map(r => r.y)) - 3;
    const x1 = Math.max(...rooms.map(r => r.x + r.def.width)) + 2, y1 = Math.max(...rooms.map(r => r.y + r.def.height)) + 2;
    for (const node of ['palisades', 'watchtower']) if (!w.research.done.includes(node)) w.research.done.push(node);
    w.placeDefence('palisade', { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 });
    w.mind.run(w);
    for (const piece of Array.from(w.structures.all())) if (!piece.built && piece.def.defence) w.completeStructure(piece);
    const event = w.narrator.fire(w, w.content.events.raid);
    event.aim = 'plunder';
    w.chooseEvent(event.id, 0);
    const near = e => e.x >= x0 && e.x <= x1 && e.y > y0 - 5 && e.y < y1 + 5;
    for (let i = 0; i < 30000 && !w.raid?.enemies.some(near); i++) w.tick();
    if (!w.raid) throw new Error('Raid scene did not start');
    root.focusRect(x0 - 1, y0 - 1, x1 - x0 + 3, y1 - y0 + 3);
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
        await page.evaluate((name) => {
            const { root, world } = globalThis.hearthbound;
            if (name === 'welcome') return;
            for (let i = 0; i < 40 && root.cards.isOpen; i++) root.cards.showNext();
            root.setSpeed(0);
            for (let i = world.events.length - 1; i >= 0; i--) if (world.events[i].text?.k === 'save.resumed') world.events.splice(i, 1);
        }, shot.name);
        if (shot.setup) await page.evaluate(shot.setup);
        if (shot.card) await page.waitForFunction(() => globalThis.hearthbound.root.cards.isOpen, null, { timeout: 10000 });
        else {
            await page.waitForTimeout(1000);
            await page.evaluate(() => {
                const { cards } = globalThis.hearthbound.root;
                for (let i = 0; i < 40 && cards.isOpen; i++) cards.showNext();
            });
        }
        if (shot.frame) await page.evaluate((name) => {
            const { root, world } = globalThis.hearthbound;
            const xs = [], ys = [];
            for (const room of world.structures.rooms) { xs.push(room.x, room.x + room.def.width - 1); ys.push(room.y, room.y + room.def.height - 1); }
            const pad = ['colony', 'night'].includes(name) ? 0.5 : 2;
            const x0 = Math.min(...xs) - pad, y0 = Math.min(...ys) - pad;
            root.focusRect(x0, y0, Math.max(...xs) - x0 + pad + 1, Math.max(...ys) - y0 + pad + 1);
        }, shot.name);
        await page.waitForFunction(() => !globalThis.hearthbound.root.camGoal, null, { timeout: 10000 }).catch(() => console.log('camera did not settle'));
        // Let the fades finish (FADE_SECONDS) and particles fill the air.
        await page.waitForTimeout(['autumn', 'winter'].includes(shot.name) ? 3500 : 900);
        if (await page.evaluate(() => globalThis.hearthbound.root.cards.isOpen) !== !!shot.card) throw new Error(`${lang} ${shot.name}: ${shot.card ? 'no card' : 'a card'} on screen`);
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
