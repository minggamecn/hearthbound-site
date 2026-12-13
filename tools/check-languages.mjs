// Run from the site with Node 22 and the sibling game's Playwright installation.
import assert from 'node:assert/strict';
import { createReadStream, existsSync, mkdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = resolve(import.meta.dirname, '..');
const game = resolve(process.env.HB_GAME ?? join(root, '../sims'));
const { chromium } = await import(pathToFileURL(join(game, 'node_modules/playwright-core/index.mjs')));
const locales = { en: '', de: 'de/', fr: 'fr/', es: 'es/', 'pt-BR': 'pt-br/', ja: 'ja/', ko: 'ko/', 'zh-Hans': 'zh/', 'zh-Hant': 'zh-hant/' };
const pages = ['', 'support/', 'privacy/', 'terms/'];
const base = '/hearthbound-site/';
const production = 'https://minggamecn.github.io' + base;
const store = 'https://play.google.com/store/apps/details?id=com.mz.htbd';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg' };
const errors = [];
const server = createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const path = resolve(root, url.pathname.slice(base.length), url.pathname.endsWith('/') ? 'index.html' : '');
  const mime = types[extname(path)];
  if (!url.pathname.startsWith(base) || !path.startsWith(root + sep) || !mime || !existsSync(path)) {
    errors.push('Missing resource ' + url.pathname);
    res.writeHead(404).end();
    return;
  }
  res.writeHead(200, { 'Content-Type': mime });
  createReadStream(path).pipe(res);
});

async function checkPages(browser, site) {
  const tab = await browser.newPage({ locale: 'en-US', reducedMotion: 'reduce' });
  tab.on('pageerror', error => errors.push(error.message));
  const ids = new Map();
  const links = new Set();
  const routes = Object.entries(locales).flatMap(([lang, dir]) => pages.map(page => ({ lang, dir, page })));
  routes.push({ lang: 'en', dir: '', page: '404.html' });
  for (const { lang, dir, page } of routes) {
    const url = site + dir + page;
    await tab.goto(url);
    assert.equal(tab.url(), url);
    const info = await tab.evaluate(async () => {
      await Promise.all([...document.images].map(img => { img.loading = 'eager'; return img.decode(); }));
      const select = css => [...document.querySelectorAll(css)];
      return {
        lang: document.documentElement.lang,
        ids: select('[id]').map(el => el.id),
        labels: select('[aria-labelledby]').flatMap(el => el.getAttribute('aria-labelledby').split(' ')),
        canonical: document.querySelector('link[rel=canonical]')?.href,
        alternate: select('link[rel=alternate]').map(el => [el.hreflang, el.href]),
        choices: select('.languages a').map(el => [el.lang, el.href]),
        current: select('.languages a[aria-current]').map(el => el.lang),
        links: [...document.links].map(el => el.href),
        shots: select('img[src*="assets/shots/"]').map(el => el.src.split('/').pop()),
        dates: select('.policy-date time').map(el => el.dateTime),
        text: document.body.textContent
      };
    });
    assert.equal(info.lang, lang, url);
    ids.set(new URL(url).pathname, info.ids);
    assert.equal(new Set(info.ids).size, info.ids.length, url);
    for (const label of info.labels) assert(info.ids.includes(label), url + ' #' + label);
    assert.doesNotMatch(info.text, /[{}]|undefined|@mail|ming\.life@/);
    for (const link of info.links) if (link.startsWith(site)) links.add(link);
    if (page !== '404.html') {
      const entries = Object.entries(locales);
      assert.deepEqual(info.ids, ids.get(base + page), 'Mismatched section IDs in ' + url);
      assert.equal(info.canonical, production + dir + page);
      assert.deepEqual(info.current, [lang]);
      assert.deepEqual(info.alternate, [...entries, ['x-default', '']].map(([l, d]) => [l, production + d + page]));
      assert.deepEqual(info.choices, entries.map(([l, d]) => [l, site + d + page + (l === 'en' && !page ? '?lang=en' : '')]));
      assert.equal(info.links.filter(href => href === store).length, !page ? 2 : page === 'support/' ? 1 : 0, url);
      if (!page) {
        assert(info.text.includes('0.1.6') && info.text.includes('42'), url);
        const suffix = dir ? '-' + dir.slice(0, -1) : '';
        const scenes = ['settler', 'colony', 'night', 'lesson', 'autumn', 'winter', 'raid', 'region', 'chronicle'];
        assert.deepEqual(info.shots, scenes.map(scene => scene + suffix + '.webp'), url);
      } else {
        assert(info.links.some(href => href.startsWith('mailto:wdswmz@gmail.com')), url);
        if (page !== 'support/') assert.deepEqual(info.dates, ['2026-11-09', '2026-12-13']);
      }
    }
    for (const width of page ? [320, 768, 1280] : [320, 360, 390, 740, 741, 960, 1440]) {
      const height = width < 741 ? 720 : 990;
      await tab.setViewportSize({ width, height });
      if (await tab.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)) errors.push('Overflow ' + width + ' ' + url);
      if (process.env.HB_SCREENSHOTS && !page && [390, 1440].includes(width)) {
        await tab.screenshot({ path: join(process.env.HB_SCREENSHOTS, lang + '-' + width + '.png') });
      }
    }
    if (page !== '404.html') {
      await tab.setViewportSize({ width: 320, height: 568 });
      const summary = tab.locator('.languages summary');
      await summary.click();
      const menu = await tab.locator('.language-options').boundingBox();
      if (process.env.HB_SCREENSHOTS && lang === 'fr' && page === 'support/') {
        await tab.screenshot({ path: join(process.env.HB_SCREENSHOTS, 'menu.png') });
      }
      assert(menu && menu.x >= 0 && menu.x + menu.width <= 320 && menu.y + menu.height <= 568, url);
      await tab.keyboard.press('Escape');
      assert(await tab.locator('.language-options').isHidden());
    }
  }
  for (const link of links) {
    const { pathname, hash } = new URL(link);
    assert(ids.has(pathname) && (!hash || ids.get(pathname).includes(hash.slice(1))), link);
  }
  console.log('Checked ' + routes.length + ' pages and ' + links.size + ' internal destinations.');
}

async function checkLanguages(browser, site) {
  const regional = { 'zh-TW-u-nu-latn': 'zh-hant/', 'zh-TW': 'zh-hant/', 'zh-HK': 'zh-hant/', 'zh-MO': 'zh-hant/', 'zh-Hans-HK': 'zh/', 'pt-PT': 'pt-br/', 'es-MX': 'es/', 'it-IT': '' };
  for (const [locale, dir] of Object.entries({ ...locales, ...regional })) {
    const tab = await browser.newPage({ locale, reducedMotion: 'reduce' });
    await tab.goto(site + '?ref=play#updates', { waitUntil: 'commit' });
    await tab.waitForURL(site + dir + '?ref=play#updates', { timeout: 5000 });
    await tab.goto(site + '?lang=en');
    assert.equal(tab.url(), site + '?lang=en');
    await tab.close();
  }
  const override = await browser.newPage({ locale: 'de-DE' });
  await override.goto(site + '?lang=ja&ref=play#updates', { waitUntil: 'commit' });
  await override.waitForURL(site + 'ja/?ref=play#updates', { timeout: 5000 });
  await override.close();
  for (const javaScriptEnabled of [true, false]) {
    const tab = await browser.newPage({ locale: 'fr-FR', javaScriptEnabled, reducedMotion: 'reduce' });
    await tab.goto(site + 'ko/support/#refunds');
    await tab.locator('.languages summary').click();
    await tab.locator('.languages a[lang=de]').click();
    await tab.waitForURL(site + 'de/support/' + (javaScriptEnabled ? '#refunds' : ''), { timeout: 5000 });
    await tab.close();
  }
  console.log('Locale selection, English override and language links passed.');
}

const browser = await chromium.launch({ executablePath: process.env.HB_BROWSER ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
try {
  if (process.env.HB_SCREENSHOTS) mkdirSync(process.env.HB_SCREENSHOTS, { recursive: true });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const site = 'http://127.0.0.1:' + server.address().port + base;
  await checkPages(browser, site);
  await checkLanguages(browser, site);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  server.close();
}
