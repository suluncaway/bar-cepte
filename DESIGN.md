---
name: Bar Cepte — Matchbox & Coaster
mode: operate (app, recipe/guide pages); persuade (landing)
---

# Bar Cepte design system

Turkish matchbox-and-coaster print ephemera on deep ink. Flat two-colour print, round coaster discs, one hue per section. No glow, glass, gradients or gradient text.

## Colour (dark, default)

| Token | Value | Job |
|---|---|---|
| `--bg-main` | `#092328` | Deep teal ink ground (palette: `#092328` · `#12544f` · `#2a835f` · `#8bbb92`) |
| `--surface` / `--surface-raised` / `--surface-sunk` | `#161d2a` / `#1e2738` / `#0a0e16` | Boards, raised controls, inputs |
| `--ink` | `#f3ead8` | Cream print ink (text) |
| `--muted` / `--faint` | `#aeb4c2` / `#7d8496` | Secondary text / placeholders |
| `--keyline` / `--keyline-strong` | cream @ 26% / 40% | 2px card keylines, 1.5px control outlines |
| `--citrus` | `#8bbb92` | **Action only**: primary buttons, selected filters (sage). Ink text `#092328` |
| `--mint` | `#52c495` | Makeable / selected ingredient / "ready" counts. Ink `#06241a` |
| `--cherry` | `#e0505c` | Missing / gaps / favourites |
| `--night` | `#6f9be8` | Links on secondary |
| `--clay` | `#e8834e` | Shopping, sponsor, "today", striker |

Every hue fill carries dark ink, never white. Nav tabs take the hue of their section's job when active: ingredients/Barım mint, Favoriler cherry, Alışveriş clay, everything else citrus. On phones the bar is four fixed tabs plus "Daha fazla", which opens the secondary sections as full-width rows above the bar and wears the active secondary section's hue when it is collapsed.
Light theme (opt-in `html[data-theme=light]`): same print on cream board `#efe6d2`, darker hue variants.

## Type

- Display: **Big Shoulders Display** 800, uppercase for page/section/card titles, line-height ~0.95–1, tracking ≈ 0.
- Body/UI: **Onest** 400–700. Measures and counts use `tabular-nums`.
- Floor: no text below 12px. No kicker/eyebrow labels above headings (hidden via CSS).

## Shape & material

- Radii: 8px controls, 10px inner, 14px cards. Circles are reserved for coaster discs (hero photo, today's cocktail, step numbers, stamps, brand mark).
- Cards: flat `--surface` with 2px keyline; no nested bordered boxes (inner sections separated by a 2px top keyline).
- Depth: only soft offset shadow on hover/overlay (`0 10px 28px rgba(3,6,12,.45)`).

## Signature moves

1. **Coaster stamp** — makeable cocktail cards (`#recipes-ready`) carry a rotated mint disc with a check; missing cards a cherry dashed ring.
2. **Matchbox striker** — `#smart-recommendation-banner` has a 12px clay/brown striker band on its leading edge; "+X kokteyl" renders as a citrus matchstick tag with a cherry head.

3. **Timer coaster** — the shaker timer (`#timer-coaster`) is a coaster disc whose rim fills with mint as the countdown runs (`--p` 0→1); at zero a rotated mint "SERVİS ET / SERVE IT" stamp (`#timer-stamp`, role=status) lands on the rim. Start/Pause is flat citrus (`.timer-toggle-btn`, outlined while running).

## Motion

Exponential ease-out `cubic-bezier(.16,1,.3,1)`. Page-in 300ms fade/rise; stamp lands with a short rotate-scale. All disabled under `prefers-reduced-motion`.

## Files

`vivid.css` (app theme layer, loaded last), `style.css` (font import), `landing.css`, `scripts/build-recipe-pages.js` STYLE (static tarif/rehber/info pages — regenerate after changes).

## Icons

No emoji in the UI. Icons are 24×24 line drawings (2px stroke, round caps) in `icons.css`, used as `<i class="bci bci-NAME" aria-hidden="true"></i>` and drawn in `currentColor` via CSS mask. Plain-text contexts (toasts, alerts, `<option>`, textContent) carry no icon.

## App home (#editorial-hero)

The hero shows the user's own bar: `#home-bar` (rendered by `renderHomeBar` in game.js from the same results as the recipe lists, skipped while a search or favourites filter is active) holds a mint tabular count of ready drinks, up to four coasters (ready first, then one-missing as cherry rings) that open the recipe, a "see all" link to Tarifler, and a matchbox striker whose button is the existing `data-action="ingredient"`. Empty bar = a dashed note. The primary button reads "Barımı oluştur" while the bar is empty and "Malzeme ekle" once it holds something. The daily cocktail card says "Günün kokteyli" first in its meta line, never as a kicker. Headline is one colour; no eyebrow, no hero note, no arrows in button text. Phones show the coasters 2×2. Styles live at the end of vivid.css.

## Tarifler & Malzemelerim

Tarifler is titled "Barınla neler yapabilirsin?" (Malzemelerim keeps "Senin barında ne var?"). Filter captions and the "Ortam" label are sentence case; "Rastgele" is a neutral outline (citrus stays for the primary action and selected filters). Card stamps sit on the photo's lower-right corner so they never cover "Detay"; taste tags are sentence case and data badges use Onest tabular figures, not mono. The smart-advice banner uses the same leading-edge matchbox striker as home. On Malzemelerim the bar tray and its chips are mint (owned), the desktop shelf is a wrapping grid with no arrow buttons, unselected tiles carry a neutral keyline, and the CTA reads "N hazır tarifi gör" (set by `renderHomeBar`), sticky above the tab bar on phones. Kitchen items are the "Mutfak & Garnitür" filter here (with its own sub-filters), not a separate tab. On phones the tray is one scrolling line with "Tümünü gör", and Tarifler's search panel has no box and no repeated bar count, so results start on the first screen.

## Other panels & footer

Barım, Tarif ekle, Tariflerim, Alışveriş and Yedekleme share one 920px column. Each panel's title is a Big Shoulders display heading in ink (uppercase, like Tarifler/Malzemelerim; Barım's inventory card uses sentence case to match its sibling panels), with no icon. No boxes inside boxes: shopping rows are keyline-separated, Barım's stat tiles are sunk fills with display figures, owned ingredients in Barım are mint outline chips. Tarif ekle has a visible label above every field; placeholders are examples only. Empty Tariflerim and Alışveriş use `.empty-state` with one action. In Yedekleme copying the code is the filled button; restoring, which replaces data, is an outline. "Aldım" is a mint fill, "Sil"/"Hepsini sil" cherry. Barım's advice uses the matchbox striker. The footer legal note is a quiet keyline box in sentence case with a cherry 18+ mark; footer links wrap on phones.

## Landing (landing.html / landing.css)

The intro page every website visit opens with, before the app (`intro.js`: once per browser tab; skipped for installed apps, shared links, crawlers and links from other pages of the site). One loud thing: the pinned opening scene, where scrolling pours gin, Campari and vermouth into a drawn glass until the Negroni gets its mint stamp. With reduced motion it is a plain page with the finished drink.

Cocktails here are cartoon drawings from the `art(id)` generator in landing.html: one 7–8px ink outline, flat fills, one shade on the right, one white shine, on a flat coloured ground. No photos, faces or gradients on this page. The shelf demo drives 11 real recipes (ice, sugar, garnish ignored): makeable = full colour, mint ring and check; missing = faded with a cherry dashed ring naming the gap. Feature fields are flat palette colours with dark ink in both themes. No eyebrows, testimonials or arrows in link text; only the opening and closing headlines are uppercase.

## Navigation & touch

Every page visit is a history entry (`rememberPage` in game.js); Back first closes an open recipe, dialog or timer, then returns to the previous page and scroll position. On touch screens controls are at least 44px; small remove marks keep their size and get a larger hit area. Barım shows the inventory first and the setup guide after it, except while the bar is empty.

## Header & empty states

The header shares the 1320px content column. Timer, wake lock, theme and support live behind one tools button (sliders icon) on every width; on desktop it opens a popover that closes on Escape or an outside click. On phones ≤374px the coaster mark carries the brand alone. The brand reads "Bar Cepte" without a trailing period everywhere, and every surface uses the same filled citrus coaster mark. The status line counts recipes ("441 tarif"), never "ready".

On desktop (≥1024px) the home hero puts the headline across, copy and actions on the left, and `#home-bar` on the right.

Recipe lists only say "no match / clear filters" when a search or filter is active. Otherwise an empty list explains that the bar is too small and offers "Malzeme ekle" (`data-action="go-ingredients"`) or the starter bar.

## Mix mode

Steps come from each recipe's own instructions (`mixPlan` / `buildMixSteps` in game.js): Prep (glass and the barware the method needs) → measured ingredients → up to three instruction steps titled by what they ask for (Ez, Çalkala, Karıştır, Blender'da çek, Katmanla, Üzerini tamamla, Süz, Süsle ve servis et). The method is read from the English instructions because Turkish "karıştırın" means both stir and combine; only the step that performs the method gets a timer, and built drinks get none.
