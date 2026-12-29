# Expressive Gmail: notes for agents

Read README.md first. PRODUCT.md holds product truth, DESIGN.md the visual system.

## Rules

- One codebase for Chrome, Firefox and Safari, desktop and phone (Firefox for Android, Safari on iOS via `npm run safari:ios`). Always build with `--mv3`. Safari has no main-world content scripts and no identity API, and neither has Firefox for Android; check both when touching entrypoints or auth. Phones load desktop Gmail through `src/shared/mobile.ts`; `node scripts/smoke-extension.mjs --phone` checks that path.
- Every mail source implements `src/app/data/backend.ts`. UI code never imports a backend directly; it goes through `backend()` in `src/app/data/client.ts`, and gates features on `capabilities`.
- All inboxes and circles run on a merged backend whose ids are `<account key>~<id>` (`src/app/data/accounts/ids.ts`). Anything kept in this browser per thread (pins, notes, reminders, dismissed nudges) is keyed by `rawId()`; never compare a stored id with a list id directly. "Me" is a set of addresses: use `useMe()` / `isMe()`, not `account.email`.
- The installed app's APIs (manifest, install, badge, `mailto:`, launches) belong to the top page: `src/shared/pwa-host.ts` in the content script owns them, and the frame asks through `src/app/lib/appHost.ts`. `preview/frame.html?app=install|standalone` fakes that page for tests.
- Mutations go through `mail.*` in `src/app/data/actions.ts` so they get optimistic updates, undo and error snackbars.
- Design tokens only. Colors are `--md-sys-color-*` roles (Google's web palette by default, Material You dynamic schemes optionally); shape, motion and type come from `src/app/theme/tokens.css`.
- No borders on one side of a container, no em dashes, no bounce easing (UI springs use the 0.8-damped curve), no AI-sounding copy.
- Icons are a subset font. New icon names go in `src/app/ui/icon-names.json`, then `npm run fonts`.
- Gmail never opens on its own: no tab, window or page on install, update, launch or any other event, in any browser or the Mac app. Only a click opens it (the popup, a notification, a button). `node scripts/smoke-extension.mjs` fails if installing, updating or starting the extension opens a tab.
- Demo content is fictional (example.com domains, invented brands). Never add real people or companies.
- Test against the demo mailbox (`npm run preview`, port 5199). Never point automated tests at a real Gmail account.

## Site skins (fork)

Other Google sites keep their own app and are restyled in place by `src/sites/`, in the Gmail app's theme:

- `src/entrypoints/sites.content.ts` is the one content script; `src/sites/hosts.ts` lists the hosts (wxt.config.ts reads it for the font resources) and `src/sites/index.ts` maps each host to its skin. Typecheck fails if a host has no skin.
- `src/sites/skin.ts` injects the shared tokens (`theme/fonts.css`, `theme/sys.css`, `theme/roles.css`), `src/sites/components.css` (Google's shared menus, tooltips, dialogs, buttons) and the site sheet, and writes the colour roles from Settings > Appearance through `theme/scheme.ts`, the resolver ThemeProvider uses. It follows setting changes live. "System" follows the OS, as Gmail does, live and under the theme cross-fade, whatever the site's own setting (Keep's dark theme checkbox, Calendar's device default). The site's own scheme lands on `html[data-site-scheme]` so a sheet can adapt what the site drew for its scheme (Keep's icons are images). It is read from the site's own body background: components.css paints the frame on `body:not([data-expressive-probe])`, and skin.ts marks the body for the read, so only the body restyles. A site that paints its page from the tokens the skin sets (Calendar) would only report the skin's own theme that way, so its skin says with `siteDark`. Paint the body's background nowhere else, and never switch the skin's sheets off to read the page (that restyles everything and restarts every transition).
- A skin (`SiteSkin`) can add `options` (choices in the theme sheet, stored in `bg.sites.v1` by `src/sites/prefs.ts`, written to `html[data-expressive-<key>]`), `themeCss` (CSS worked out from the scheme, rewritten with the colour roles), `button` (where the theme button goes in the site's top bar) and `enhance` (script for what CSS can't do).
- The theme button opens `src/sites/ui/ThemeSheet.tsx`, built from the app's own settings pieces (`ThemeSwatches`, `themeOptions`, `RadioRow`, `features/settings/sheet.css`), so a change there shows in Gmail too.
- A site sheet scopes to `[data-expressive='<name>']`, uses roles and tokens only, uses `!important`, and changes colour, shape, type and motion, not layout or behaviour. Name each obfuscated class once in the sheet's header comment.
- Add a site: its host in `hosts.ts`, `src/sites/<name>/index.ts` and `<name>.css`, an entry in `index.ts`, and a row in the popup (`SITES` in `src/entrypoints/popup/main.tsx`). Each skin can be switched off there (`bg.enabled.<name>`, `src/sites/enabled.ts`), live. `tests/unit/site-skins.test.ts` covers the runtime.
- Selectors without browser automation: build with `VITE_SKIN_CAPTURE=1 npm run build:chrome`, load it, and use the site. `src/sites/capture.ts` saves each new state's structure (tags, classes, roles, labels, sizes, a few computed styles; never text) to extension storage, and `python3 -I scripts/read-skin-capture.py "<profile>/Local Extension Settings/<extension id>" <out dir>` reads it back from disk. Alt+Shift+C records the page as it is, for states the capture doesn't tell apart (a selected item); the site's stylesheets are saved with the first record and each manual one. Open dialogs and menus are recorded first, under `## layer`. Ask for every state in one round (each view, each dialog, menu and picker, a selected item, light and dark). Sheets the page can't read (gstatic) are listed by URL in the CSS dump: fetch them with curl. Ship a normal build afterwards.
- Colour first through tokens: Google's GM3 components read `--gm3-sys-color-*` (and `-rgb` triplets), which skin.ts sets from the theme (`gm3Css`). Write rules for what the site paints itself. With Google's default palette that mapping changes nothing you can see, so a skin also needs its own shapes, type and surfaces to look different.
- Before writing a rule, grep the site's CSS for what it already does there. What Keep taught: the site's own shadow (often on a wrapper or pseudo-element) doubles with ours; overlays it adds (selection rings, focus) need the same corners; content inside large corners needs inset; set fonts on text, never on icon-font elements; a scale zoom shrinks corners (`keep/zoom.ts`); hover lifts one step (elevation 1); dialogs, pickers and selection bars need covering, not just the main view. What Calendar taught: a GM3 menu or dialog draws its corners and colour on the outer surface and its shadow on a child `span.MMvswb` (`border-radius: inherit`), so restyle the surface and leave the list inside it bare; GM3 items and buttons carry their own state layer (`span.UTNHae`), so don't add a hover fill; a class that marks today or a selection often sits on a whole column too, so check every element that carries it; sites key views on body attributes (`data-viewfamily`), so mocks need them; on a box with mixed corners use half its height for a pill end, never the full token (9999px), or the browser scales every corner down and the small ones vanish. A rule keyed on a role catches every element with it: Keep's snackbar is an `alertdialog`, so the dialog rule painted it light under Keep's white text, and its search filters are a `listbox`, so the menu rule gave them a menu's surface and shadow. Google's chosen-people chips are a `listbox` as well (`.qpLcp`), so the menu rules skip them. Check a role rule against everything that carries the role. `scrollbar-color` switches `::-webkit-scrollbar` off, so a site that insets its layout by its own scrollbar width (Calendar's 16px) goes out of line; such a site keeps its scrollbars, recoloured. Keep paints many icons as images in its own colours; to draw one in the theme's, copy its computed `background-image` to a custom property and use it as a mask (`keep/search.ts`).
- Check a skin in a Playwright mock built from the capture plus the site's real rules, in light and dark, before handing it over.

## Checks before reporting

```bash
npm run typecheck
```

```bash
npm test
```

```bash
npm run test:e2e
```

`node scripts/capture.mjs <dir> [filter]` screenshots every major state of the preview for visual review.
