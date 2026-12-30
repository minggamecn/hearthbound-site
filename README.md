# Hearthbound website

The public site for Hearthbound, served by GitHub Pages at
<https://minggamecn.github.io/hearthbound-site/>. Plain HTML and CSS: no build step, no
JavaScript framework, no external services, no cookies, no analytics.

The game itself lives in the `sims` repository (Cocos Creator project). Its design documents
are the source of truth for anything the site says about the game: `docs/GDD.md`, and
`docs/TRIAL.md` for the free year and the full game.

## Languages and routes

Each language has a homepage, `support/`, `privacy/` and `terms/`. For example, French
support lives at `/fr/support/` under the site root.

| Language | HTML language | Directory |
| --- | --- | --- |
| English | en | `/` |
| Deutsch | de | `/de/` |
| Français | fr | `/fr/` |
| Español | es | `/es/` |
| Português (Brasil) | pt-BR | `/pt-br/` |
| 日本語 | ja | `/ja/` |
| 한국어 | ko | `/ko/` |
| 简体中文 | zh-Hans | `/zh/` |
| 繁體中文 | zh-Hant | `/zh-hant/` |

Only the root homepage runs `choose-language.js`. It uses the first supported browser
language, falling back to English. Portuguese opens the Brazilian edition. Chinese uses
the requested script, or Traditional for Taiwan, Hong Kong and Macao and Simplified
elsewhere. A query such as `?lang=fr` takes priority. English homepage links use `?lang=en`
to prevent another redirect. Direct links to support, privacy and terms stay in the
requested language.

The header menu links to the same page in each language. `languages.js` carries over
the section fragment, closes the menu on Escape and handles clicks outside it. The links
also work without JavaScript. Language selection requires no cookies or browser storage.
`styles.css` is shared across all pages. GitHub Pages uses `404.html` for unknown URLs
and `.nojekyll` to serve the files directly.

## Images

Everything in `assets/` comes from the game repository:

- `hero.webp`, `og-image.jpg`: `store/art/store_feature_graphic.png`.
- `icon-*.png`, `apple-touch-icon.png`, `favicon-32.png`: `store/art/app_icon.png`.
- `shots/*.webp` contains 600 px wide screenshots with a suffix matching the language
  directory (no suffix for English). `tools/season-shots.mjs` captures them all to `build/site/`
  with the game's web build and store saves, using the same village in every language. To refresh
  some of them, set `HB_LANGS` to e.g. `fr,zh-Hans` and `HB_SHOTS` to e.g. `pets,night`.
- `settlers/settler-NN.webp`: the first (content) frame of `por_settler_NN`.
- `art/*.webp`: the `ill_biome_*`, `ill_event_*` and `ill_chronicle_*` banners.

Rebuild them after the art or the game's screens change (needs Pillow):

```sh
node tools/season-shots.mjs              # after a web build and tools/store/colony.ts in the game
python tools/make-images.py --shots      # the screenshots only, reads ../sims
python tools/make-images.py              # everything; pass the game repository's path if it isn't ../sims
```

Languages can be captured in parallel by running the first command once per `HB_LANGS` group.

It overwrites `assets/` with the same file names, so the pages pick the new images up.

## Editing

Update all nine versions of a page together, including navigation, page metadata and
image descriptions. Keep the same section IDs for deep links. Each page needs a canonical
URL, alternate links for all nine languages and an `x-default` link to the English page.

- Follow the game's `assets/resources/i18n/<language>.json` catalog for controls and terms.
  Keep settler names in Latin letters as in the game.
- Game terms in Chinese follow the game's catalog (`assets/resources/i18n/zh-Hans.json`):
  聚落, 方针, 提议, 教训, 阅历, 贤者, 远景, 开拓者, 传家宝, 传承堂, 编年史, 解锁完整版, 指派.
- Links between pages are relative, so the site works under the repository path and under a
  custom domain. `404.html` is the exception: GitHub serves it from any URL, so it uses absolute
  `/hearthbound-site/` paths.
- Keep the support address `wdswmz@gmail.com` and operator name Ming Zhu consistent across
  the store listings, support pages, privacy policies and terms.

### Store links and game updates

Each homepage links to the [App Store](https://apps.apple.com/us/app/hearthbound-colony-sim/id6846942795)
and [Google Play](https://play.google.com/store/apps/details?id=com.mz.htbd) from the hero
and free-year sections. Support pages use the same listings for updates.
Each language links to its own country's App Store: `us`, `de`, `fr`, `mx` (the game's Spanish is Latin
American), `br`, `jp`, `kr` and `tw`. Simplified Chinese uses `us`, because the game isn't in mainland
China's store. The list is `STOREFRONTS` in `tools/check-languages.mjs`.

Check the public versions separately. Apple and Google use different version numbers.
Compare the listings with `../sims/CHANGELOG.md`, `../sims/store/app-store/` and the game
data before updating `#updates` in each language. Add any new controls to support and
refresh the release checks in `tools/check-languages.mjs`.

`#updates` previews Android 0.1.8, which was not on Google Play yet on December 30, 2026. `#newcomers`
describes the versions in both stores. When 0.1.8 is live, change the `#updates` label from
"Coming in" to the released version in all nine languages and drop 0.1.7 from `#newcomers`.

### When the policies change

Update the last updated date in all nine languages. Move the effective date only when the change
alters what readers agree to. The game uses StoreKit on Apple devices and Google Play Billing
on Android. If a feature changes how the game handles data, update the policy and the
relevant App Store privacy and Google Play Data safety disclosures before shipping.

## Preview

Serve the parent folder so the `/hearthbound-site/` path works like on GitHub Pages:

```sh
cd ..
python -m http.server 3000     # http://localhost:3000/hearthbound-site/
```

Run the browser checks from the site root with Node 22, Chrome and the game's installed
`playwright-core` dependency. They start their own local server.

```sh
node tools/check-languages.mjs
```

The checks cover all pages, assets, links, both stores, localized restore instructions,
locale routing, menu interaction and mobile and desktop widths. Set `HB_GAME` for a
different game checkout, `HB_BROWSER` for the
Chrome executable and `HB_SCREENSHOTS` to save homepage previews in a directory.

## Deploy

GitHub Pages serves the `main` branch root (**Settings → Pages → Source: Deploy from a branch**,
branch `main`, folder `/`). Every push is live within about a minute.

Store listing URLs

- Privacy policy: `https://minggamecn.github.io/hearthbound-site/privacy/`
- Support: `https://minggamecn.github.io/hearthbound-site/support/`
- Website (store listing contact details): `https://minggamecn.github.io/hearthbound-site/`

To use a custom domain, add a `CNAME` file, update the canonical, alternate and `og:` URLs at the
top of every page, and change the absolute paths in `404.html`.
