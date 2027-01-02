# ArAmir OS — agent context

Real, in-production ERP for an actual bakery-network business ("Ar-Amir",
shown in-app as "ArAmir OS"; demo/seed org name is "Пекарня «Колосок»").
This file is what a fresh session needs to work on this repo effectively
without prior conversation history — the "why" behind decisions that isn't
obvious from the code alone. For setup/run instructions see `README.md`. For the current state of work and open decisions see `docs/HANDOFF.md`.

## Production deployment (current, as of the GitHub account migration)

The user moved development from an old GitHub account (`keremetAI`, repo
`keremetAI/repo`) to this one (`Odysseusex/New-OS`). Render/Vercel/Neon were
originally connected to the old account. Current state:

- **Frontend — Vercel project `repo-web-jzvl`**, domain
  `https://repo-web-jzvl-virid.vercel.app` — connected to `Odysseusex/New-OS`,
  auto-deploys on push to `main`. **This is the one to use/tell the user
  about.**
- **Old Vercel project `repo-web`**, domain `https://repo-web-kohl.vercel.app`
  — still connected to the old `keremetAI/repo`, does NOT receive this
  session's pushes. Stale/deprecated; don't debug "why isn't my change
  showing up" against this domain — check which domain the user is actually
  looking at first (this exact confusion cost a full debugging round once).
- **Backend — Render service `bakery-os-api`**, `https://bakery-os-api.onrender.com`
  (routes prefixed `/api`) — connected to `Odysseusex/New-OS`, tracks `main`
  directly (unlike an earlier setup, there is no second branch to
  fast-forward here — see Verification workflow below).
- **Database — Neon**, unchanged through the migration; both the old and new
  frontend point at the same `DATABASE_URL`, so user accounts/data are
  identical regardless of which frontend domain is used.
  **Moved 20.11.2026 from AWS US East (N. Virginia) to Frankfurt** (Neon project `BakeryOS-Frankfurt`,
  `eu-central-1`), next to the API (Render `frankfurt`): cashiers complained of slow sales, and a sale is ~60
  database round trips, each of which crossed the Atlantic. Copied with `scripts/move-database.sh` (pg_dump /
  pg_restore into an EMPTY target in one transaction, row counts compared; it was run by a one-off GitHub
  workflow with two repository secrets, since removed — see commit d392910). The old Neon project `BakeryOS`
  was DELETED by the owner on 13.12.2026. Neon is on the paid «Launch» plan since 13.12.2026 (bought by the owner;
  the 100 compute-hour stop no longer applies; advised to cap autoscaling at 1 CU). Render is still FREE (512 MB, 0.1 CPU): it sleeps
  after 15 idle minutes (~1 min to wake; advised: the $7 plan, no sleep) and dies when a report needs more memory (see «Known bug classes»).
- Two env vars are the most common source of "it's live but doesn't work":
  - Render's `WEB_ORIGIN` must exactly equal the frontend's production
    domain (CORS) — a mismatch surfaces as a generic "Не удалось войти"
    with no other clue.
  - Vercel's `NEXT_PUBLIC_API_URL` must include the `/api` suffix
    (`https://bakery-os-api.onrender.com/api`) — omitting it surfaces as
    `Cannot POST /auth/login` (request hits the backend without its global
    prefix).
- Render's GitHub deployment credential could not be re-pointed from the old
  `keremetAI` account to `Odysseusex` — disconnecting it and reconnecting
  under the new account's active browser session still resolved back to the
  old account every time (root cause not found; likely a stale GitHub App
  installation on Render's side). Workaround in place: the repo is public,
  so Render clones it unauthenticated ("we don't have access... but we'll
  try anyway" in build logs is expected, not an error). Don't spend time
  re-litigating this unless the user asks to revisit it — they explicitly
  decided to leave it as-is.
- **Because of that link, Render's auto-deploy never fires** (every deploy in its
  Events was «Manually triggered»). Fix in place: `.github/workflows/render-deploy.yml`
  calls Render's Deploy Hook on every push to `main` that touches the API/shared
  code (or by hand: Actions → «Deploy API to Render» → Run workflow). It needs the
  repository secret `RENDER_DEPLOY_HOOK_URL` (Render → Settings → Deploy Hook) —
  the owner adds it; never ask for the URL in chat, it is a deploy credential.

## Non-negotiable conventions

- **UI is 100% Russian.** Every label, button, error message, placeholder —
  Russian. Code (variables, types, comments, commit messages) is English.
- **Communication with the user is simple and non-technical.** They are the
  business owner, not a developer — no *engineering* jargon, explain
  trade-offs in plain terms. They write informally in Russian and may
  address you as "бро"/"родной" — that's just their tone, not a cue to
  change how you work. This is about *software* vocabulary only — it does
  NOT extend to domain terminology, see next point.
- **Never simplify professional financial/management-accounting terms in
  the UI.** The owner uses ArAmir OS to learn финансовый и управленческий
  учёт, so the real term is the feature. Use "Точка безубыточности", not
  "Нужно выручки в месяц"; "Маржинальная прибыль", "Маржинальность",
  "Постоянные затраты", "Переменные затраты", "Выручка", "Себестоимость",
  "Дебиторская/Кредиторская задолженность", "P&L / Прибыли и убытки",
  "ДДС / Денежный поток", "ФЗП", "План/Факт". Don't simplify terminology
  without a fresh, explicit request; this was corrected once already.
- **…but don't explain the terms in the UI either.** This is a working ERP
  panel, not a textbook. A stat card is exactly *term + value + unit*
  ("Плановый ФЗП" / "1 150 000 ₸/мес.") — no descriptive subtitle under it,
  no intro paragraph above a section, no "что это значит" helper prose.
  Both halves of this rule were learned the hard way in one session: first
  terms got paraphrased into conversational Russian, then the correction
  overshot into per-card glossary lines that had to be stripped out again.
  What legitimately stays is a *data* message, not a *teaching* one: a
  warning that the figures are incomplete ("Не учтено в плановом ФЗП" plus
  the affected employees), an unclassified-costs alert, a status line
  explaining why a number is withheld, or a one-line consequence warning at
  the point of action inside a modal. If a term genuinely needs teaching,
  that belongs in documentation, not on the panel.
- **Don't add scope beyond what's asked.** AI-центр and Интеграции modules
  are explicitly deferred (AI: cost concerns; Integrations: no real
  connector credentials) — do not start either without a fresh, explicit
  request. When a placeholder module's description promises something that
  isn't realistically buildable here (e.g. scheduled email dispatch with no
  SMTP provider, a full drag-and-drop report builder), say so and scope
  down rather than building a fake version of it.
- When an architectural call is ambiguous, explain the trade-off and either
  ask (`AskUserQuestion`) or state your reasoning and proceed — the user
  consistently prefers a reasoned recommendation over being asked to choose
  between options they don't have context for.

## Кайдзен — a daily improvement round (owner, 22.12.2026)

STOPPED by the owner on 23.12.2026 («я сам буду тебя просить, если надо»): the scheduled task is paused, a round runs only when he asks; rules, zones, the waiting proposals, his answers and the log are in `docs/KAIZEN.md` (read it at the start of a
round, write to it at the end). In such a round «don't add scope beyond what's asked» gives way to its «may do without
asking» list; its «must ask first» list and the shipping rule below stand. `tools/kaizen/sweep.js` opens every screen at
three widths and reports what sticks out, overlaps, is cut or shows garbage.

## Monorepo layout

```
apps/web/      Next.js 14 App Router — UI (Russian)
apps/api/      NestJS — backend API
packages/shared/  Types, DTOs, Role constants shared by both
```

`packages/shared` compiles to CommonJS (`dist/`) and is consumed via
`main`/`types` in its `package.json` (Node 22 otherwise tries to run the
package's `.ts` as native ESM and fails on extensionless relative imports).
**Any edit under `packages/shared/src` requires `pnpm --filter @bakery-os/shared build`**
before the change is visible to either app — this is the single most common
"why isn't my change showing up" cause.

Local Postgres cluster stops between sessions/turns — always
`sudo pg_ctlcluster 16 main start` first. DB is `bakery_os` on
`localhost:5432`, credentials in `apps/api/.env`. Demo users/passwords are
in `README.md`.

## Architecture principles already established

**Single ledger.** `StockMovement` is the one append-only table every
stock-affecting flow writes to, linked via nullable FKs (`saleId`,
`batchId`, `purchaseOrderId`, `routeStopId`, `invoiceId`) plus a
`writeOffReason` enum for categorizing write-off-type rows. Never build a
parallel table to track stock-affecting events — extend this one.

**Reference entities vs. transactional documents.** Reference entities
(Product, Category, Location, Customer, Supplier, Vehicle, Recipe, User)
get full CRUD + archive/restore + a guarded hard-delete. Transactional
documents (Sale, PurchaseOrder, Invoice, ProductionBatch) are immutable
once confirmed/received — only cancellable while still in an early state
(DRAFT/PLACED/PLANNED). Don't add edit/delete to a confirmed document;
add a new movement/adjustment instead.

**Two-tier RBAC.** Broad `*_MANAGE_ROLES` arrays (create/edit/archive) vs.
narrow `HARD_DELETE_ROLES = [OWNER, ADMIN]` (permanent delete only). All in
`packages/shared/src/roles.ts`. Every entity's `@Roles(...)` on its DELETE
route should be `HARD_DELETE_ROLES`, not the broader manage-roles array.

**`Product.type` (RAW_MATERIAL vs FINISHED_GOOD) changes what `price` means.**
For FINISHED_GOOD it's the client sale price. For RAW_MATERIAL it's the
cost input consumed by recipe cost calculations — it is NOT a sale price,
even though it's the same DB column. The product form's price label/hint
is already conditional on type (`new-product-modal.tsx`) — follow that
pattern rather than assuming one universal meaning for "price".

**Recipe cost calculation is already live**, not a future feature — do not
re-propose building it. `RecipesService.toDto()` computes `unitCost` from
`Σ(ingredient.quantity × ingredient cost) / yield`, where a raw material's cost is its moving
weighted average (`rawMaterialUnitCost`, see «Raw materials at a moving weighted average» below).
`FinanceService.getProfitAndLoss()` uses the same recipe-based cost as the
primary source, falling back to weighted-average actual purchase price
(from `PurchaseOrderItem`) for products with no active recipe, and reports
`hasCostData: false` when neither is available.

**Notifications are computed live, never stored as static rows.**
`NotificationsService` derives alerts on every request from canonical
data (low stock, customers over credit limit, stale purchase
orders/invoices, overdue production batches). `NotificationDismissal`
tracks only per-user dismissal, keyed by `{type}:{entityId}:{YYYY-MM-DD}` —
the date bucket means "dismiss" only silences today; a persisting problem
resurfaces the next day instead of being hidden forever.

**Reports reuse each module's own endpoint** (Finance P&L, Quality
summary, HR KPI, Inventory stock levels, plus one added Sales aggregation)
rather than duplicating access control or aggregation logic in a separate
reporting service. Tabs on `/reports` are filtered by the same role
constants each source module already uses.

**P&L product drill-down.** A row of Финансы → «Финансовый результат по товарам» opens `ProductPnlModal`
(`GET /finance/pnl/product`, `FinanceService.getProductPnlDetail`): the same totals computed line for line like
`getProfitAndLoss` (a spec asserts they match), plus cost source (stamped basis / today's cost / none), unit cost
over time, prices sold at, per location, and the active техкарта priced per ingredient. Always live, even for a
frozen month (sale lines carry their own cost stamp).

**Stock history is its own tab** (Склад → «Движения», `StockMovementsTab`): period / type / location / product
filters on `GET /inventory/movements` (no filter = the latest 50 as before, e.g. the Telegram bot; with a period or a
product up to `STOCK_MOVEMENTS_MAX` rows). Clicking a balance row on «Остатки» opens that product's history. Each row
shows the cost stamped on the movement (`unitCost`, `costAmount`) and, for sales/returns, the buyer's average price per
unit on that document (`salePrice`).

**Stocktake (Склад → «Инвентаризация») for a store of raw materials:** created per location and optionally per
`productType` (and category); while COUNTING it is **blind** for anyone outside `STOCKTAKE_APPROVE_ROLES` — the server
withholds `systemQuantity`/differences/values (`StocktakeDto.blind`), so a counter cannot fit the count to the books;
approvers always see everything. Lines come raw materials first, then semi-finished, packaging, finished goods LAST (owner, 22.11.2026; `STOCKTAKE_TYPE_ORDER` in `stocktake.service.ts`), inside a type by category then name — screen, printed sheets and Excel alike. Counts are typed as expressions read by shared `parseCountInput` («3*25+12» sacks,
«350г» for a kg product, never eval'd, null = not understood); Enter moves to the next field. The field is a small calculator (owner, 22.11.2026): a «+» button appends «+» to what is already entered (shelf, then the back room; `flushSync` so the caret is at the end before the next key) and a sum being typed shows «= result» under the field («не понял» when it cannot be read). «Печать бланка» prints the
same two-column blind sheet as «Сверка дня» (`apps/web/src/lib/count-sheet.ts`, shared by both). A receipt-tape version of the sheet (on «Сверка дня», the stocktake and a till button «Бланк пересчёта» with a demo test print) was built 21–23.11.2026 and REMOVED on 23.11.2026 — the cashiers did not like it; the owner prints the A4 sheet instead. Don't bring it back without a fresh request. A user tied to one
location can only pick that location.

**One period control for reports** (`components/period-picker.tsx` + `lib/period.ts`): Отчёты, Финансы (Сводка, P&L,
Точка безубыточности), Качество, Сеть точек (Сравнение), Персонал (KPI) share presets (Сегодня … Прошлый месяц … Год) and
«Период» с … по … . The value is a plain string (`PeriodValue`: a preset or `custom_YYYY-MM-DD_YYYY-MM-DD`) so it drops into
effect deps and CSV names; `periodRange()` gives Almaty days — a range including today ends now, a closed one at the end
of its last day, so «Прошлый месяц» matches `matchWholeMonth` and a closed month is served from its snapshot.
Отчёты → «Динамика по клиенту» and Склад → «Движения» keep their own controls.

**Screen scale per device** (`lib/ui-scale.ts`, `components/ui-scale-control.tsx`, «− 100% +» on the till): a monoblock
whose Windows cannot go below 100 % showed the till too large. It sets the root font size (the app is in rem, so text,
spacing and buttons scale together; viewport heights stay whole), kept in that browser's localStorage and applied before
first paint by an inline script in the root layout (`<html suppressHydrationWarning>`; the public `/ar-amir` site is never
scaled). The till's width cap is in px (`max-w-[1280px]`) so a smaller scale does not make the till narrower.

**A till redesign was tried and rolled back (07.11.2026).** After a Dribbble-style rebuild of /pos (coral accent,
photo cards, own rail, commit 8936c4b) the owner asked for the previous till back the same day; it was reverted whole.
Brought back on 25.11.2026 (no emoji, icons instead) and rolled back AGAIN the same day — owner: «под моноблок вообще не ложится». The work is commit 312d327 if it is ever wanted again, but only for a layout made for the 1366×768 monoblock first. Don't redo a till restyle without a fresh request. Learned on the way: Tailwind opacity modifiers on the theme colours
(`bg-accent/10`, `border-accent/40`, `text-muted/70`) generate NOTHING here — the colours are plain `var()` without
`<alpha-value>` — so such classes in existing screens are silent no-ops.

**The till's check never goes below the screen** (owner, 03.12.2026, some monoblocks pushed the pay buttons off it):
from `lg` up the check's height is MEASURED (`checkMaxHeight` = window bottom − where the sticky panel stands, on
resize and on every scroll), lines + coupon + orders + discount + bonus card scroll together inside it, and «Итого» with
the pay buttons is pinned at its bottom. Below `lg` (phone) nothing changed.

**«Чеки с бонусной картой» on the till** (owner, 08.12.2026: 75 % of checks went without a card, goal 65 %):
`components/pos-card-share.tsx` under the check's «Чек» heading — today's retail checks of the point (no wholesale
customer) with a member attached, a bar with the goal tick, «N из M · цель 65%», «до цели: ещё K с картой» / «Цель дня
выполнена!», colour rose → amber (within 20 points) → green. `GET /sales/till-card-share?locationId` (SALE_CREATE_ROLES,
a user tied to a point sees that point; counts only, no money), goal = shared `TILL_CARD_SHARE_GOAL_PERCENT` (a
constant, not a setting yet). Re-read after every sale and every 2 min while the screen is visible.

**«Unauthorized» on the till — fixed 10.12.2026.** A login lives 8 hours and the monoblocks stay open all day, so
after 8 hours every press answered «Unauthorized» and cashiers reloaded and lost the check. Now: `POST /auth/refresh`
(TILL_ROLES only; an expired login is never renewed) + `lib/till-session.ts` `keepTillSessionAlive` on /pos (every
15 min while visible, a login older than 30 min is swapped, the shared till login kept aside too); the check is kept in
localStorage `pos_cart` (product, quantity, markdown; prices re-read from the point's list; 12 h) and put back after a
reload; a bare 401 reads «Время входа истекло…» in Russian. The check column is 400 px (was 340; cashiers' wish).
**«Отложить» on the till** (owner, 21.12.2026: a buyer steps away for one more thing, the next one is served): the check's
header has «Отложить»; up to `PARKED_MAX` (5) parked checks per monoblock and point, shown as amber chips «сумма · N поз. ·
время · клиент» under the header (`pos/page.tsx`, localStorage `pos_parked`, kept 12 h like `pos_cart`). A tap on a chip
brings it back; a check being rung up meanwhile is parked in its place (swap). Kept: lines (prices re-read from the point's
list) + the bonus card (its balance read again); a coupon, points, a check discount, a CRM order go and are applied again at
payment; a «Заказ торта» check cannot be parked. Nothing reaches the server — no stock is reserved. Deleting a parked check
(«×») asks, and needs the senior cashier's PIN when «удаление позиции с подтверждением» is on (`LINE_REMOVAL`).
**«Чек на весь экран» — a second look of the till** (owner, 29.12.2026: cashiers never use the product grid, they press the search and
type; «корзину на весь экран, чтобы не прокручивали»): `lib/pos-layout.ts` `useWideCheck` (localStorage `pos_wide_check`, per
monoblock, ≥ 1024 px only, OFF by default — two till restyles were rolled back, so the usual look stays one press away): the
«На весь экран» button beside «Чек» switches it on, «Ещё» → «Обычный вид кассы» switches it back. In `pos/page.tsx` the pieces
(`checkHeader`, `checkLines`, `checkExtras`, `loyaltyBlock`, `payBlock`, `catalogue`…) are ONE set of consts laid out two ways — change a
piece once, look at both. Wide: the lines are cards across, then down (3 columns on 1366×768; more lines than fit →
`denseLines`, «Уценка» folds behind «%»), the line just added is outlined and scrolled to; on the right the bonus card, coupon, orders, discount
and the pay buttons, always whole. The goods come up in place of the lines on «Все товары» or a name typed / left by the
search's «Готово» (never for a scanner's code); quick items (Пакет) are chips in the header; rare buttons live under «Ещё».
**The till on a phone is a screen of its own** (owner, 31.12.2026: with all three tills busy the administrator rings up on her phone; «именно для телефона… чисто
через поиск, а не через категории»): `components/pos-phone.tsx` (`PhoneTill`, drawing only) + `usePhoneTill` / `useVisibleArea` in `lib/pos-layout.ts`; every rule stays in
`pos/page.tsx`, shared with both monoblock looks — a new piece of the till must be given to the phone too. One screen, only the check scrolls: search (the phone's OWN
keyboard, not our pad; matches replace the check, a pick keeps the keyboard up; `rankedMatches`), check, customer, total + «Наличные / Карта / Частями» under the thumb. No product grid,
no categories. Rare things in «Ещё». Phone = narrower than 768 px, or a touch screen whose short side < 600 px whatever the browser says: under «Версия для ПК» the
root font is enlarged back and a line asks to switch it off. It is a portal in <body>, so the `main …` phone rules of globals.css do not reach it. `focusScan` does nothing there (no
scan box: focusing would pop the keyboard up).
**Camera instead of the scanner** (`components/camera-scan.tsx`, `zxing-wasm`, loaded on first use, the .wasm is served by us; iPhones have no reader of their own): the customer's QR,
barcodes, our labels, certificates → the same `handleScanSubmit`. The same code counts again only after 1.3 s out of sight. Tested with a fake camera only (Chromium
`--use-file-for-fake-video-capture`), not in Safari: the first real iPhone is still to be seen. Kaspi terminal: not paired on a phone, so a card is confirmed by hand.
**Colour palettes per device** (owner, 10.12.2026, «попробовать»): `lib/ui-palette.ts` + `components/ui-palette-control.tsx`
(a palette button beside «− 100% +» on the till) — Терракота (default) / Графит / Тёмно-синий / Зелёный, set as
`data-palette` on <html> before first paint (localStorage `ui-palette`); globals.css redefines only the colour tokens.

**«Обновить»** (`lib/refresh.ts` `reloadPage`): an icon in the topbar on every screen plus a labelled button on the till;
a full page reload (fresh data and, after a deploy, the new app version). The till registers `setReloadGuard` while the
check has lines, so it asks «В чеке есть товары. Обновить экран и очистить чек?» first.

**Product search on the till**: a tap on the scan/search field opens `TextKeypadModal` («Поиск товара», `lowercase`,
`live` = up to 40 matching tiles above the keys; a tap adds the product and closes; «Готово» leaves the words as the grid
filter). The matches are rows with the WHOLE name (no clamp — most share their first words, «Десерт в форме (…)») and
the price beside it, three in a row; with `live` the keys are `h-12` so the list gets the height (owner's photo, 12.12.2026).
Matching (`matchesSearch` in the POS page, also used by the grid): every typed word must occur in name / SKU /
barcode, any order, «ё» = «е» («сло» → every «…слойка»). A scanner / physical keyboard still types straight in.

**Buyer's screen (`/customer`, the till's «Экран покупателя») restyled 11.11.2026** on the owner's request («слишком
дешёвый»): own layout + `app/customer/customer.css` scoped under `.cd` (the site's bakery palette, Cormorant + Manrope),
ALL sizes in vh/vw (read from a metre away on any monitor; the till's «− 100% +» scale must not shrink it). One
composition: the site's photos fill the screen while idle (logo + «Добро пожаловать» + point) and fold into a side panel
when an order starts; lines with product photos, «К оплате» bar, «Ваша скидка», the bonus member (name + points, never
the phone; `CustomerState.member`), «Спасибо за покупку» with change / «Начислено баллов» / fiscal QR. Still passive
(BroadcastChannel only, no API call). The till itself was not touched.
**«Экран покупателя» on the till always asks «Экран 1 / Экран 2»** (owner, 30.12.2026) and opens the window there. It used to
remember the monitor and open silently — with a wrong one remembered the button looked dead — and a separate round-arrow icon was
the only way to choose. The icon and the memory are gone; don't bring the remembering back.

**The film on the buyer's screen** (13.11.2026): while idle `/customer` plays `public/site/bonus-card.mp4` (60 s, silent,
looping; `.cd-video`, shown only once it really PLAYS — a monitor that cannot decode it keeps the photographs; restarts
after each customer, pauses and hides during an order). Its source is `marketing/app-video/` (HTML + GSAP, one paused
timeline rendered frame by frame: `node tools/render.js`; figures in `src/config.js` mirror `/api/club/info`; see its
`BRIEF.md`, `STORYBOARD.md`, `MOCKS.md`). A change of percents / welcome bonus / sign-in channel = edit config, render,
copy the MP4 over. Owner's rules for it: the poster's look, the QR permanently on screen, no slogans, no photos.
**For now the film plays ALL the time, over the order too** (owner, 14.11.2026, «пока так, потом изменю»): `FILM_ALWAYS`
in `app/customer/page.tsx`; set it to false to bring back the order / «Спасибо» panels (the code is all there).

**Idea film «Своя пекарня»** (28.11.2026, same pipeline, `src/game.html` + `src/game/`; `node tools/render.js --html game.html
--out out/svoya-pekarnya.mp4`, `tools/still.js --html game.html`): a 99 s explanation for the owner's father and staff of a
game for schoolchildren in the customer app (collection, weekly streak, baker levels, mini-game, friends, school battle).
NOTHING of it is built — every screen is a drawn mock-up, names and numbers are examples. Building it waits for the
owner's answers (monthly prize budget, first stage).
The owner found the film's quiet poster look too dull for a game (28.11.2026: «скучно… огоньков как в Duolingo не чувствую»).
The look he is judging now is the tappable demo `ar-amir.com/app/igra` (`apps/web/src/app/app/igra/`, styles scoped under
`.gd`, Nunito): bright colours, 3D buttons, a bun mascot, a living flame, and a chain of full-screen rewards after
«Покупка в магазине» (streak → new card → set gift → points / new level) with confetti, WebAudio sounds and vibration
(Android `navigator.vibrate`; iPhone = one light tap through a hidden `<input type="checkbox" switch>`, to be checked on
a real phone). State lives in the component only: no login, no API, nothing saved. A game, if built, takes this look,
not the poster's. The demo also holds the mini-game «Башня торта» (tab «Игра», `tower.tsx`: one canvas, a
time-based loop, layers speed up and from the 12th change pace; sounds in `fx.ts`; attempts shown as hearts, +2 per demo
purchase; best score in localStorage `gd.tower.best`; the week's rating is invented names). A second game «Три в ряд» (REPLACED on 26.12.2026, see «The general clean-up of the demo»; the first version was: owner's pick, 19.12.2026; `match3.tsx`, styles `.m3-`, the default of the «Игра» tab with a switch to «Башня торта»): 8×8 DOM tiles of our pastry pictures (фрамбини, банан, багет, самса, ватрушка, плюшка), 4 in a line = striped, L/T = wrapped, 5 = a rainbow «торт-бомба», cream («крем») cells as goals, 12 levels on a map, stars in localStorage `gd.m3.stars`; tied to the app: a booster per OPENED collection card (Самса / Багет / Наполеон, once a level), a burning flame (2+ weeks) = +2 moves, a lost level costs a heart (the shared attempts). No points or prizes for a score. Its sheets / end screens are portalled into `.gd-app` (`OnTop`): on an iPhone `.gd-scroll` is its own layer, so a sheet inside it lay UNDER the bottom tabs and «Играть» could not be seen (22.12.2026; Chromium does not show this — test with `.gd-scroll{isolation:isolate}`). Owner's wish (28.11.2026):
skilled players must not win big — the agreed principle is prizes for the week's top places (a fixed number, so the cost
is known), never per score. He leans to a SEPARATE app for the game; my advice given was a tab inside the bonus app (one
install, the card is needed anyway) — his decision is still open. A score counted on the phone can be faked: real prizes
need the server to check it, which is not built.
Card pictures (29.11.2026): the owner chose style «А» — kawaii food with a small face, thick brown outline, glossy —
out of three Higgsfield samples (model `gpt_image_2_6`, transparent background, the croissant job
`52731b3d-7cf3-4194-af32-7bd51ef16bac` as the style reference for every further card; ~1 credit each, he allowed the
spend). Twelve cards built on what really sells (bread, пирожки, самса, булочки, cakes — croissants hardly sell) are in
`apps/web/public/site/app/igra/*.webp` (320 px); `Art` in the demo shows a picture when its name is in `PICTURES`, else
the old drawn shape. The owner now wants the game for ADULTS too, not only schoolchildren (a «шарики» / match-3 kind
of game was his example). Advice given and waiting for his word: one app (a bright «Игра» section inside the bonus
app, the bonus programme itself unchanged), and no second level ladder — the bonus levels Бронза…Платина stay the only
levels. Live figures read as «Помощник» on 29.11.2026 (one week after the clean start): the game's gifts are cheap
(a bun costs 60–150 ₸, the week's prizes ~3 150 ₸), 75 % of retail checks go without a card, discounts already 7.4 % of
sales; expenses were barely entered and «Фрамбини» had no cost, so overall profit could not be judged.
DECIDED by the owner (29.11.2026): ONE app — a bright «Игра» section inside the bonus app, the bonus programme
unchanged; NO separate game levels (Бронза…Платина stay the only ones — the demo's Ученик/Пекарь/Шеф go when the real
thing is built); the next step is the REAL foundation (streak and collection from real checks, a gift coupon at the
till), a match-3 for adults after it. He also wants the bun mascot replaced by a cute girl baker: three samples were
drawn (kawaii like the cards / anime / 3D toy; jobs `f9e67936-…`, `b0906a6f-…`, `648b4642-…`), his choice is awaited.
Waiting for his word before the build: which products are cards (proposal: a card = a product subcategory, e.g.
«Булочки», «Хлеб», «Торты»), and how a gift is booked at the till (it touches stock and money — needs his yes).
**Real foundation, step 1 — the server side is BUILT (29.11.2026)**: `apps/api/src/game/` (`GameService`), shared
`packages/shared/src/game.ts`, migration `20261218120000_game_cards` (additive: `GameSet` → `GameCard` →
`GameCardProduct`; only `game_sets` carries `organizationId`, KEPT by clean start), spec `game/game.spec.ts`.
- Only the CONFIGURATION is stored. A card = one or several concrete products the owner picks from the best sellers
  (his choice over «card = subcategory»; a cake's whole / half / slice sit on ONE card; a product is in at most one
  card; only own finished goods). `GET /game/config` (LOYALTY_MANAGE_ROLES), `PUT /game/config` (OWNER/ADMIN,
  replaces everything, audited `game.config`) — no screen for it yet.
- What a customer has is COMPUTED from their real checks on every `GET /club/game` (club token): the weekly «огонёк»
  (`gameStreak`: Monday–Sunday Almaty weeks with a check holding our own goods; the run stands while the current week is
  open and is lost after a whole empty week) and the opened cards (any product of the card ever bought, merged records
  counted). The sale's transaction is not touched. Known limits: returns are not taken off; a clean start wipes the
  checks, so everyone's streak and collection start again.
- Decided by the owner the same day: a gift is handed over as an ordinary check with a 100 % discount by a one-time
  coupon scanned at the till (NOT built yet); the mascot is a kawaii pastry, not a girl (three samples drawn — cupcake
  with a cherry / strawberry cake piece / cream puff in a chef's hat; his pick is awaited).
- Next: the «Игра» tab in the real app on this data, a screen to pick the cards, then the coupon at the till.
- Decided by the owner (29.11.2026, later): mascot = sample 2, the strawberry cake piece (job `ce3937a0-…`). Cards =
  17 concrete best sellers in three sets — Хлеб: Патыр «Юбилейный», Деревенский, Керемет, Багет, Бородинский; Выпечка:
  Пирожок (ливер/картошка/капуста one card), Самса (говяжья+куриная), Ватрушка с вишней, Булочка с орехами, Булочка с
  маком, Плюшка; Торты: Фрамбини, Банан в шоколаде, Наполеон, Испанский чизкейк, Норвежский торт, Медовый (no croissant).
  Set gifts: Хлеб → багет, Выпечка → ватрушка с вишней (owner, 30.11.2026, for the first month; was булочка с маком — the gift SAVED in production is changed by him in Клиенты → «Игра»), Торты → порционный кусок. Game attempts (NOT built): issued by the
  server only — +2 per real check with the card (at most 5 held) and 1 free per day; the demo's fake «Покупка» button
  and page reload make it endless there. The streak is one flame + weeks in a row (any check with own goods, amount
  irrelevant); rewards for streaks (proposal 4/8/12 weeks → bun / better / cake slice) await his word.
- **The owner made me the lead of the game project (29.11.2026)**: propose, find weak spots myself, do more than asked —
  but one clear improvement at a time, shown on a screen («не превращай в кашу»); anything touching money, stock, live
  data or the till still needs his yes. He judges by looking, not by description: show a screenshot / the demo.
- Demo after the audit (same day): the mascot is the drawn strawberry cake (`mascot-hi|joy|worry.webp`, jobs `508b2bb4-…`,
  `262925e4-…`, `50d38bef-…`, reference `ce3937a0-…`); NO game levels / XP any more — the top shows flame, attempts
  (hearts) and BONUS points, the reward chain ends with «+N баллов» on the bonus card; a set is ONE block everywhere
  (`SetBlock`: gift as a picture tile, a step per card, silhouettes with a lock); `color-scheme: only light`.
- Theme: ONE light warm theme for everyone (advice given: food looks right on warm light, he sees what every customer
  sees, half the testing) — no dark theme unless he asks.
- Found by the audit, to be built WITH the next steps (not yet): (1) cards must count from a SEASON start, not «ever
  bought» — otherwise on launch day every regular customer opens most cards at once and the gifts fall due together,
  and a finished collection ends the game (proposal: seasons of ~3 months, some cards change); (2) returns must take the
  card / the week back before gift coupons exist (buy, open, return = a free gift); (3) the reward screens only when
  something NEW happened (first check of the week, a new card) — an ordinary check is one small line, not four screens;
  (4) the rating shows a first name + initial only, and only customers with a check that week can take a prize place
  (fake accounts win nothing); (5) a push on Saturday «огонёк погаснет через 2 дня»; (6) one «заморозка» (a missed week
  forgiven) earned by a 4-week run — school holidays; (7) the paid Render/Neon plans before launch (a sleeping server =
  a 30–50 s first open). Enough features for a launch: flame + collection + gift coupon + «Башня торта» with the weekly
  rating; match-3, friends and the school battle wait until the pilot shows people play.
- **Rules decided by the owner (29.11.2026, evening) and BUILT on the server** (`GameService.state`, shared `game.ts`
  `gameSeason` / `openGameCards` / `nextStreakGift`, migration `20261219120000_game_start` = `Organization.gameStartsAt`):
  the collection is a SEASON = one Almaty calendar month (on the 1st everyone's cards start again); ONE new card a day
  at most, however many products are in the checks (the card whose set is closest to its gift opens, then card order;
  `heldBackToday` = the others, which need a purchase on another day) — so 17 cards need 17 days with a purchase;
  everyone starts from ZERO on the launch day (`gameStartsAt`: the streak counts checks from it, the cards from the later
  of it and the month start; null = not launched, the preview then reads all checks); a product returned in full opens
  no card and a check returned in full keeps no week; streak gifts at 4 / 8 / 12 weeks (`GAME_STREAK_GIFT_WEEKS`, shown
  as the next goal — which product each one is has NOT been chosen). Nothing sets `gameStartsAt` yet.
- **Preview for the owner, on live data** (he asked to SEE the real thing before customers do): `/game-preview` on the
  ERP's address (outside `(app)`, staff login, LOYALTY_MANAGE_ROLES; the bright look, `components/game/parts.tsx` is
  shared with the demo: `Art`, `Flame`, `Mascot`, `SetBlock`, `GAME_PICTURES`) — the game as ANY customer sees it
  (`GET /game/preview/:memberId`; «Чьими глазами смотреть» = the month's most frequent buyers from
  `GET /game/preview/members`, or a search). Tabs Пекарня / Коллекция / Подарки; no «Башня торта» there (attempts are
  not on the server yet). Customers have no such section: the app was not touched.
- **Клиенты → «Игра»** (`components/game-config-tab.tsx`, view LOYALTY_MANAGE_ROLES, save OWNER/ADMIN): sets, a gift per
  set, cards (name, picture, products). «Заполнить по списку» fills the 17 agreed cards by product NAME (checked against
  the live product names read as «Помощник»; the cakes' gift defaults to «Фрамбини порционный») — the owner presses
  «Сохранить» himself. 17 pictures exist (`keremet`, `nut-bun`, `plushka`, `frambini`, `banana`, `norwegian` drawn
  29.11.2026, jobs `0a1fac75-…` … `32719b2a-…`).
  The same list is one press on the preview's empty screen: «Поставить 17 карточек» (OWNER/ADMIN; `lib/game-agreed.ts`
  `agreedGameSets`) — added after the owner picked a customer and saw nothing because no cards were saved.
- Owner's remarks on the preview (30.11.2026), all applied: nothing stays fixed at the top while scrolling (the chips
  are inside the scroll — a fixed strip cutting the content looked «непрофессионально»); the customer is NOT told about
  gifts for 4 / 8 / 12 weeks (the gifts are small, a promise would disappoint — the streak card names no gift;
  `streakGift` stays in the DTO unused); no «Эта неделя засчитана» / «в безопасности» wording — now «Огонёк горит!
  Загляни на следующей неделе…» and «Купишь на следующей неделе — будет N»; the preview has the «Игра» tab («Башня
  торта», nothing recorded for the customer, 3 attempts that are not spent, the rating is an example). The cake cards
  drawn from names may not look like his cakes («Фрамбини» is wrong): he sends photos, redraw from them.
  Second round the same day: he found my explanatory sentences «странные / кринж» twice — so the streak card now
  carries NO sentence when the week is done (a row of week tiles: lit flames, the next week dashed), and the mascot
  says ONE short line picked by the day from `PHRASES` (done / waiting / start) in `game-preview/page.tsx`. Keep game
  copy short and in the mascot's voice; don't explain the rules in a sentence under a number.
- **What the flame is FOR — extra bonus points (owner's yes, 30.11.2026; it replaced the 4 / 8 / 12-week gifts, which are
  gone).** He saw that a streak with no stated reward gives nobody a reason to keep it. `GAME_STREAK_BONUS` (shared):
  2 weeks in a row +1 %, 4 weeks +2 %, 8 weeks and more +3 %, ADDED to the member's own percent (the level's, or
  `earnPercent`); a lost streak loses it. `game/streak-bonus.ts` `memberStreakBonus(tx, org, member, soldAt, saleId)` —
  the streak the customer CAME with (this purchase left out, merged records counted) — is called in
  `LoyaltyPointsService.recordSale`; never on a first purchase (welcome bonus / first-purchase percent keep their rule);
  the EARN row stores the total in `ratePercent` and the reason «В том числе за огонёк: +N %». **It pays NOTHING until
  the game is launched** (`gameStartsAt` null → 0), so production earns exactly as before today. `ClubGameDto.streakBonus
  {percent, next}`; the streak card shows «+N % баллов к каждой покупке, пока горит огонёк» and the next step. The
  warning «До воскресенья N дня» and the worried mascot appear only in the last 3 days of the week. Estimate told to
  him: card checks ≈ 1.4 M ₸ a week, so the ceiling is ≈ 40 k ₸ of points a week, expected 10–15 k. Spec in
  `game.spec.ts`. Offered and not built: a second free game attempt a day from a 4-week flame.
- **No explaining text on the game's cards** (owner, 30.11.2026, third time: «как к ребёнку объясняешь»). The rules are
  told ONCE — a sheet «Как это работает» on the first visit (localStorage `gd.intro.seen`) — and stay behind the «?» on
  the streak card (`Help` in `game-preview/page.tsx`: Огонёк with the three steps, Коллекция, Игра). On the cards only
  facts: a pill «+N % баллов» in the streak card's head, the next bonus step written on its week tile («+2%»), «Новая
  карточка: …», «Открыто 6 из 17 · до 30 ноября». Same rule as the ERP's «no glossary lines under a number».

**Film «Игра» for the buyer's screen** (30.11.2026, owner: «офигенное видео», 16:9): `marketing/app-video/src/igra.html` +
`src/igra/` → `out/igra.mp4` (52 s, silent, loops; `node tools/clips.js` then `node tools/render.js --html igra.html --out
out/igra.mp4`), a copy at `apps/web/public/site/igra.mp4`. The bright game look (Nunito, 3D pills), NOT the poster's. The
living characters are five Higgsfield clips (`assets/igra/src/k1…k5.mp4`: key art by `gpt_image_2_6` from the mascot
reference, animated by `seedance_2_5` mode `omni_reference`, 1080p, 5 s, start image = end image so each loops; 80
credits a clip) drawn on the flat cream `#fdf3e9`, which is also the frame's ground — so a clip can be scaled and moved
freely; frames are extracted to `assets/igra/clips/` (gitignored) and shown per seek (`__seek` is async there).
Scenes: Игра → Огонёк (+1 / +2 / +3 % at 2 / 4 / 8 weeks, mirrors `GAME_STREAK_BONUS`) → Коллекция (17 cards) → Подарок
→ Башня торта → «Наведите камеру»; the QR to ar-amir.com/app never leaves the screen. It is NOT on `/customer` yet
(the game is not in the customers' app; `bonus-card.mp4` still plays) — switch it when the game launches and he says so.

**Film «Игра: как это устроено»** (30.11.2026, owner asked for an explainer of the INTERFACE, no Higgsfield): `src/igra-ui.html` +
`src/igra/ui.js|ui.css` → `out/igra-ui.mp4` (62 s; copy at `public/site/igra-ui.mp4`). One phone built with the game's REAL
stylesheet (`apps/web/src/app/app/igra/igra.css` loaded straight from the app; its CSS animations are switched off — a frame
must depend on the timeline only) and the preview's markup, an invented customer; a "camera" (`look`) zooms on Огонёк →
new card finishing a set → Коллекция → Подарки (the coupon — shown as designed, the till scan is NOT built) → Башня торта
(a drawn mock, not the canvas) → the «?» sheet. Elements are measured by layout offsets BEFORE the starting state is set.
Both films joined, the interface one first (owner, 30.11.2026): `public/site/igra-full.mp4` (114 s) = `ffmpeg -f concat` with `-c copy`
of `out/igra-ui.mp4` + `out/igra.mp4` — each starts and ends under the same coloured wipe, so the joins and the loop are clean.

**Scrolling the till's grid on the monoblock** (cashier's complaint: scrolling by dragging over tiles added products):
`components/pos-scroll.tsx` — `useTapGuard` on the grid counts a press as a tap only if the finger moved < 12 px and the
page did not scroll (a browser-taken pan = `pointercancel` = no tap); a MOUSE drag over the grid scrolls the page by hand
(cheap touch panels report the finger as a mouse and have no native drag-scroll); `select-none`, images not draggable.
`ScrollButtons` = big sticky «вверх / вниз» under the grid (lg and up).

**Goods sold by weight** (Керемет's sausages, 02.12.2026; shared `weighed.ts`): a product with unit KG is sold by the
piece's weight. On the till a tap opens «Вес — …» (`NumberKeypadModal decimal decimals={3}`; an over-limit weight is
refused, not capped) and a weighed line shows its weight as a button to re-weigh (no ±1 kg). A **weight label** is an
EAN-13 `21 PPPPP WWWWW C` (P = the number at the end of the SKU, W = grams) — the layout label-printing scales use;
the till's scan box reads it first (`parseWeightBarcode`) and adds that product with that weight. Labels: Склад /
till «Этикетки» on a KG product → «+ Кусок (вес, кг)» per piece → one sticker each with weight, price per kg (the
product's `effectivePrice` — print from the till so it is the point's price), the piece's price and the EAN-13.
No schema change: a SKU without a trailing number (≤ 99999) cannot have weight labels, only a typed weight.
A label printed from Склад asks «Цена точки» (the till's own «Этикетки» already has its point's price). A scanner under
the Russian layout types «PRD-000121» as «ЗКВ-000121»: the till's scan box also matches the code read back through
shared `fromRussianLayout` (ЙЦУКЕН → QWERTY keys), so the cakes' SKU labels ring up either way.
A product WITHOUT its own barcode now prints a digits-only EAN-13 `22 PPPPP 00000 C` (P = the SKU's trailing number;
owner, 03.12.2026: «на тортах до сих пор PRD») — shared `buildPieceBarcode`/`parsePieceBarcode`; the till matches it to
the one product without a barcode whose SKU number is P (several → an error naming the clash). Old PRD labels still scan.
A scan that lands in the open «Поиск товара» keypad (the cashier tapped the scan field first — physical keys go to
the pad) is rung up too: its «Готово»/Enter with a code (8+ digits, or «XXX-123») runs `handleScanSubmit(code)` (owner, 03.12.2026).
Some scanners send NO Enter after the code (owner's labels never rang up): a text that is a whole code by itself
(a valid EAN-13, a 21/22 label, exactly a product's barcode, or a full «XXX-000123» SKU — `isCompleteScan` in the POS page)
is rung up 150 ms after typing stops, in the scan box AND in the search keypad (`TextKeypadModal autoDone`); Tab counts as Enter.

**Till digit pad** (`components/numeric-keypad.tsx`): the till's monoblocks will have the system on-screen keyboard
switched off, so every DIGIT entry on the till uses our own pad — no <input> behind it (nothing pops the system keyboard),
a physical keyboard/scanner still types into it. `PhoneKeypadModal` (+7 and ten digits, mask «+7 (7__) ___ __ __», a
leading 8 ignored), `PhoneField` (looks like an input, opens the pad), `NumberKeypadModal` (points to spend). Used by the
till's «Клиент бонусной программы», the top «Клиент» panel (`LoyaltyLookupPanel keypad`) and registration from the till
(`LoyaltyRegisterModal keypad`); Клиенты → Розница keeps plain inputs. A `Modal` opened over another answers Escape alone.
Letters: `components/text-keypad.tsx` (`TextKeypadModal`/`TextField`: the standard Kazakh layout — ӘІҢҒҮҰҚӨҺ on the top row, then ЙЦУКЕН (owner asked for exactly this), a capital at
each word start, ⇧ flips it; a «ENG / РУС» key switches to Latin letters — owner, 06.12.2026, drinks are named in English) for names on the till — registration, the member card and birthdays (`LoyaltyFamilySection
keypad`: quick picks for «Кто это»). Deliberately big: small keys are missed on a touch screen.
Birthdays on the till: `components/birth-date-pad.tsx` — ДД.ММ(.ГГГГ) on the digit pad plus tappable month names
(«07 июл»), always read back in words; also offered right in till registration (saved as a «Сам клиент» row, name
«Клиент» when none). Every other till field is on a pad too: PIN (`PinPad`, dots), check discount, shift amounts
(`AmountField`) and comments (`TextField withDigits`), the till's return (`SaleReturnModal keypad`) and its history
search. The login page has a keyboard icon in the email and password fields (owner, 23.11.2026): `TextKeypadModal latin` (digits, @ . _ - and a few symbols, QWERTY, «@gmail.com», no automatic capitals, taken exactly as typed) and `secret` (dots + «Показать»); the inputs still take a real keyboard. Physical keys go to the TOP window's pad even while the till's scan field keeps focus (`isInTopWindow`); a real
input inside that same window keeps its own typing. Elsewhere month selects read «05 — мая».
CRM → client → «Изменить» (`components/crm/member-edit-dialog.tsx`): name, note, WhatsApp/Telegram consent (a new consent
row each change, source OTHER «Изменено в CRM»), birthdays add / correct (PATCH keeps `dateSetAt` unless the date changes)
/ remove; renaming the member renames its «Сам клиент» birthday named «Клиент». The phone is never edited.

**Product SKU** is optional; if blank, `ProductsService.generateSku()`
atomically increments `Organization.productSkuSequence` (a single
`UPDATE ... increment`, not a retry loop) and formats
`{ING|PRD}-{seq:06d}`. Manual SKUs are still fully supported and preserved.

**`Product.trackInventory`** (default `true`) opts a product out of the
entire stock-level system — for resources with no physical
receiving/counting (tap water, etc.). When `false`: excluded from
`StockLevel` queries and low-stock alerts, receive/write-off/adjust are
blocked (`InventoryService.assertTrackable`), and production-batch
consumption skips it entirely (no stock check, no `StockMovement` row) —
but it's still priced into recipe cost via its `price` column. Don't add
a second flag for "opt out of alerts only"; that's what `minQuantity = 0`
already means (see below).

**Stock corrections are a new ledger entry, never an edit.** `StockMovement`
is append-only (see Single ledger above) — so "I received the wrong
product" or "I made a typo" is fixed via `InventoryService.adjust()`
(type `ADJUSTMENT`), not by editing/deleting the mistaken row. The caller
states the true counted quantity; the service computes and stores the
signed difference. Same principle applies to `ProductionBatch.cancel()`
when aborting an `IN_PROGRESS` batch — it records why (`cancelReason`),
it doesn't rewrite what already happened.

**`Product.minQuantity`** is a real, user-set low-stock threshold, not a
derived value. `0` means "no threshold — never alert", which matters:
`isStockLow()` in `packages/shared/src/inventory.ts` is `minQuantity > 0
&& quantity <= minQuantity`, centralized there specifically because it
used to be duplicated (and briefly inconsistent) across
`InventoryService` and `LocationsService`. Editing a product's
`minQuantity` cascades to every existing `StockLevel` row for that
product (`ProductsService.update`) — it's one number per product even
though the schema still tracks it per-location, and every code path that
creates a new `StockLevel` row (manual receive/adjust, PO receipt,
invoice confirm, production output, route delivery — five call sites)
must seed it from the product, not leave it at the column default.

**Recipe process steps are a universal stage/parameter model, not
hardcoded bread fields.** Org-scoped `RecipeStageType` catalog (like
Category) + ordered `RecipeStage` instances per recipe (free-text `note`)
+ a small fixed `RecipeParameterKind` enum (TEMPERATURE_C,
DURATION_MINUTES, PERCENT, WEIGHT_G, COUNT) attachable to any stage with
an optional disambiguating `label`. Deliberately flat — no ingredient
grouping/sub-recipes/role tags; the real technical cards reviewed didn't
justify that complexity. Don't add a 6th parameter kind or a new
structural concept without a fresh, explicit request backed by real
cards — this was already argued through in depth once.

**Recipe ingredient quantities**: typed in whichever unit is convenient
(g/ml), converted and stored in the product's base unit via
`convertUnitQuantity()`/`getCompatibleUnits()` in
`packages/shared/src/catalog.ts`. Recipe economics (`Экономика` section)
recompute live from current form state as you type — not from the last
saved `recipe` prop — so yield/loss/ingredient edits update cost and
margin before saving. `totalIngredientCost` (whole batch) and `unitCost`
(per finished unit, what margin is actually computed against) are
surfaced as two distinct numbers; don't collapse them back into one
"Себестоимость" — that's the exact confusion that prompted splitting
them.

**Production batches have a real lifecycle**, not just PLANNED →
COMPLETED/CANCELLED. Statuses: PLANNED (editable: `scheduledFor` +
`plannedQuantity`, cancellable, deletable) → IN_PROGRESS (via `start()`;
locked from edit/delete) → COMPLETED or CANCELLED. `complete()` requires
IN_PROGRESS (not PLANNED) — the UI must call `start()` first. Aborting an
IN_PROGRESS batch reuses `cancel()` but requires a reason
(`ProductionCancelReason`); cancelling a still-PLANNED one doesn't. The
batch list defaults to an "Активные" filter (PLANNED ∪ IN_PROGRESS) so
finished/cancelled batches don't clutter the working view — this was a
deliberate refinement of what was asked, not scope creep.

**Roles are additive array membership, not a permission engine.** Adding
a role (e.g. `OPERATOR` — document work: purchase orders, supplier
invoices, sales/накладные — without inventory correction, recipes, users,
or settings) means adding the enum value plus inserting it into exactly
the `*_MANAGE_ROLES`/`*_VIEW_ROLES` arrays it needs in
`packages/shared/src/roles.ts`; **viewing is open to any authenticated
role by default in this app** (most GET routes carry no `@Roles(...)` at
all — `CustomersController` is a rare exception, class-level-gated) — so
granting "view sales/stock/map/reports" usually means doing nothing,
not adding a new `*_VIEW_ROLES` array. Don't build a granular
per-permission ACL/checkbox system; this two-tier array model has covered
every real request so far.

**Per-user display `title`** (optional, on `User`) overrides the role
label only in the topbar — permissions are still 100% determined by
`role`, and the Settings employee table always shows the real role,
deliberately, so access levels stay legible to whoever's looking. Don't
rename a role's own `ROLE_LABELS_RU` entry to give one person a custom
title; that changes it everywhere the role is displayed (Settings table,
role dropdowns) for every user with that role, and reintroduces the exact
non-Russian-UI bug this field was added to fix (a prior hardcoded
`role === OWNER ? "App Owner" : ...` override in `topbar.tsx`).

That said, a genuine global rename of a role's `ROLE_LABELS_RU` entry (not
a one-person override) is fine when explicitly requested — the org's owner
had `OWNER` relabeled from "Владелец" to "Разработчик" everywhere (Settings
table, role dropdowns, and the two hardcoded error/tooltip strings that
also said "Владелец" in `users.service.ts` and `row-actions.tsx`). The
`OWNER` enum value and every permission array are untouched; only the
Russian label changed. Don't revert this without being asked.

**Reports charts (recharts).** `recharts` sat in `package.json` unused for a
long time — the customer-sales-trend line chart (`Отчёты → Динамика`) is the
first real chart in the app, so treat it as the established pattern rather
than a one-off: `SalesTrendChart` component
(`apps/web/src/components/sales-trend-chart.tsx`) mounts the chart only after
`useEffect` marks the client hydrated (recharts measures the DOM, so SSR
would otherwise produce a hydration mismatch), and reads CSS custom
properties (`var(--accent)`, `var(--border)`, `var(--muted)`) for styling
rather than hardcoded colors, matching the brand-color rule above. Backend
day-by-day bucketing (`SalesService.customerTrend()`) always emits one point
per calendar day in the range, zero-filled — a gap in a time series reads as
"no data" when it should read as "genuinely zero" — via `zonedDateKey()` /
`zonedDateKeysBetween()`, bucketed in `Asia/Almaty` (`REPORTING_TIME_ZONE`
constant), not the server's UTC. Period-over-period comparison reuses
`deltaPct()` from `apps/api/src/common/period-range.ts` (new sibling helper
`previousRangeOf()` added alongside the existing `currentAndPreviousPeriod()`
for endpoints that take an arbitrary `from`/`to` instead of a day count).

**Client-side searchable pickers.** Established pattern, used twice
(`stock-movement-modal.tsx`'s `ProductSelect`, and the search box on
`Склад → Номенклатура`): the full list is already loaded client-side
(`api.products.list()` has no pagination), so filtering is a plain
case-insensitive substring match (`name.toLowerCase().includes(query)`) —
matching anywhere in the string, not just a prefix — with **no debounce and
no new request**. Reuse this pattern for the next searchable list rather than
reaching for a library or a backend search endpoint. The list is `position: fixed` at the trigger's
screen rectangle (opens upward when there is more room above, follows scrolling) — inside a short modal or a
scrolling table an absolutely placed list was clipped so that no product could be seen (owner's iPad, 09.11.2026). A custom dropdown
rendered inside a `Modal` must intercept `Escape` in the **capture phase**
(`document.addEventListener("keydown", handler, true)`), not a plain React
`onKeyDown` — Next.js App Router hydrates React's own event delegation on
`document` too, so a bubble-phase `stopPropagation()` inside the dropdown
cannot stop the Modal's sibling `document` listener from also firing and
closing the whole form. Hit and fixed once in `stock-movement-modal.tsx`;
check for it in any future custom-dropdown-inside-Modal.

**Keyboard flow for multi-line documents** (`lib/keyboard.ts`, owner on an iPad with a keyboard): Склад →
Приёмка/Списание/Корректировка, «Новый заказ поставщику», «Новая продажа», приёмка/исправление заказа.
- A line always has one empty line after it (`withTrailingRow`) — no «Добавить товар» button; empty lines are
  ignored on save.
- Enter in a field marked `{...enterNext}` moves to the next marked field of the form; a `ProductSelect` with
  `enterFlow` is OPENED when reached and, once a product is picked, moves on itself (product → кол-во → цена →
  next line's search). Enter with an empty search picks nothing; ↑/↓ move the highlight.
- ⌘/Ctrl+Enter in ANY `Modal` presses its `[data-submit]` button, else submits its form (`requestSubmit`, so
  validation runs). `SubmitShortcutHint` (components/, Tailwind does not scan lib/) shows «⌘↵»/«Ctrl+↵».
- Not on the recipe form (its quantity is `required`, an empty trailing line would block saving).

**Brand color is one CSS custom property.** `--accent` in
`apps/web/src/app/globals.css` (consumed everywhere via Tailwind's
`accent`/`accent-foreground` tokens — never hardcoded hex in components)
plus the matching PWA `theme_color` in `manifest.ts` and
`layout.tsx`'s `viewport.themeColor`, which should be changed together.
`city-map.tsx`'s per-location-type marker colors are a separate
categorical palette (STORE/PRODUCTION/WAREHOUSE/CUSTOMER) — don't touch
those for a brand color change just because one of them happens to reuse
the same old hex.

## Telegram bot (additional interface, not primary nav)

A fully non-AI (zero LLM cost) Telegram bot at `apps/api/src/telegram/`,
webhook-based (`POST /api/telegram/webhook`, via Telegraf), covering all six
sections (Склад, Продажи, Клиенты, Финансы, Аналитика, Производство) plus
account linking and low-stock push notifications. It is **shipped and
stable**, not a work-in-progress — don't re-propose building any of this.
Deliberately excluded per explicit user decision: invoices/накладные,
print/PDF.

**Core design, don't relitigate:**
- **RBAC reuse, not duplication.** `telegram-bot.service.ts` calls the same
  NestJS services in-process (DI, not HTTP) and manually re-checks each
  route's `@Roles(...)` via the same shared arrays from
  `packages/shared/src/roles.ts` — a Telegram user can never exceed their web
  account's permissions.
- **Idempotent writes via `TelegramPendingAction`**: stage → confirm →
  execute, with `claim()`'s single conditional `UPDATE ... WHERE status =
  'PENDING'` as the only real correctness guarantee (only the request that
  flips the row wins). Every write goes through `stageAction()` /
  `confirmAction()` / `cancelAction()`. This same staged-write pattern is
  worth reusing for the fiscalization work below.
- **One evolving screen per chat**, not a message per step —
  `TelegramChatState.lastMessageId` tracks the single message `reply()`
  edits in place; push notifications (`sendMessage()`) deliberately bypass
  this since they're unsolicited and must not overwrite an in-progress
  wizard. `TelegramChatState.clear()` resets only `step`, never
  `lastMessageId`.
- **Every confirm/cancel outcome carries navigation buttons** ("🔁 Ещё раз" /
  "🏠 Главное меню") — added specifically because early versions left the
  user stuck retyping `/start` after every operation. `resultKeyboard()` maps
  each `actionType` to its own "repeat" callback.
- **`requireStep()` guards every continuation callback** against a stale
  inline button from an already-finished/abandoned wizard resuming with
  corrupted state (this caused a real FK-violation bug once — a stale button
  sent the literal string `"undefined"` as a `locationId`).

Known-fixed bug classes worth re-checking if you touch this file: Telegraf's
lazy internal `getMe()` call happens *before* any app-level try/catch (fix:
warm `botInfo` in `onModuleInit`, wrap `handleUpdate()`); `ctx.answerCbQuery`
throws synchronously so a bare `if (ctx.answerCbQuery)` guard is useless (use
the `ackCallback()` helper, which checks `ctx.callbackQuery` instead); and
`confirmAction`'s write-execution and its result-message `reply()` **must be
in separate try/catch blocks** — combining them means a reply failure (e.g. a
Telegram hiccup) incorrectly rolls an already-successful write back to
FAILED.

## Fiscal cash register (ККМ) integration — research done, code NOT started

Real legal requirement for retail sales in Kazakhstan (fiscal receipts via a
certified online cash register + ОФД), not a nice-to-have — first real point
of sale is the wholesale customer "Мерей". Provider chosen after comparing
Webkassa / E-Kassa / re:Kassa: **re:Kassa**, mainly because it's the only one
with public confirmation of state ККМ-registry registration (№253) and a
short, explicit path to API docs. **Do not re-run that comparison** — see
this session's transcript if the reasoning is needed again.

**Current blocker: their API documentation**, which is closed until
requested. The user is emailing them; a self-service path may also exist at
`app.rekassa.kz/access-api` ("Сторонние приложения") — check there first.
**Also unresolved and asked in the same email: what hardware is actually
required.** re:Kassa's own docs call it an "аппаратно-программный комплекс,"
which could mean an ordinary Android tablet + receipt printer is enough, or
could mean a specific certified device is mandatory — this is not yet known
and must not be guessed. If it turns out a specific certified device is
required, that changes the whole shape of the integration (a device-bound
kассa can't just be "our backend calls their cloud API"), so this is the
single highest-risk open question, above every code question.

**The two-phase sale order is BUILT, behind an off-by-default switch.**
`FISCALIZATION_ENABLED` (env, must be exactly the string `"true"`) is the
whole of the deployment step and the whole of the rollback. While off,
`SalesService.create()` runs the original single transaction untouched and
no fiscal code is reached at all — there is a test asserting exactly that,
including that a half-set flag (`"1"`, `"yes"`) fails safe to off.

**Receipt first, then the sale — not the other way round.** The obvious
design (write the `Sale`, then fiscalise, then cash/stock) was rejected: it
needs a `Sale` that isn't a real sale yet, and then every revenue query
across the six modules that touch `prisma.sale`/`tx.sale` (sales, customers,
locations, finance, ai, hr) has to learn to exclude it. Instead
`fiscalizeBeforeSale()` validates, punches the receipt, and only then runs
the existing transaction unchanged. The invariant stays trivial: **a `Sale`
row in this database is always a completed sale.** Consequences to keep in
mind before changing this:
- `FiscalReceipt.saleId` is nullable *because* the receipt predates the sale.
  A REGISTERED receipt with `saleId = null` means it was punched and the sale
  then failed to record — the one hole this order leaves, deliberately
  surfaced by `needsAttention()` rather than hidden.
- `FiscalReceipt.requestPayload` stores what was sent. A retry must resend
  byte-identical content under the same `externalId`, and after a timeout
  there is no sale row to rebuild it from. JSON has no `Date`, so
  `restoreRequest()` revives `occurredAt` — sending it on as a string would
  stamp the receipt wrong.
- Stock is checked *before* fiscalising as well as inside the transaction, so
  a legally binding receipt is never issued for goods the stock check is
  about to refuse a moment later.
- An UNKNOWN outcome tells the cashier **not** to ring the cart up again
  ("Не пробивайте заново"), because a second attempt could punch a second
  receipt. That wording is load-bearing, not decoration.

**VERIFIED against re:Kassa's live test environment** (test ЗНМ, sandbox at
`app-test.rekassa.kz/partner`; credentials live in the gitignored
`apps/api/.env`, never in code). Real receipts were punched end-to-end from
the POS screen. What this settled, so it is not re-investigated:

- **Idempotency is real.** Two calls with the same `X-Request-ID` returned
  the identical `ticketNumber` and ticket id — no second receipt. This is
  the assumption the whole UNKNOWN-retry design rests on, and it now holds
  against their server rather than only against `FakeFiscalProvider`.
- **`ReKassaProvider` parses their real response correctly** — `ticketNumber`,
  `qrCode`, `shiftNumber`, `offline` all landed; money and quantity encoding
  round-trip exactly (`1 шт × 590.00 = 590.00 ₸` came back verbatim).
  `kgdKkmId` comes back null at top level (it sits at
  `data.ticket.service.regInfo.kkm.fnsKkmId`); harmless, not worth chasing
  unless something needs it.
- **Lookup by ticket id works**: `GET /api/crs/{crId}/tickets/{id}` returns
  the whole receipt including our `externalId`. Not currently used by our
  own reconciliation (see below) — kept in mind for a future admin
  "look up this specific ticket" feature, but reconcile() didn't need it.
- **The test server does NOT validate `ntin` at all** — it accepted invented
  digits and even a non-numeric string. Do not read that as "the code is
  optional": it is a legal requirement and the production operator is a
  different question. It does mean integration work is not blocked on НКТ
  registration.
- Login returns `id` (the cash register id used in the ticket URL) and
  `timeOffset: "+05:00"`, confirming `RECEIPT_TIME_ZONE = "Asia/Almaty"`.

**Terminology bug — FIXED.** The UI label and fiscal error messages used to
say «код ИКПУ». ИКПУ is Uzbekistan's term (their catalogue is
`tasnif.soliq.uz`). Kazakhstan's is **NTIN**, from the НКТ — Национальный
каталог товаров (`nationalcatalog.kz`), with **XTIN** as the temporary code
issued while a product card is still being moderated. The Prisma field was
already correctly named `ntin`; only the Russian strings were wrong, now
read «Код NTIN» / «Не заполнен код NTIN у товаров: …» throughout
(`new-product-modal.tsx`, `fiscal.service.ts`, plus comments in
`fiscal-provider.ts`, `schema.prisma`, `catalog.ts`, `products.service.ts`).
Two comments still say ИКПУ deliberately — they explain the mix-up itself,
not the field.

**Reconciliation is BUILT and VERIFIED against the live test kassa.**
`FiscalService.reconcile(organizationId)` retries every UNKNOWN receipt for
an org via the existing `attempt()` path — nothing more exotic. This works
*because* re:Kassa's idempotency was already proven live above: resending
the identical `requestPayload` under the same `externalId` either returns
the original ticket (the timeout happened after they had already
registered it) or genuinely tries again (it never reached them).
Deliberately does NOT touch FAILED (a stated rejection an unchanged retry
cannot fix) or a REGISTERED receipt with no `saleId` (the fiscal side
already succeeded; the missing sale needs a human). Exposed at
`GET /api/fiscal/needs-attention` and `POST /api/fiscal/reconcile`, both
gated to `HARD_DELETE_ROLES` (OWNER/ADMIN) via `FiscalController` — a
human-triggered check-in for now, not a cron; add one later once the
operator's shift cadence is understood. Live-verified end to end: punched
a real receipt directly, created a matching `UNKNOWN` row by hand
(simulating "we never saw the response"), called `reconcile()`, and it
came back `REGISTERED` with the exact ticket number already issued —
proving the self-heal works against their server, not only against
`FakeFiscalProvider`.

**The receipt number and QR are shown on the POS after payment.**
`SaleDetailDto.fiscalReceipt` is null when fiscalisation is off, so the
till keeps its original four-second green flash and nothing else changes;
with a receipt, `ReceiptPanel` renders the number plus a scannable QR and
**does not auto-dismiss** — it clears when the cashier closes it or starts
the next order, because a number that vanishes after four seconds is worse
than none. `SALE_DETAIL_INCLUDE` carries the receipt too, so the number
stays findable later rather than only in the seconds after payment.
`qrcode.react` is the QR library (first use in this repo); the QR is
deliberately hardcoded black-on-white rather than themed — it has to stay
high-contrast to survive a phone camera, and that is the one documented
exception to the "no hardcoded colors" rule. In `create()` the receipt is
attached to the DTO by hand, because it is linked to the sale *after* the
`sale` row was loaded, so the included relation on that object is null.

**Shift (смена) — investigated against the sandbox; closing is BLOCKED on
one question to re:Kassa.** What is now known for certain:

- `GET /api/crs/{crId}` returns the whole shift state without any extra
  call: `shiftNumber`, `shiftOpen`, `shiftOpenTime`, `shiftExpireTime`
  (exactly openTime + 24h), `shiftExpired`, `shiftDocumentNumber`. So
  *detecting* an expiring shift needs nothing new from them.
- Their API is HAL and advertises its own operations. `GET
  /api/crs/{crId}/shifts/{n}` returns `_links` with `close`
  (`…/shifts/{n}/close?withdrawMoney=false`), `xReport`
  (`…/reports/x` — an X-отчёт without closing), `operations`, `tickets`,
  `operatorsReport`, `sectionsReport`. Read those links rather than
  hardcoding paths.
- **`POST …/shifts/{n}/close` answers `WRONG_PASSWORD`.** It wants the cash
  register's own password, which is NOT the integration password. Login
  returns `cashRegisterPassword: "1111"`, but that value is rejected in the
  request body (as `password` and as `cashRegisterPassword`) and in
  `X-Cash-Register-Password` / `X-Password` headers; logging in with it
  instead of the integration password gives `ACCESS_DENIED`. **Do not keep
  guessing** — repeatedly posting wrong passwords at a fiscal operator is
  exactly what credential probing looks like. The open question for
  re:Kassa is narrow: *how is the cash register password passed to the
  shift-close endpoint?*
- Their own sandbox shifts ran **24.1h and 32.3h** before closing, so there
  is no strict auto-close at the 24h mark, but something does eventually
  close them. What happens to a receipt punched into an expired shift is
  still UNKNOWN and must not be assumed benign.

Until closing works, the mitigation is to *show* the state — which is built:
`FiscalProvider.getShiftState()` reads it, `FiscalService.status()` returns
it with the needs-attention count, and the «Фискальная касса» card on
Настройки renders it (OWNER/ADMIN only, matching the endpoints' own gate).
The card also lists problem receipts and has a «Сверить с кассой» button
wired to `reconcile()`. Verified live: a hand-made UNKNOWN row for a receipt
that really existed showed as «Ответ не получен», and the button turned it
into «Пробит» with the exact ticket number already issued — while still
flagging «Чек пробит, но продажа не записалась», which was true.

**Returns (возвраты) are BUILT and verified against the live test kassa.**
A `SaleReturn` is a separate append-only document referencing its `Sale`,
never an edit of it — the sale stays immutable like every other confirmed
document. Money and goods go through the same single ledgers as everything
else (`CashMovement.SALE_REFUND`, `StockMovement.SALE_RETURN`), reached via
nullable `saleReturnId` FKs rather than tables of their own. Partial and
repeated returns are the normal case: `create()` subtracts what earlier
returns already took back, so the same loaf can never be refunded twice, and
it refuses to refund more than the buyer actually paid.

`SaleReturn.restocked` decides whether the goods go back on the shelf or are
written off (`WRITE_OFF` + `OTHER`) — bread a buyer carried home cannot be
resold, and stock must not claim otherwise. Gated by `SALE_RETURN_ROLES`
(OWNER/ADMIN/STORE_MANAGER/SENIOR_CASHIER), deliberately *narrower* than SALE_CREATE_ROLES:
a cashier refunds only with a senior cashier's PIN (ТЗ §5.4, see «Кассовая смена»).

**The re:Kassa return payload, established empirically** (their docs were not
to hand, so this came from their own error messages — an empty `parentTicket`
makes them list the required fields by name):
- `operation: "OPERATION_SELL_RETURN"` plus a `parentTicket` block with
  `parentTicketNumber`, `parentTicketDataTime` (their spelling — "data", not
  "date"; renaming it fails), `kgdKkmId`, `parentTicketTotal`,
  `parentTicketIsOffline`.
- `amounts.taken` **must be 0** — nothing is handed over by a buyer being
  refunded; a non-zero value is rejected outright.
- `kgdKkmId` is the cash register's own `registrationNumber` from
  `GET /api/crs/{id}`, NOT a field of the ticket — this is why the receipt's
  own `kgdKkmId` column comes back null and why `ReKassaProvider` fetches and
  caches it instead. The earlier note that it was "harmless, not worth
  chasing" is what this turned out to need.
- A return is punched BEFORE the document is written, exactly like a sale, so
  a `SaleReturn` row always means money really went back. A sale with no
  registered receipt cannot be returned fiscally at all (nothing to quote) —
  refused with a plain Russian message rather than inventing a parent.
**Do not switch `FISCALIZATION_ENABLED` on in production** — a sandbox
receipt is not a production one, and the org on the test kassa is
re:Kassa's own ("TOO COMRUN"), not the user's ИП. Production needs its own
ЗНМ, password and base URL, and real NTIN codes on the products being sold.

## Accounting architecture (Phases 0–10) — what a fresh session must know

Phases 2–10 are merged and live on `main` (the general ledger code is deployed; it stays OFF per
organization until the owner/admin switches it on — see below). What changed and how to roll it out:
`docs/ACCOUNTING-PHASES-2-9.md`, `docs/PHASE-10-GENERAL-LEDGER.md`. The rules below are the ones that are easy to
break by accident:

- **No balance plug, ever.** `BalanceService` builds Assets/Liabilities from
  ledgers/registers/documents and Equity from its OWN history (declared
  opening + owner flows + accumulated result of events since go-live). It is
  never Assets − Liabilities. A disagreement is `NOT_BALANCED` with a separate
  CONTROL block of real comparisons; CONTROL never enters a total.
- **`FinancialEvent` is projected, never stored** (`finance/events/`). Rules for
  a category live in one place (`events/rules.ts`) and are read by the P&L, the
  cash-flow statement and the balance sheet alike. Invariants I1–I5 are in
  `events/invariants.ts`; an event whose counter-side is unknown is flagged
  `unclassified` and keeps only what it knows — nothing is invented for it.
- **One valuation interface: `CostingService`.** Cost is stamped on the sale
  line / stock movement / return line when the event happens (`unitCost`,
  `costBasis`) and history is read from the stamp. **D2 is APPROVED: weighted
  average.** It is applied where it is safe — a bought-in product is costed at
  the average of what was actually RECEIVED (RECEIVED orders at delivered
  quantity/cost + CONFIRMED invoices; a PLACED/CANCELLED order counts for
  nothing — it used to). **Baked goods are at the moving average of their batches**
  (ТЗ §5.1 «списание готовой продукции по средней себестоимости»; 05.11.2026): every completed
  batch of a tracked FINISHED_GOOD moves `Product.averageUnitCost` exactly like a stocked
  semi-finished product (`averagedOutput` in `ProductionService.complete`; before the first batch
  the existing stock is taken at today's recipe cost), sales/write-offs/transfers are stamped at
  that average (`CostingService` basis `PRODUCTION_AVERAGE`, `common/product-costs.ts`), and a
  restocked sale return folds back in at its stamp (`foldIntoProductionAverage`). It used to be
  TODAY's recipe: every raw-material price change revalued the shelf and the balance showed
  «не сходится» (found in the sandbox after a purchase-price revision; the ТЗ example spec step 7
  now guards it). The recipe card's cost/margin is still the recipe (planning). **Raw materials are at a moving weighted average of their
  priced receipts** (owner-approved, iiko-style): `Product.averageUnitCost`, moved by
  `costing/raw-material-average.ts` `recordRawMaterialPurchase()` — called BEFORE the
  stock is added, with a `FOR UPDATE` lock on the product, by Склад → Приёмка lines with
  a «Цена за ед.» (`unitPrice`, raw materials only, prefilled with the last price, a
  >50 % deviation from the average asks first), purchase-order receipts and invoice
  confirmations. It also sets `Product.price` to the latest purchase price. Before the
  first priced receipt the average is the card price, so stock on hand keeps its value;
  a receipt without a price, a return, a count or production comes in at the average
  and leaves it alone. `rawMaterialUnitCost(price, average)` (shared) is the one rule
  used by `CostingService` (basis `RAW_MATERIAL_AVERAGE`), `recipe-tree`, the recipe
  card and the recipe form. History is never recomputed (every row keeps its stamp).
  A product whose type changes loses its average. Do not add FIFO.
- **Decisions: approved vs not.** APPROVED — D1 (recipe `yieldQuantity` is the
  normal sellable output AFTER normal loss: unit cost = ingredients ÷ yield,
  `lossPercent` only suggests a yield and is never taken off again; abnormal loss
  is a write-off, never folded into product cost), D2 (above), D7 (card
  commission is a separate expense, never a revenue reduction — no code
  special-cases it, it is just a classified expense), D8 (a refund follows the
  original tender split proportionally, `sales/refund-allocation.ts`, explicit
  override via `refundSplit`). NOT approved, never defaulted — D3 opening
  completeness, D4 depreciation/capitalisation, D5 tax/VAT, D6 production cost
  components (`ABNORMAL_LOSS` exists as a component but is never written).
  Missing policy = NULL / «Не настроено» / PRELIMINARY / NOT_POSTED.
- **Purchasing is Order → Receive → Inventory → Pay supplier.** A payable exists
  only from receipt, only for orders received after `Organization.purchaseCutoverAt`
  (a one-way switch). New supplier invoices are refused after it; old ones stay
  readable/payable. Payments are `PurchaseOrderPayment` rows + cash movements,
  undone by reversal, never edited. Amount owed is derived, never stored.
- **Periods:** closing a month writes an immutable versioned `PeriodSnapshot`
  and freezes that month's reports; it does NOT stop current business. Writes
  dated inside a closed month are refused (`PeriodGuard`); owner-only reopen of
  the latest closed month, with a reason.
- **Fixed assets/depreciation assume nothing:** an asset depreciates only when
  method, life, salvage and start month are all stated on it. Runs are
  idempotent (unique row per asset+month).
- **Management layer (`/planning`) reads the books and writes only its own
  tables.** No LLM. The forecast has no tax driver (D5) and says so.
- **Every hand-wired spec misses DI.** `src/app-boot.spec.ts` compiles the whole
  `AppModule` so a provider the container cannot resolve fails in CI, not on
  the server (this caught a real boot failure).
- **Audit rows commit with the change** (`audited()` / `recordAudit(tx, …)`);
  master-data edits, archives and hard deletes are covered.

## General ledger (Phase 10) — double entry over the existing ledgers

`apps/api/src/ledger/`. Posted journal entries are the accounting source of truth
for what they cover; `StockMovement`/`CashMovement` stay the subledgers and
diagnostics compare the two. Rules that are easy to break:

- **OFF by default.** `Organization.ledgerStartsAt` null ⇒ every posting hook
  returns after one read and every flow behaves exactly as before. It is set once
  (owner/admin, after the system accounts exist). Events dated before it are
  NEVER converted automatically (`notMigrated` in coverage); the position at the
  start enters as ONE reviewed opening entry (`proposeOpening` is read-only).
- **The accounting rules are NOT restated in the ledger.** `FinancialEvent` (each
  proven to balance by invariant I1) is the single place a business fact's
  meaning lives; `ledger/posting-rules.ts` only maps its cash/balance/result legs
  to system accounts. A new kind of fact = a new event; it posts automatically.
  An event whose other side is unknown (`unclassified`) is NOT_POSTED with a
  reason — no suspense account, no plug, ever.
- **Only `journal-core.ts` creates journal rows.** Business modules call the plain
  function `postLedgerSources(tx, {organizationId, actorId, scope})` inside their
  own transaction (same pattern as `recordAudit`) naming the documents they just
  wrote — never lines. Expected conditions (unclassified, no account, closed
  period) become a NOT_POSTED `AccountingEvent`, never a failed sale; a genuine
  fault rolls the whole operation back. Every cash movement is hooked once, in
  `CashMovementsService.recordMovement`.
- **Idempotency** = `AccountingEvent` unique `(organizationId, eventKey)` + a
  per-key `pg_advisory_xact_lock`. One event → at most one STANDARD entry.
- **Immutability is in the database:** `UPDATE` on `journal_entries`/`journal_lines`
  is rejected by trigger; lines are CHECKed one-sided positive; all lines of an
  entry arrive in ONE `INSERT` and a statement-level trigger checks balance,
  ≥2 lines and "nothing added later". Corrections are reversals (unique
  `reversalOfEntryId`); a REVERSED event is never auto-reposted.
- **Posting is batched at the END of the transaction, never per hook.** Production
  incident: with the ledger ON, a POS sale failed with "Internal server error"
  (Prisma "Transaction not found") because posting at every hook (~60 round trips)
  outran Prisma's 5 s interactive-transaction limit. Now `postLedgerSources` only
  enqueues (`ledger/posting-queue.ts`, AsyncLocalStorage); `PrismaService.$transaction`
  (wrapper, default `maxWait 10 s / timeout 30 s`) runs ONE batched posting on the
  same transaction right before commit — still atomic. Always open business
  transactions through `PrismaService.$transaction`; pass `immediate: true` only
  where the summary is needed (catch-up, tests). `postEvents` is a fixed handful of
  queries however many events there are. Never add per-event queries back.
- **Do NOT use a deferred constraint trigger for balance.** Prisma swallows a
  failure at COMMIT: the transaction rolls back and the caller is told it
  succeeded (a sale that "worked" and does not exist). Reproduced while building
  this; hence the statement-level trigger.
- **Money is `Prisma.Decimal` end to end** (`journal-math.ts`): >2 decimals is
  an error, never a rounding. Event amounts (JS numbers, already `round2`) are
  snapped with `fromComputed`.
- **Statements from the ledger sit BESIDE the existing reports**, with
  `reconcilePnl` and the diagnostics comparing them; the owner-facing P&L/balance/ДДС
  are unchanged. The balance sheet check `A = L + E` is arithmetic; the real
  tests are the subledger reconciliations (inventory, AP, AR, cash, fixed assets).
- Dimensions (`locationId`, `productId`, `customerId`, `supplierId`…) are plain
  nullable columns on the line, not FKs, so they never block a guarded hard
  delete. Department / project / cost centre do not exist yet.
- Journal numbers come from an atomic increment on the organization row (gapless,
  but it serialises postings per organization).
- `prisma format` rewrites the WHOLE schema file (hundreds of lines of noise):
  don't run it; edit `schema.prisma` by hand.

## Stock voids (аннулирование) — fixing a phantom receipt + the write-off that removed it

Built for a real case: stock received that never physically existed, then written
off only to take it away again. `StockVoid` / `StockVoidLine` (migration
`20261001150000_stock_void`), `inventory/stock-void.service.ts`, Склад → «Аннулировать»
(OWNER/ADMIN only, `STOCK_VOID_ROLES`).

- **It moves nothing.** The selected receipt(s) and write-off(s) must net to ZERO at
  every location (stock is already right). A void is an append-only link; the
  `StockMovement` rows are never edited or deleted (they stay in the stock history,
  flagged `voided`). One movement can be in at most one void (unique `movementId`);
  there is deliberately NO undo — hiding a loss is a one-way, audited statement
  (`stockVoid.create`, with a reason of ≥ 5 characters).
- **What it removes from the figures:** `voidLine: null` is filtered out of the P&L
  inventory losses (`FinanceService.getProfitAndLoss`), the event projection
  (`accrual-events.ts`, so the ledger, balance CONTROL and reports never see them),
  the quality report/summary and the movement summary. Stock-level and consistency
  checks still count them (the pair nets to zero). If you add a NEW consumer of
  write-offs/receipts that reports losses, add `voidLine: null` to it.
- **Only manual movements qualify.** A receipt with a purchase order/invoice behind
  it (or production, delivery, sale, return, stocktake) is refused — that needs a
  supplier return, which is not built. Annulled/closed-month movements are refused;
  a CLOSED month is frozen, so the owner must reopen it first and re-close after.
- **With the general ledger on**, `postLedgerSources` after the void reverses any
  already-posted entry for those movements (they no longer project) and closes
  out a never-posted event as `NO_GL_EFFECT/SOURCE_CANCELLED`.

## Goods «под реализацию» (consignment) — an agent model, not a trade

Somebody else's goods (the village shop's) sold on our shelf. **They are in NO
revenue, cost, margin or sales-analytics figure** — the owner decided this
explicitly ("вообще не участвовали в отчётах, расчётах"), with the markup not
ours either: **everything collected is owed to the supplier** (a product is
consignment by `consignmentSupplierId` alone; `consignmentPrice` is retired).

- `Sale.consignmentAmount` / `SaleReturn.consignmentAmount` = the part of the
  total that is such goods (Σ `subtotal` of lines with a `consignmentSupplierId`,
  set once at creation; migration `20261002100000` backfilled history). Our
  figure is `totalAmount − consignmentAmount` — use `common/own-sales.ts`
  (`ownAmount`, `OWN_ITEMS`). Item-level loops skip `consignmentSupplierId` lines.
- **Money questions keep the full total** (till takings by method, customer
  receivable/credit, refunds paid out, cash/bank, ДДС): the cash really moved.
  **Revenue/cost/margin/analytics questions use own amounts** (P&L, sales
  report/summary/dynamics, profitability, customer trend, locations, HR revenue,
  ABC/XYZ, replenishment, promotions' average ticket, AI weekday anomalies).
  A basket made only of consignment goods is not one of our sales (not counted).
- Events (`accrual-events.ts`): the SALE event carries `RECEIVABLES +total` and
  `CONSIGNMENT_PAYABLES +consignment` (net P&L = own revenue only); no COGS or
  inventory event for those lines; a return reverses the payable, not revenue.
  The debt (`getConsignmentOwed`, `ConsignmentService`) is Σ line `subtotal` −
  returns − payments. The general ledger follows from the events automatically.
- **One point of sale per consignment product** (owner, 07.11.2026; migration `20261124120000_consignment_location`):
  `Product.consignmentLocationId` (STORE only, «Точка продажи» in the product form, null = any point; cleared when the
  supplier is cleared). `common/consignment-location.ts` `assertConsignmentAt` refuses the sale (`SalesService.create`),
  the stock receipt (single + batch) and «Перемещение» INTO another point; `GET /products?locationId=` leaves such goods
  out at other points (the till, pickers). Stock already sitting elsewhere is not moved — write it off / transfer it back.
  Финансы → «Под реализацию» lists every such product (supplier, point, price; Excel/PDF) with «Поставить всем» =
  `PUT /products/consignment-location {locationId|null}` (PRODUCT_MANAGE_ROLES, one transaction, audited
  `product.consignmentLocationAll`; `components/consignment-products-card.tsx`).
- Rolling this out on a ledger that is already ON: consignment sales posted
  before the change keep their old entries, and diagnostics show SOURCE_DRIFT
  (a WARNING) for them — reverse and repost those, never edit.

## Product classification — Type → Category → Subcategory → Product

Full write-up: `docs/PRODUCT-CLASSIFICATION.md`. The rules that are easy to break:

- `ProductType` is `RAW_MATERIAL | PACKAGING | FINISHED_GOOD | SEMI_FINISHED`. Packaging is a
  stock item only: never a recipe ingredient (recipes accept RAW only), not sold,
  `CostingService` untouched (purchase average else unknown). Don't invent
  packaging accounting or consumption without a fresh request.
- `Category.type` + `Category.parentId`: **two levels only**; a subcategory takes
  its parent's type; a typed category's type is immutable; a legacy category with
  `type = NULL` is open to any type until typed (and only if what it holds
  agrees). Top-level names are unique per organization (partial unique index),
  siblings unique per parent — so «Другое» can repeat under different parents.
  Don't restore the old `organizationId_name` unique lookup; use `findFirst`.
- Products may only sit in a category of their own type (`ProductsService
  .assertCategoryFits`); an unrelated edit never re-judges an existing category.
- **A filter on a category means it AND its subcategories** (`categoryIdsWith
  Descendants`, `CategoriesService.idsWithDescendants`); a coupon rule on a parent
  covers children, the child's own rule wins (`resolveCategoryRule`). Category
  names are shown as «Родитель › Подкатегория» (`common/category-label.ts`).
- `SaleItem.categoryIdSnapshot` is the category at sale time; the sales report
  uses it and falls back to the product's *current* category only where it is
  NULL (legacy sales — back-filled once by migration `20261004110000`, so today
  it is NULL only for products that had no category). Snapshot any new row that needs a
  history-stable category grouping before building a category report.
- The standard catalogue is offered via an OWNER/ADMIN button and only ADDS: the
  23 approved top-level categories, no subcategories, no «Другое» filler; matched to
  existing ones ignoring case and a trailing «…» (`normalizeCategoryName`).
- **Mass classification** (`apps/api/src/classification/`, Склад → Категории →
  «Классификация», OWNER/ADMIN): upload keyed by SKU → Preview (writes nothing) →
  Apply (one transaction, changes ONLY `categoryId`, creates categories/subcategories)
  → Audit (`classification.apply`/`revert`) → Rollback (per-line, conflicts reported).
  Consignment, prices, stock, sales and `CostingService` are never touched. Apply is
  run by the owner only, after migration `20261004110000` has frozen history (it stamps
  every legacy NULL `SaleItem.categoryIdSnapshot` with the product's then-current
  category; the promotions report reads the snapshot too). POS shows main categories only.
  Details: `docs/PRODUCT-CLASSIFICATION.md`.

## Semi-finished products (полуфабрикаты) — Stage 1 built

Full write-up: `docs/SEMI-FINISHED-DESIGN.md`. A recipe ingredient may now be `RAW_MATERIAL` **or**
`SEMI_FINISHED` (a component with its own recipe: cream, crumbs, dough). Rules that are easy to break:

- **One place** knows nested cost, expansion to raw materials and loop/depth checks:
  `apps/api/src/recipes/recipe-tree.ts`. Recipe card, `resolveProductUnitCosts` (hence `CostingService`,
  untouched) and `ProductionService.complete` all use it. Never add a flat per-item cost sum again.
- Producing the parent **expands** semi-finished lines into raw materials (stock check, consumption rows,
  cost) — the semi-finished product has no stock, `trackInventory` is forced false, it is never sold or
  bought and has no batch of its own. Stage 2 (stocked intermediates) is not built.
- A recipe's yield is stored to 0.001 of the unit; unknown cost (a part with no active recipe) is `null`,
  never zero (`costComplete: false` on the card).
- **Stage 2 is BUILT: a semi-finished product can be held as stock** (`trackInventory = true`, switched by the
  owner; default off). It gets its own batches (raw consumed by the PLAN, output = weighed ACTUAL), a moving
  weighted-average cost on `Product.averageUnitCost` (one price, all locations — never FIFO), and a parent
  recipe takes it from stock at that average instead of re-consuming raw materials
  (`isStockedSemiFinished` in `recipe-tree.ts`). `common/product-costs.ts` values it at the average, so
  `CostingService` is unchanged. The books were verified with the ledger on (`stocked-semi-finished.spec.ts`).
  `Recipe.uncountedNote` shows «Не учтено: …» until a semi-finished ingredient is in the recipe — never
  invent the amount of filling per pie; it is entered after it is measured.
- Packaging is still NOT a recipe ingredient (pending the owner's decision); no «Полуфабрикаты» category
  was created without his approval.
- **A finished good can be a recipe ingredient** (owner, 09.11.2026: a plain croissant goes into «Сытный круассан»):
  own (not consignment), `trackInventory`, with an active recipe. `recipe-tree.ts` `hasOwnRecipe` (SEMI_FINISHED or
  FINISHED_GOOD) / `isStockedComponent` (= such a product with `trackInventory`, formerly `isStockedSemiFinished`):
  a stocked component is a LEAF taken from stock at its batches' average (`PRODUCTION_AVERAGE`; before the first batch
  its recipe cost) — never its sale price, never expanded again; loops/depth are checked through finished goods too.
  «Выпуск за день» orders lines so a product used by another line is made first (`orderReleaseLines`), and the preview
  counts it as on hand. The picker labels it «(готовая продукция)». Spec `recipes/finished-ingredient.spec.ts`.

## «Выпуск за день» — production is ONE step (owner, 08.11.2026)

The bakers have no tablets and bake by experience; the operator enters the day's output afterwards. The web's
plan → «Начать» → «Завершить» flow was REMOVED from the screen (owner: «удалить, чтобы не мешало»; add back only on a
fresh request): Производство → «Журнал выпуска» + «Выпуск за день» (`components/production-release-modal.tsx`): цех,
«Куда оприходовать», lines product + «Вышло» (only products with an active recipe; a filling only if stocked) →
«Проверить» = `POST /production/batches/release/preview` (writes nothing: products with cost, raw materials norm /
on hand / shortage, optional «Факт» per material for the WHOLE release) → «Провести выпуск» = `POST …/release`
(PRODUCTION_MANAGE_ROLES): ONE transaction (timeout 180 s), each line = a batch created IN_PROGRESS and completed by the
same `completeLoadedBatch` as `complete()` (stocked fillings first); one shortage stops all, message «Товар»: …; a
material's «Факт» is split over the batches by their norm (`splitReleaseConsumption`, rounding on the last); audited
`production.release`. Leftover PLANNED/IN_PROGRESS batches only offer delete / «Прервать». The API's create/start/
complete stay (the Telegram bot still uses them). Требование-накладная's «need» reads PLANNED tasks, so it is empty
now — its lines are typed by hand. Spec `production/production-release.spec.ts`.

## «Нарезается из товара» — half a cake is cut by the sale itself (built 16.11.2026)

Cashiers cut a whole cake when a buyer asks; halves are SEPARATE products with their own price (not half the whole's).
The operator used to fix the shelf by hand afterwards. Now the half's card (Склад → Номенклатура) has «Нарезается из
товара» + «Частей из одного целого» (2…100; a slice = 8), and a sale that needs more halves than the point's shelf holds
cuts a whole one by itself. Rules that are easy to break:

- **No new accounting, no second link.** The link IS the half's техкарта («1 whole → N parts», a finished good as a
  recipe ingredient) + `Product.makeOnSale` (migration `20261204120000_make_on_sale`). `PUT /recipes/cut-source/:productId`
  (`RecipesService.setCutSource`, RECIPE_MANAGE_ROLES, audited `product.cutSource`) writes both through the ordinary
  recipe create/update (versions kept); `loadCutLinks` (`recipes/cut-link.ts`) reads it back as `ProductDto.cutFrom`
  (only for a plain one-line техкарта). A техкарта with a composition of its own is replaced only with `replace: true`
  (409 → the form asks). Null only switches `makeOnSale` off; the техкарта stays. The whole must be our own stocked
  finished good with an active техкарта; no chains (a part of a part) in either direction.
- **The sale makes a real batch**: `ProductionService.makeForSale` (called in `SalesService.create`'s transaction BEFORE
  its stock check and cost stamp, only when the basket has a `makeOnSale` product — an ordinary basket costs nothing)
  locks the part's and the whole's product rows (two tills = one cake cut), plans whole runs of the recipe
  (`planForSale`: short = wanted − max(shelf, 0), so an OLD minus on halves never cuts extra cakes), creates the batch
  IN_PROGRESS and completes it with the same `completeLoadedBatch` as «Выпуск за день». So the whole leaves at its
  average, the parts arrive at their share of it (`PRODUCTION_AVERAGE`), the unsold half stays in stock, and events /
  ledger / month-end walk / ОСВ / «Сверка дня» need no special case. A point that may go below zero takes the WHOLE into
  the minus (the half did come from a cake the books do not have yet); a strict point refuses: «…нет и «Торт», чтобы
  нарезать». The fiscal pre-check runs the same plan (`assertSalePlansCovered`) before a receipt is punched.
- **`ProductionBatch.saleId`** marks such a batch (set right after the sale row exists). Every report of BAKING leaves
  them out (`NOT_MADE_BY_SALE`: journal, «Выпуск», unit-cost trend, deviations, summary; HR output KPI, AI idle-product,
  the requisition issue report) — a new production report must too. Склад → Движения names the check («Нарезка по чеку
  №N», reasons «Нарезка при продаже…»). A returned half goes back as a half.
- The till is unchanged (it shows no stock): the cashier just rings up «Торт ½». Spec `sales/cut-on-sale.spec.ts`
  (ledger on, diagnostics clean). The same mechanism would serve «made to order at the point» (coffee by a recipe) —
  NOT built, needs the owner's word.

## «Помощник» — the owner's AI assistant working in live data (built 18.11.2026)

The owner writes in chat what to enter / look up; a SEPARATE session does it in production through the API as the user
«Помощник». **The procedure for such a session is `docs/ASSISTANT.md` — read it first when the request is an operation,
not development.** What the code holds:
- `Role.ASSISTANT` «Помощник» (migration `20261205120000_assistant_role`): in the day-to-day arrays (stock, production,
  recipes, products, purchasing incl. revise/return, sales by document, customers, suppliers, bank import, ledger VIEW)
  and `ORG_WIDE_ROLES` (finance view, expenses, supplier payments). NOT in hard delete, period close, users, voids,
  ledger manage, cash adjustment, stocktake approve, sale returns, till shifts, loyalty/CRM writes. It READS the
  customer base and the CRM (owner, 28.11.2026, for customer analysis): `LOYALTY_VIEW_ROLES` / `CRM_VIEW_ROLES` sit only
  on GET routes, and `/loyalty`, `/crm` stay in `ASSISTANT_REFUSALS.readOnly`, so it can send, give or change nothing there.
- **A second lock in one place**: `common/role-scope.ts` `ASSISTANT_REFUSALS` (checked by `JwtAuthGuard` with the
  request method) — no DELETE anywhere, `closed` prefixes take no request, `readOnly` prefixes only GET. `refusedActions`
  = single routes inside an open area: it fills a stock count (create, lines, submit — owner, 24.11.2026) but
  `POST /stocktakes/:id/approve` is refused, «Провести» stays a person's press. A new
  sensitive controller must be added there; a route with too wide a role list still cannot be reached.
- **Key, not password**: `POST /users/:id/assistant-key` (USER_MANAGE_ROLES, audited `user.assistantKey`; Настройки →
  сотрудник «Помощник» → «Выпустить ключ», shown once) signs a 365-day JWT with claim `ak` = `User.assistantKeyId`;
  `AuthService.validateUserById(id, ak)` lets an ASSISTANT in only with the current key and nobody else with any
  key; password login is refused for the role; the id is redacted from backups. The operations session gets the key
  through `request_credential` (host `bakery-os-api.onrender.com`) — never through chat.
- Excluded from the staff Telegram bot. Spec `auth/assistant-role.spec.ts`.

## «Распределение» + «Постоянный заказ» (built 09.11.2026)

Производство → «Распределение» (`components/distribution-tab.tsx`): the day's output shared out from one point («Откуда»,
default the first BAKERY_PRODUCTION) in ONE grid — rows = own tracked finished goods (on hand at the source, in an order,
or added), columns = STORE points (each → one «Перемещение», `api.inventory.transfer`) and wholesale customers (each → one
sale on account at the source, `amountPaid: 0`, price = the customer's agreed price else the product's — i.e. the
накладная). «Провести распределение» makes the documents ONE BY ONE through the ordinary endpoints (each keeps its own
checks/transaction; a failed column is reported, done columns get ✓ and are never re-sent), then «Печать всех документов»
prints them together (`printSheets`). No new accounting: only the existing documents.
«Постоянный заказ» = `StandingOrderLine` (migration `20261125130000_standing_orders`, additive; exactly one of
`customerId`/`locationId` by CHECK; cascades with product/customer/location; KEPT by clean start): the grid opens
prefilled from it; «Сохранить как постоянный заказ» replaces every visible column's set (`PUT
/distribution/standing-orders`, INVENTORY_MANAGE_ROLES, audited `standingOrder.update`; a 0-quantity line is kept only
when it carries a price). Customer prices: «цены» under the column header. Spec `distribution/standing-orders.spec.ts`.

## «Накладные пекарей» — the bakers' phone screen + «Провести день» (built 24.11.2026)

The two bakers used to write накладные on paper and photograph them; in the evening they were typed in from the photos
(bad handwriting, «булочки по 650»). Now: `/baker` (outside `(app)`, own layout + manifest `public/baker/`, big buttons;
`app/baker/page.tsx` = sign-in, `baker-app.tsx` = the screen), API `apps/api/src/baker/`, shared `baker.ts`, migration
`20261208120000_baker_notes` (additive: `BakerNote`, `BakerNoteLine`, `Organization.bakerNoteSequence`). Spec
`baker/baker-notes.spec.ts`. Rules that are easy to break:

- **A note is a DRAFT: it moves no stock and no money**, and no report reads it. `BakerNoteKind` DELIVERY (to an own STORE
  point or a wholesale customer) / FRIDGE («Холодильник на завтра», one per workshop and day — saving again replaces it,
  partial unique index). Status SENT → POSTING → POSTED, or CANCELLED. Editable only while SENT: a baker their own, the
  day roles any; the recipient never changes. Numbered per organization AND Almaty day — №1 again every morning (owner,
  26.11.2026; unique `(organizationId, day, number)`, migration `20261214120000`); so the transfer it posts is named
  «Накладная пекаря № N от ДД.ММ.ГГГГ» (the date keeps `recoverStuck` from finding another day's). Removed by clean start.
- **A baker never types a price.** The server sets it on every save (`BakerNotesService.cleanLines`): a point = its price
  list (through `price-source`), a wholesale customer = the agreed price (`StandingOrderLine.unitPrice`, the «цены» of
  «Распределение»), else the product's base price. Only own, tracked, active finished goods can be put on a note.
  «Как вчера» = the latest EARLIER note to that recipient (quantities only; prices are today's).
- **Sign-in on a baker's own phone**: connected ONCE with the baker's email + password → `POST /auth/baker-device` gives a
  365-day device key (JWT signed with `…:baker-device`, never valid as a login; dies when that account's password changes
  or the account is switched off), kept in localStorage `baker_device_token`. After that `POST /auth/baker-pin
  {deviceToken, pin}` → an ordinary 8-hour login for whichever `BAKER_PHONE_ROLES` user (PRODUCTION_STAFF «Пекарь»,
  PRODUCTION_MANAGER) the PIN belongs to — so every note carries who sent it. A baker = a user with role «Пекарь», the
  workshop as their point and a PIN (Настройки). `homeFor(PRODUCTION_STAFF)` is `/baker`. Its own home-screen icon
  (owner, 25.11.2026: the «ar» with the chef's hat on terracotta) = `public/baker/icon-192|512.png` +
  `apple-touch-icon.png`, set in `app/baker/layout.tsx` metadata and the manifest; a phone keeps the icon it was added
  with, so the icon is removed from the home screen and added again to change it. What is typed is kept in
  localStorage until sent (a locked phone loses nothing).
- **Operator**: Производство → «Накладные пекарей» (`components/baker-day-tab.tsx`, `BAKER_DAY_ROLES` = OWNER, ADMIN,
  PRODUCTION_MANAGER, OPERATOR, ASSISTANT): the day's list, «Печать всех накладных» (`lib/baker-note-print.ts`, its OWN
  A4 page — 15 mm margins, «Кому» large and bold for sorting boxes, 12.5 pt rows 9 mm high, tenge without «,00»,
  «Итого» with the total quantity, «Отпустил / Получил»; one note per sheet; not the small report table of
  `print-table.ts`, which the owner rejected for this on 25.11.2026). «Несколько на листе» (checkbox beside the button,
  localStorage `baker_print_pack`, ON unless switched off; owner, 25.11.2026, to save paper): a slightly tighter layout and a small inline
  script in the print window measures each note and places it — a note that does not fit the rest of the sheet starts
  the next one, a cut line «✂» under each note followed by another on the same sheet (CSS `break-inside: avoid` was
  tried first: Chrome then pushed EVERY note to a new sheet). The print window's body is a FIXED 210 mm wide on screen and the placement runs
  again on `beforeprint`: a real Chrome tab opened by `window.open` has no size yet while the page is written, and the
  notes measured at that width came out huge (the owner's sheet: two notes, then a new page). A checkbox per note (in the «№» cell; header ticks all) picks which
  notes to print — «Печать выбранных (N)»; none ticked = all (owner, 25.11.2026). «Изменить» opens the
  note in `/baker?note=<id>`, other days with unposted notes are pointed out. A new note = a live notification
  (`NotificationType.BAKER_NOTE`, until posted) and a Telegram line to linked users of those roles (never awaited).
- **«Провести день»** (`BakerDayService`, `GET /baker/day/preview`, `POST /baker/day/post`): per product
  **выпуск = отгружено (unposted notes) + холодильник − what the workshop's books hold now** (shared `bakerDayOutput`,
  never below zero — books holding more is a warning and nothing is baked away). So a second run after late notes bakes
  only their goods, and a lost response never bakes twice. Then, with the EXISTING services and nothing new:
  `ProductionService.release` (one transaction; a product with no техкарта or — unless «уход в минус» — a raw-material
  shortage is a BLOCKER shown in the preview, before anything is written), `MaterialRequisitionsService.transfer` per
  point (note «Накладная пекаря № N»), `SalesService.create` per customer (`amountPaid: 0`, the note's prices). The post
  must carry the preview's `signature` (notes, fridge, output) — anything changed since → 409 «проверьте заново». Each
  note is claimed SENT → POSTING by one conditional UPDATE, so it can never become two documents; a refused one goes back
  to SENT with `postError` and the rest go through; a POSTING note older than 3 min is resolved by finding its document
  (`recoverStuck`). One posting at a time per workshop (in-memory — the API is one process). A user tied to a point must
  be tied to the workshop (the sale and the transfer are made as that user).

## «Проводить накладные пекарей сразу» — notes post themselves during the day (built 27.11.2026)

Why (26.11.2026): halves of a cake delivered at 09:52 were not on the shop's books at 12:05 (notes were posted at
night), so the sale of a half «cut» a whole cake on paper (`makeForSale`); the evening count showed a false shortage of
halves and surplus of wholes, and cashiers were blamed. The cut-on-sale is NOT switched off (owner) — the books were
made to keep up. `baker/baker-auto-post.service.ts`, migration `20261216120000_baker_auto_post` (additive), spec
`baker/baker-auto-post.spec.ts` (ledger on, diagnostics clean). OFF by default; Производство → «Накладные пекарей» has
the switch + «Задержка, мин» (OWNER/ADMIN, `GET|PUT /baker/settings`, audited `bakerSettings.update`).
- `Organization.bakerAutoPostSince` (null = off; notes CREATED before it wait for «Провести день» as before) +
  `bakerAutoPostDelayMinutes` (10). A SENT delivery note is due when `BakerNote.contentChangedAt` (set on create and on
  every edit — NOT `updatedAt`, which trips and errors also move) is older than the delay.
- Posting one note = what «Провести день» does for it: `releaseShortage` (per product `bakerDayOutput(qty, 0, workshop
  stock)`, through `ProductionService.release`; a short product without a техкарта is a refusal), then
  `BakerDayService.postNote(actor, note, auto)` (same SENT → POSTING claim, plus «the note did not change since read»;
  the same per-workshop lock as «Провести день» via `tryLock`). So the night's formula needs no change: SENT notes are
  none, выпуск = холодильник − what the workshop holds.
- **Made as the organization's first active OWNER (else ADMIN)** — a baker may not make transfers or sales; the
  transfer's note ends «· автоматически (<пекарь>)», `postedByName` = «Автоматически», audit `bakerNote.autoPost` names
  the baker. A sale has no note field: the link is the note's document list.
- A refusal leaves the note SENT with `postError` + `autoPostFailedAt` (no second automatic attempt until the baker
  edits it; «Провести день» still takes it), the live notification becomes a WARNING «…не провелась: причина», and a
  Telegram line goes to linked BAKER_DAY_ROLES. Other notes go on.
- Runs: a 60 s timer (not under jest), at boot, and `kick()` on `/baker/day`, `/baker/trip`, `/baker/print-jobs/pending`
  (the door laptop asks every 4 s, so the free server stays awake while it is on).
- **Correcting a POSTED note** (only while the switch is on; the baker their own, day roles any; `PUT /baker/notes/:id`
  → `BakerAutoPostService.save`): the posted document is never edited — the difference becomes documents, each applied
  to the note's lines at once (`apply`), so the note always says what is really posted, also after a refused step.
  To a point: «−» a transfer point → workshop, «+» release of the shortage + a transfer. To a customer: «−» a
  `SaleReturn` on the note's own sales, newest first (restocked, the debt is cancelled first), «+» another sale on
  account at the price the line was posted at. `BakerNoteDocument` (every document of a note) and `BakerNoteRevision`
  (who, when, было → стало) — no `organizationId`, they cascade with the note. POSTED → POSTING → POSTED guards it;
  `recoverStuck` puts a stuck correction back to POSTED. Audited `bakerNote.correct`. Cancelling a posted note is still
  refused (correct it to what is true instead; at least one line must stay).
- The first live run was not watched from here: check the first day after the owner switches it on.
- **Wholes for halves** (note №17, 04.12.2026: wholes + halves in one note failed «Недостаточно «Медовый Карамельный 1»»):
  both «Провести день» and `releaseShortage` add `componentDemand` (`baker/component-demand.ts`) — what the planned
  output takes off the workshop's shelf as a stocked FINISHED_GOOD ingredient (a whole cut into halves, a plain
  croissant in a filled one) — to that component's wanted quantity. `BakerDayOutputLineDto.forRecipes` shows it
  («+ N в другие изделия»). Spec in `baker-auto-post.spec.ts`.

## «Выпуск без техкарты» — a note never stops for a missing техкарта (built 09.12.2026)

Owner: notes stood unposted for days because a product had no техкарта, and the shop's shelf did not match the books.
Now `RecipelessReleaseService` (`production/recipeless-release.service.ts`, migration `20261223120000_recipeless_releases`,
additive; spec in `baker/baker-auto-post.spec.ts`): `releaseShortage` (auto-post, corrections, «Продажа соседу»,
«Списание») and «Провести день» release such a product (own tracked FINISHED_GOOD only — anything else keeps the old
refusal) as a PRODUCTION_OUTPUT movement with NO batch at the workshop, stamped at today's cost (usually none), and
consume NO raw material; one `RecipelessRelease` row each (source = the note). Released FIRST, before the ordinary
release (it may be what halves are cut from). «Провести день» shows it as a warning, not a blocker.
- Production is internal to inventory (no event, no P&L, NO_GL_EFFECT in the ledger), so nothing is invented: sales of
  such goods carry no cost stamp, and once a техкарта exists the P&L values them at today's cost (the usual fallback).
- Производство → «Без техкарты (N)» (tab shown only while something is open; `?tab=recipeless`) lists open releases per
  product × workshop; «Списать сырьё за прошлые выпуски» (`RECIPELESS_SETTLE_ROLES` = OWNER/ADMIN, the owner's yes) =
  `POST /production/recipeless/settle` with the preview's `signature`: ONE set of PRODUCTION_CONSUMPTION movements
  (no batch) dated NOW at today's cost for the recipe expanded over the whole quantity, rows marked `settledAt`
  (locked FOR UPDATE — never twice); audited `production.recipelessRelease` / `production.recipelessSettle`. Until it
  is pressed the raw materials stay on the workshop's books. Nothing earlier is ever rewritten.

## «Продажа соседу» + «Остатки на точках» (built 29.11.2026)

- **«Продажа соседу»** (owner: the workshop in the yard sells to neighbours, some at the base price, some at the
  points' price, ALWAYS paid on the spot): `/baker` → «Продажа соседу» (`app/baker/neighbor.tsx`), `POST|GET
  /baker/neighbor-sales` (`NEIGHBOR_SALE_ROLES` = bakers + OWNER/ADMIN), `baker/neighbor-sales.service.ts`, spec
  `baker/neighbor-sales.spec.ts`. No new tables: what the workshop lacks is released first
  (`BakerAutoPostService.releaseShortage` as the org's owner, the same rule as a note), then an ORDINARY retail sale at
  the workshop is made AS THE BAKER (`SalesService.create`, no customer, paid in full; CASH → the workshop's own till
  account, created on first use; Kaspi → `PaymentMethod.TRANSFER` → `nonCashAccountFor`). Price = the product's base
  price or a STORE point's list (`priceLocationId`, through `priceListLocationId`; points sharing one list are one
  button «Цена точки»); a baker never types one. A resent request with the same `clientId` returns the same sale
  (in-memory, 30 min). The day's list = the workshop's sales without a customer (everyone's).
- **«Продажа брака −50%»** (owner, 29.12.2026: the bakers spoil bread and buy it themselves at half price): a `/baker`
  tile = the neighbours' screen with `defect` (`neighbor.tsx`), the same `POST /baker/neighbor-sales {defect: true}`. One
  price, half of the SHOP's (`baker/shop-prices.ts` `shopPrices`, sent to the phone in `GET /baker/salary/info`; `DEFECT_SALE_PERCENT`, the
  till's `markdownPrice`), nobody chooses it. No new tables: an ordinary retail sale at the workshop with `fullUnitPrice`
  on every line, so the P&L shows the half as a discount and Отчёты count it as a markdown; that is also how it is
  told from a neighbour's sale (`NeighborSaleDto.defect`, its own day list and `BakerHistoryKind.DEFECT`).
- **«Списание» from `/baker`** (owner, 30.11.2026; `app/baker/write-off.tsx`, `baker/baker-write-offs.service.ts`,
  `GET|POST /baker/write-offs`, `BAKER_WRITE_OFF_ROLES` = NEIGHBOR_SALE_ROLES, spec `baker/baker-write-offs.spec.ts`): the
  baker picks catalog finished goods + a reason (`BAKER_WRITE_OFF_REASONS`: Брак / Просрочка / Повреждено / Дегустация /
  Другое — «Другое» needs a comment). What the workshop's books lack is released first (`releaseShortage` as the owner),
  then an ORDINARY `InventoryService.applyBatch(baker, "write-off")` at the workshop (reason «С телефона пекаря[: comment]»).
  No new tables; the day's list groups the workshop's manual write-offs by author / reason / time. `clientId` dedup in memory.
  Since 03.12.2026 (owner) «Списание» offers EVERY own stocked product (raw materials, semi-finished, packaging, finished;
  `GET /baker/write-offs/products` with «в цехе N» from the workshop's books): only FINISHED_GOOD lines are released first,
  anything else is a strict write-off (refused above the books). «Под зарплату» keeps the bakers' catalog only.
  **Semi-finished products in «Списание»** (owner, 16.12.2026; all 36 in production have no stock of their own): an
  untracked SEMI_FINISHED with an active техкарта is offered too (`BakerWriteOffProductDto.fromRecipe`, «Полуфабрикат ·
  спишется сырьё по техкарте») and written off as the STOCKED things its техкарта takes for that quantity (`expandRecipe`,
  water-like untracked items left out) — one ordinary write-off at the workshop, reason «С телефона пекаря: Полуфабрикат:
  Крем 3 кг[ · comment]». Those raw materials WERE used, so like production consumption they may go below zero while
  «Уход в минус» is on (`applyBatch(…, {allowNegative: true})` → `allowsNegativeStock`; every other write-off stays
  strict). Mixed with other goods = two documents, each deduped by `clientId` on its own. Spec in `baker-write-offs.spec.ts`.
- **«История» on `/baker`** (owner, 29.12.2026: the bakers kept asking HIM to look up yesterday — «пробивали ли соседям,
  под зарплату»): a bar on the home screen and a button on «Продажа соседу» (`app/baker/history.tsx`, laid over the sale, so
  what is typed stays). `GET /baker/history?from&to&sourceLocationId` (`baker/baker-history.service.ts`, BAKER_NOTE_ROLES, ≤ 31
  days, spec `baker-history.spec.ts`), read-only: notes, neighbours' sales, «Под зарплату», write-offs, intakes, «Достать в
  цех», the fridge sheet. Сегодня / Вчера / Неделя + ‹ date ›, search by product / name / recipient, chips by kind.
  **Everyone's entries of the workshop with their author** (a baker's own alone cannot answer «did anybody enter it?») — so
  «Сегодня продано соседям», the write-off and «Под зарплату» lists on the phone show everyone's too; a note is still shared
  and an intake's photos opened only by its author and the day roles; an operator gets no neighbours' takings / salary /
  write-offs. Home tiles say «Сегодня: N». The per-person «Под зарплату» report stays closed to bakers. His words the same day:
  he expects me to PROPOSE ideas for efficiency myself, not only do what he names.
- **«Под зарплату»** (owner, 30.11.2026: bakers take goods against their salary): `WriteOffReason.SALARY` (migration
  `20261220120000_write_off_salary`, enum value only; also in `MANUAL_WRITE_OFF_REASONS`), a `/baker` button «Под
  зарплату» = the same write-off screen with `salary` (no reason chips; «Кто взял» = the employee's name typed into the
  comment, required — employees are not in the program yet; the next step the owner named is picking the employee and
  their salary). The day list shows it apart with Σ qty × base price (`BakerWriteOffDto.total`). In the books it is an
  ordinary write-off at cost (a loss line «Под зарплату»), nothing is deducted from any salary yet.
  **Improved 20.12.2026 (owner's yes; employees are still not in the program):** the name must be FIRST NAME + SURNAME
  (shared `normalizeSalaryName`: ≥ 2 words, spaces collapsed, each word capitalised — so one person is one spelling);
  the phone offers names used in the last 180 days (`GET /baker/salary/info` → `names`). Goods are
  counted at the product's BASE price (`Product.price`; owner, 30.12.2026 — from 20.12 to 30.12 it was the shop's price,
  those rows keep it), stamped per row as `StockMovement.salaryPrice` (migration `20261226120000_salary_price`,
  additive, null on every other row; old rows read the base price) — a later price change never alters what was taken.
  Report Производство → «Под зарплату» (`components/salary-takes-tab.tsx`, `GET /baker/salary/report?from&to` Almaty
  days ≤ 366, `SALARY_REPORT_ROLES` = BAKER_DAY_ROLES + ACCOUNTANT): per person a total, a click shows what and when,
  Excel/PDF. Accounting UNCHANGED (variant А: a write-off at cost). The phone's «Списание» / «Под зарплату» list has «‹ дата ›» (owner, 23.12.2026; `GET /baker/write-offs?day=`): everyone's entries with their author since 29.12.2026; read only. Offered for later, NOT built: variant Б — a sale to
  the employee on account closed against salary, once employees are entered in Персонал.
- **«Низкие остатки» on `/baker`** (owner, 01.12.2026; `app/baker/low-stock.tsx`, `baker/baker-low-stock.service.ts`,
  `GET /baker/low-stock`, `BAKER_LOW_STOCK_ROLES`, spec `baker/baker-low-stock.spec.ts`): everything at the workshop
  (the warehouse is the same place) with `isStockLow` — raw materials first; a home row turns amber with «Заканчивается:
  N». Web Push to the bakers' phones (the staff push infra left from the trips; «Включить уведомления» is on that
  screen): ONE notice per baker listing the products that are newly low, once per product per Almaty day (cron every
  30 min + a throttled kick when the list is opened — the free server sleeps); sent keys `bakerLow:{productId}:{day}`
  are kept in `telegram_notification_logs` (user + key), marked only when a phone took the push. A tap opens
  `/baker?low=1`. Nothing shows until products have a «Минимальный остаток» (0 = never alert). The first real push to
  a baker's phone is still to be seen.
- **`/baker` home layout** (owner's yes, 01.12.2026, after «оцени интерфейс»): the seven full-width rows became a 2-column
  grid of compact tiles (`Tile` in `baker-app.tsx`: small icon beside a title, no subtitle — only the fridge shows
  «Позиций: N») + one full-width «Низкие остатки» bar with a count badge, so the day's notes are on the first screen.
- The bakers' «Приход от поставщика» offers Kaspi, the participants' personal accounts and «В долг» = a debt to the
  SUPPLIER (owner, 12.12.2026; it was removed 30.11.2026 and is back). The «Freedom (личный)» account is hidden from
  the bakers (`BAKER_HIDDEN_PERSONAL` in `baker-notes.service.ts`) — it stays in Финансы.
- **«Остатки на точках» / Склад → «Пересчёты»**: `GET /count/report?date=` (`SHELF_COUNT_REPORT_ROLES` =
  RECONCILIATION_ROLES + ASSISTANT + PRODUCTION_MANAGER + PRODUCTION_STAFF): every STORE point's phone count of a day —
  sent ones with their counted quantities only (blind, like the phones); shown in-stock first (by category), then one «Нет на полке · N» block (owner, 30.11.2026; `inStockFirst`, also the picture), «ещё считают» / «ещё не присылали» otherwise.
  One component `components/shelf-count-report.tsx` (phone variant on `/baker`, Excel/PDF on Склад), pictures for
  WhatsApp drawn by `lib/count-image.ts` and sent through `WaybillShareModal make=…`. No Telegram message (owner chose
  the app and the program).
- **«Морозильник» + «Сейчас в холодильнике»** (owner, 16.12.2026: the confectioner freezes many cakes before New Year
  in a freezer that stands apart, and wants to see the total at any time; and «the fridge disappears the next day» — the
  FRIDGE sheet belongs to its evening, what is left is the workshop's stock). No new tables: the freezer is an ordinary
  WAREHOUSE point the owner creates in Сеть точек (Помощник cannot — LOCATION_MANAGE_ROLES). `recipients()` now offers
  active WAREHOUSE points too (`BakerRecipientDto.storage`, group «Склады» with a snowflake), so a note to the freezer is
  a transfer like a note to a shop (auto-post bakes what the workshop lacks, then moves it). `GET /baker/stock
  ?sourceLocationId&locationId` (`BakerLowStockService.onHand`, BAKER_LOW_STOCK_ROLES): own tracked finished goods above
  zero at the workshop or at a WAREHOUSE, by category, `pieces` = Σ PCS. Home bars «Сейчас в холодильнике · N шт» and one
  per storage point («ещё проводится: N шт» = today's own unposted notes to it). `StockView` in `app/baker/stock-view.tsx`.
  **«Достать в цех»** (owner's yes, 16.12.2026): a button on a storage point's view → `StorageTake` (per product «есть N»,
  a typed quantity or «Все») → `POST /baker/storage-take` (`baker/baker-storage.service.ts`, BAKER_LOW_STOCK_ROLES): an
  ordinary transfer storage → workshop made as the org's owner (`BakerAutoPostService.actor`, a baker may not transfer),
  note «Достали из «…» · <пекарь>», audited `bakerStorage.take`, strict (never above the storage's books), `clientId`
  dedup in memory. So a note to a shop afterwards finds the cakes on the workshop's books and bakes nothing again (spec
  in `baker-auto-post.spec.ts`, ledger diagnostics clean). Taking out MUST come before the shop's note — otherwise the
  cakes are baked a second time on paper.

## «Вопросы» — the bakers answer like a test (built 02.01.2027)

Another session («Помощник», entering suppliers' papers) used to make pictures with questions that the owner carried to the confectioners by
hand. Now a question comes to `/baker`: photo with red lettered frames, answers to tap, «Не знаю», «Свой ответ»; one on the screen, the next
comes by itself; a red card «Нужен ваш ответ» on top of the home screen while anything waits. `apps/api/src/baker/baker-questions.*`, shared
`baker-questions.ts`, migration `20270102120000_baker_questions` (additive), spec `baker/baker-questions.spec.ts`; screens
`app/baker/questions.tsx`, `components/question-photo.tsx`, Производство → «Вопросы» (`components/baker-questions-tab.tsx`, read / close / cancel).
- **It moves nothing** and no report reads it. DRAFT (photos travel one per request) → `POST /baker/questions/open {ids}` (the lot at once = one
  push per person) → ANSWERED (may be changed) → CLOSED with a line shown to who answered, or `reask` (back to OPEN, the earlier answer kept).
  `close` carries the `answeredAt` that was read: an answer changed since is refused.
- Put by `BAKER_QUESTION_ASK_ROLES`, in practice only through `tools/baker-questions.js` (procedure in `docs/ASSISTANT.md`); there is no form for
  it in the program. «Помощник» can never answer. `assigneeIds` empty = everybody in the workshop, one answer is enough.
- Frames are DATA (shares of the photo), not painted on it: sharp when enlarged. Removed by clean start; photos are in backups.
- The owner gets ONE Telegram line when nothing is left unanswered.

## «Выдача накладных» — the door laptop (built 25.11.2026)

The laptop at Тәуелсіздік (next to the till's monoblock) has a printer; drivers collect goods and накладные there.
`Role.DISPATCHER` «Выдача накладных» (migration `20261211120000_dispatcher_role`, enum value only): ONE shared login
for that laptop (owner chose one login over one per person — the screen only prints), tied to its point like any
non-org-wide role, but it reads the WORKSHOP's day (`BakerNotesService.pickedByPoint` lets it pick a workshop).
Screen `/dispatch` (outside `(app)`; `homeFor` → `/dispatch`, the `(app)` layout sends it there) = `BakerDayTab
printOnly`: the day's notes, print (one / ticked / all, «Несколько на листе»), «Отправить в WhatsApp» — no «Провести
день», no «Новая накладная», no edit/cancel. Server: `BAKER_PRINT_ROLES` = day roles + DISPATCHER read every note
(`readsAll`), `canEdit` is always false for it, only `GET /baker/day` and `GET /baker/notes/:id` admit it, and
`ROLE_API_SCOPE` keeps it to `/auth`, `/baker/day`, `/baker/notes`. Out of revenue views and the staff Telegram bot.
Only the bakers' notes (owner's choice); sales typed by hand in «Продажи» are not on it.
**«Прайс-лист»** tab on `/dispatch` (owner, 08.12.2026: drinks and water with their prices on paper):
`GET /baker/price-list?locationId=` (BAKER_PRINT_ROLES, in the DISPATCHER scope; `baker/price-list.service.ts`, reads
only) = active own finished goods (consignment only at its own point) with the point's prices through
`priceListLocationId`, grouped by category; default point = the login's own shop. `components/price-list-panel.tsx`:
tick groups (default: names matching напит/вод/сок/чай/кофе/лимонад), untick single products, remembered in
localStorage `price_list_pick`; print = `lib/price-list-print.ts` (A4, the накладные's quiet look, Forum headings,
dotted leaders, «за кг» for non-piece units, two columns past ~34 lines). The owner then said what he really wanted (same day): **ценники for the shop
window**, cut with scissors — so the tab is «Ценники» and its main button prints `priceTagsHtml` (equal cards in a
grid with dashed cut lines, every card 3:2 on A4 PORTRAIT — 32 = 4×8 of 4.85 × 3.2 cm (default) or 18 = 3×6 of 6.4 × 4.3 cm (owner: 3:2, «книжным», 14 × 9.4 cm landscape cards were «в три раза» too big), localStorage `price_tags_per_sheet`; a card = small «Ar-Amir»,
the name, a big price, «за кг» when not a piece); the list print stays as «Списком». **«Бланки»** tab (owner, 09.12.2026): ready paper forms as static pages in `apps/web/public/print/` listed in `PRINT_FORMS` (`app/dispatch/page.tsx`), «Открыть» / «Печать»; first = `grease-trap.html` (регламент очистки жироуловителя + график двух посудниц на 30 дней + журнал на 30 пустых строк, 3 A4 sheets). Second = `egg-tag.html` (owner, 10.12.2026): «Домашние яйца» tag, 1 шт — 100 ₸ big + «10 шт за 1 000 ₸» small, 3 per portrait A4 (14 × 9.3 cm, about twice an ordinary tag); prices are written in the file. A new form = a new HTML file + one line in the list. Open it in a second browser
(or Chrome profile) beside the till so the two logins do not replace each other. Specs: `baker-notes.spec.ts`,
`role-scope.spec.ts`.

## «На ноутбук выдачи» — print on the door laptop from a phone (built 26.11.2026)

**SWITCHED OFF on the screen (owner, 02.12.2026: «мы не пользуемся»).** The door laptop asked every 4 s around the
clock, which kept the free Neon database awake (compute hours ran out by the 22nd). `/dispatch` no longer mounts
`RemotePrintAgent` and «Накладные пекарей» has no «на ноутбук» buttons; `components/remote-print.tsx`, the routes and
the `print_jobs` table stay. To bring it back on a fresh request: put both back AND make the agent rest outside working
hours. Any auto-refresh must ask only while `document.visibilityState === "visible"`.

The owner's iPhone/iPad cannot print to a USB printer on the laptop (no AirPrint). So the PROGRAM carries the request:
Производство → «Накладные пекарей» → «Все на ноутбук выдачи» / «На ноутбук выдачи (N)» (also in an opened note) →
`POST /baker/print-jobs {noteIds, pack}` (BAKER_PRINT_ROLES) → a `PrintJob` row (migration `20261212120000_print_jobs`,
additive; plain `organizationId`, `noteIds String[]`, `claimedAt`; removed by clean start, left out of backups). The
door laptop's `/dispatch` screen — only under the DISPATCHER login (`RemotePrintAgent`, `components/remote-print.tsx`) —
asks `GET /baker/print-jobs/pending` every 4 s (Role.DISPATCHER only, so an owner's /dispatch never takes a job), claims
each job with one conditional UPDATE (`POST …/:id/claim`, two laptops never print twice) and prints it in a hidden
iframe (`printWaybillsInFrame` — a timer may not open a window). Jobs older than `PRINT_JOB_TTL_MINUTES` (2 h) are never
printed. The sender's screen follows `GET /baker/print-jobs/:id` («печатается…» / «напечатал … (время)» / «не на связи»
from the in-memory `laptopSeenAt`). SILENT printing needs the laptop's browser started with `--kiosk-printing` (plus
`--disable-background-timer-throttling --disable-renderer-backgrounding --disable-backgrounding-occluded-windows` so a
minimised window keeps asking) and its own `--user-data-dir` (a Chrome already running ignores flags; also keeps the
till's login apart); prints go to Windows' default printer. Without the flag the print dialog appears. Spec in
`baker-notes.spec.ts`.

## «Рейс готов» — REMOVED (30.11.2026)

Built 27.11.2026 (each baker pressed «Рейс готов», the notes printed on the door laptop once all had pressed) and
removed on the owner's word: the bakers send all day, the confectioners only twice, and they had to phone each other
to press. Printing is by hand again (the confectioners print themselves). Gone: `baker-trips.service.ts` + spec,
`/baker/trip*` routes, `app/baker/trip.tsx`, the `TripPanel` on «Накладные пекарей». Left untouched (no destructive
migration): tables `baker_trips` / `baker_trip_confirmations`, `BakerNote.tripId`, shared trip types, and the staff push
infra (`StaffPushService`, `/baker/push/*`, `public/baker/sw.js`) — nothing calls them now. Don't bring trips back
without a fresh request.

## Print marks on the bakers' notes (built 26.11.2026)

Owner: «понимать что уже распечатано что еще нет». `BakerNotePrint` (migration `20261213120000_baker_note_prints`,
additive; cascade with the note; removed by clean start): one row per print — a press of «Печать» on a screen
(`POST /baker/notes/print-marks`, BAKER_PRINT_ROLES, sent right after the print window opens; a cancelled dialog still
counts) or the door laptop claiming a request (`PrintJobsService.claim` → `markPrinted(…, remote)`). `contentKey` =
recipient + lines as printed (`noteContentKey`); `BakerNoteDto.printedAt / printedByName / printCount /
changedSincePrint` (a later edit by the baker → «Изменена после печати»; posting the day does NOT count as a change).
`BakerDayTab`: column «Печать» (`PrintMark`: «Не печаталась» rose / «Напечатана 10:42» sky / «Изменена после печати»
amber), a coloured left edge per row, «Печать новых (N)» and «Новые на ноутбук (N)» (new = never printed or changed
since). The laptop's agent fires `NOTES_PRINTED_EVENT` so the list refreshes at once. Moves nothing.
**Search** (owner, 26.11.2026, OWNER/ADMIN only, not on /dispatch): a field above the list filters the day's notes —
every typed word in the recipient or the number, «ё» = «е» (`matchesNote`; NOT products — a product named «Керемет» matched every note carrying it); the print / laptop / select-all
buttons then act on the found ones («Печать найденных (N)», «Найденные на ноутбук (N)»), plus «Найденные в WhatsApp
(N)» — one tap on a phone, where the table's header (select-all) is hidden. The search is within the chosen day.

## One look for every накладная — picture for WhatsApp + print (built 25.11.2026)

`lib/waybill.ts` (`Waybill` = brand, number, date and time, recipient, lines, total, paid / debt;
NO person's name and NO signature lines — owner, 25.11.2026: neither «Сдал» nor «Принял») is the ONE description of a накладная, made by `bakerNoteWaybill(note)` or `saleWaybill(sale, units)` (a
sale's lines carry no unit — `lib/sale-waybills.ts` reads the products' units once, archived ones too). Two forms of it:
- **The look is deliberately quiet** (owner, 25.11.2026, after a first version with a filled recipient block, large
  bold type and heavy rules: «не такими большими и жирными… минимализма и эстетики»): regular weights, semibold only for
  the brand and the total; hairlines instead of frames; small grey captions; no № column. Don't make it louder. The ONE
  accent (owner, same day): the recipient's name in **Forum** (the owner picked it from eight; Cormorant Garamond was
  rejected, Tenor Sans has no ӘҒҚҢӨҰҮҺ) on a soft warm rounded ground. The face is served from `public/fonts/Forum-*`
  (`WAYBILL_DISPLAY_FACES`): loaded with `FontFace` before a picture is drawn, and the print window gets `@font-face` with
  the page's origin and prints via `printWhenReady` (waits ≤ 2.5 s for the face).
- **Header** (owner, 25.11.2026): «Накладная № N» + date on the left, «Ar-Amir» on the right; no «Отгружено с» (the
  number stays: it is how a point and the operator name one накладная).
- **Print** `waybillsPrintHtml(list, pack)` / `printWaybills`: A4, 15 mm margins, full width — header, the
  «Получатель» block between two hairlines (for an own point «Перемещение на точку»), table № / Товар / Кол-во / Ед. / Цена / Сумма, «Итого: N
  позиций, M шт — сумма», «Оплачено» / «Остаток долга» for a sale to a customer; no signature lines. `pack` = «Несколько на
  листе»: the BROWSER places them (`break-inside: avoid` on each, a dashed «✂» line under each) — three one-line ones fit
  on A4 at 100 %, five at 70 %. NO script that measures and forces page breaks (the first version had one: it fixed two
  per sheet and the print dialog's «Масштаб» could not change it — operator, 25.11.2026). Preference in localStorage
  `baker_print_pack`. It replaced `baker-note-print.ts` and the sale card's `window.print()`.
- **Picture** `lib/waybill-image.ts` `renderWaybillPng`: drawn on a canvas by hand (1080 wide × 2, white; less sharp only
  when a very long one would exceed a phone's canvas limit). NOT html→svg→canvas (Safari on an iPad taints / refuses it)
  and no library. The two renderers share only the data and the wording helpers — change the look in BOTH.
- `components/waybill-share-modal.tsx` «Отправить в WhatsApp»: prepares the pictures first, THEN the person presses
  «Поделиться» (Web Share with every file at once; the press must be fresh — loading a list of sales first would lose the
  browser's permission to open the menu) or «Скачать» (one PNG, several = a zip by `fflate`). The program never posts into
  a chat itself: the person picks WhatsApp and the chat in the system menu.
- **Earlier days on `/baker`** (owner, 28.11.2026: the bakers could not open yesterday's notes): «‹ date ›» above the list (`GET /baker/day?day=`, a baker sees their own); a past day's note opens READ-ONLY (`editable`/`correctable` forced false on the phone) — view and share only.
- The bakers share their own notes too (owner, 27.11.2026): on `/baker` a send button beside every note of the day,
  «Отправить в WhatsApp» in an opened note and «Поделиться» in the green message right after sending — the same
  `WaybillShareModal` (share or download), one note at a time.
- Where: Производство → «Накладные пекарей» (ticked notes, and in an opened note), the sale card («Печать накладной» for
  any sale, «Отправить в WhatsApp» for a wholesale one), Продажи list — a checkbox in the «Время» cell of wholesale sales →
  «Отправить в WhatsApp» / «Печать». Never on a накладная: cost, gross profit, margin, markup, staff notes.

## «Приход от поставщика» — photos of suppliers' накладные from the bakers' phones (built 25.11.2026)

The bakers used to send photos of suppliers' накладные to WhatsApp and «Помощник» typed the receipt in from them. Now
`/baker` has «Приход от поставщика» (`app/baker/intake.tsx`): camera or gallery, several pages, «Куда привезли» (the
workshop or a STORE point), «Как оплатили» (`SupplierIntakePayment` CASH / KASPI / BCC / CREDIT), optional supplier
(free text) and the paper's total. `baker/supplier-intakes.service.ts`, routes under `/baker/intakes`, shared `baker.ts`,
migration `20261209120000_supplier_intakes` (additive: `SupplierIntake`, `SupplierIntakePhoto`,
`Organization.supplierIntakeSequence`). Spec `baker/supplier-intakes.spec.ts`. Rules that are easy to break:

- **An intake is a DRAFT and stays one**: it moves no stock, money or supplier debt, and nothing reads it. There is NO
  posting logic here on purpose — the goods are entered with the ordinary приёмка / заказ поставщику, then the intake is
  marked `POST …/:id/resolve` POSTED (a `purchaseOrderId` and/or a line of text, stored as `documentLabel`) or REJECTED
  (reason ≥ 3 chars, shown to the baker). Once, by a conditional UPDATE. `BAKER_DAY_ROLES` mark and see everyone's
  (ASSISTANT among them — `GET /baker/intakes?pending=true` is its queue); a baker sees only their own and marks nothing.
- **Photos**: shrunk in the browser (`lib/intake-photo.ts`, ≤ 1600 px JPEG, stepping down until the data URL is under
  `SUPPLIER_INTAKE_PHOTO_MAX_CHARS` — the API's JSON limit is 1 MB), sent ONE per request, kept in the database as
  base64 (no file storage), ≤ 8 per intake. Status UPLOADING (only its author sees it, in no list) → `send` → SENT; a
  failed upload is continued by pressing «Отправить» again, never duplicated. The picture is served ONLY with a login
  (`GET /baker/intakes/:id/photos/:photoId`; the web shows it through `components/authed-image.tsx`, fetch → blob) — a
  supplier's paper is not public the way a product photo is. They take database space (~0.2–0.4 MB each): on Neon's free
  0.5 GB that is months, not years — no automatic deletion was built (the owner was told).
- Baker: «Мои приходы» (the latest 3 under the day's notes + «Все мои приходы» = EVERY date, grouped by day, pages of
  `SUPPLIER_INTAKE_MINE_PAGE` via `GET /baker/intakes/mine?before=<number>`; owner, 07.12.2026) — a tap opens `IntakeView`
  (status, reason / document, where, how paid, the photos, full screen on a tap). «Отправить фото в WhatsApp» (all photos)
  and «Отправить» on a photo opened full screen hand the ORIGINAL photos (fetched with the login) to `WaybillShareModal
  make=…` — the file keeps its own type (JPEG).
- **«Мои приходы» on the baker's home** (owner, 15.12.2026: the bakers kept asking him whether a photo they sent was in
  the books): a full-width bar under the tiles with «Ждут: N» (`GET /baker/intakes/mine?status=waiting`), opening the
  list by day with filters Все / Ждут / В базе / Отклонены (`mine(user, before, filter)`). Statuses read in the baker's
  words: «Ждёт проведения» / «Занесён в базу» / «Отклонён». A posted intake shows «Что занесли» = its purchase order's
  delivered lines and total (`GET /baker/intakes/:id/document` → `{document}`, own intake only; null without an order)
  and warns when the baker's typed total differs. Read-only. A design refresh of `/baker` (Notion/Linear-like looks) was
  tried the same week and dropped by the owner — the look is unchanged.
- Operator: Производство → «Приходы» (`components/supplier-intakes-tab.tsx`): a day or «Все непроведённые», photos
  enlarge on click (arrows / Escape), «Отметить „Проведён“» / «Отклонить». A waiting intake = a live notification
  (`NotificationType.SUPPLIER_INTAKE`) and a Telegram line «Приход от <пекарь>: N фото, <куда>, <оплата>».
- Removed by clean start (with its photos). Audited `supplierIntake.send` / `supplierIntake.resolve`.

## Actual raw material in production + «Отклонения» (built)

«Завершить» shows the norm per ingredient (`GET /production/batches/:id/norm`: the recipe expanded to stocked items,
per ONE unit of what the batch consumes for — the output, or the plan for a stocked semi-finished product) with a «Факт»
field; only lines that differ are sent (`CompleteBatchDto.consumption`, absent = norm, so the Telegram bot and old
clients are unchanged). The product's cost stays the NORM (D1): consumption rows are the norm as before; above it a
`WRITE_OFF` with `WriteOffReason.PRODUCTION_OVERUSE` (migration `20261110130000`, system-only — `MANUAL_WRITE_OFF_REASONS`
is what pickers offer), below it an `ADJUSTMENT` (+) «Экономия сырья», both with `batchId` and the same cost stamp, posted
via `postLedgerSources` (inventory loss / gain; the PRODUCTION event stays raw → finished at the norm). The shelf loses
exactly the actual. Производство → «Отклонения» (`GET /production/batches/deviations`) reads it back from the batch's
movements: per ingredient and per batch, norm / fact / deviation / ₸, Excel. Производство → «Выпуск»
(`GET /production/batches/output`, `…/unit-cost-trend?productId&months`): completed batches per product × point —
quantity, ingredient cost (`ProductionBatchCost` INGREDIENT, i.e. the norm) and unit cost; a row opens that product's
unit cost by Almaty month (12, zero-filled, recharts line). The financiers' acceptance example (ТЗ §9.3) runs as
`finance/acceptance-example.spec.ts` (450 average → 225 a unit → receivable → paid → ОПиУ/ДДС/баланс agree, GL clean).

**Брутто / потери / нетто, версии техкарты, требование-накладная (ТЗ §4) — built** (migration
`20261115120000_recipe_versions_requisitions`, additive):
- `RecipeItem.quantity` is БРУТТО (stock and cost stay on it — no money change); `RecipeItem.lossPercent` (nullable)
  gives НЕТТО = брутто × (1 − %/100) (shared `recipeNetQuantity`), shown on the card, the form and the PDF only.
- `RecipeVersion` (append-only by trigger): the composition (yield, recipe loss, lines as JSON with names) written on
  create and on every save that changes yield / recipe loss / lines (a note edit is not a version). `validFrom` = the
  save moment — never a chosen past date (history is never recomputed); the migration wrote v1 of every recipe with
  `validFrom = updatedAt`. A completed batch gets `recipeVersionId` (the latest version at completion), shown as «по
  версии техкарты N». Batches keep their own cost stamps, so «old documents by their version» needed nothing else.
- «Требование-накладная» (Производство → «Требования», `production/requisitions.service.ts`,
  `/production/requisitions`, MATERIAL_REQUISITION_CREATE/POST_ROLES): склад → цех, план на дату; the need = each
  PLANNED/IN_PROGRESS task of that day at the workshop × the norm through `expandRecipe` (tracked items only), tasks can
  be unticked, lines edited/added. DRAFT (editable, deletable) → POSTED (trigger: never changed again): a TRANSFER_OUT /
  TRANSFER_IN pair per line with `StockMovement.materialRequisitionId`, same cost stamp on both legs (like a route
  delivery) — no money, events or ledger. Numbered per organization; audited `materialRequisition.*`. Printable.
- «Сверка выдачи с нормой выпуска» (card under Производство → «Требования», `GET /production/requisitions/issue-report
  ?locationId&from&to`, Almaty days): per raw material at one workshop — issued by requisitions (TRANSFER_IN of kind
  REQUISITION), the norm of completed batches (PRODUCTION_CONSUMPTION), the actual (norm + PRODUCTION_OVERUSE − savings),
  and «сверх нормы» = issued − norm in quantity and ₸ (stamped costs). Read-only; Excel/PDF.

## ТЗ remainder (04.11.2026) — dashboard, ДДС filters, ОПиУ by points, balance inventory split, transfers, act of output, PO fields

- **Дашборд** (ТЗ §8.4): `GET /dashboard/finance?locationId` (FINANCE_VIEW_ROLES, `dashboard/dashboard-finance.service.ts`) —
  выручка / валовая прибыль / маржа today, last 7 days, calendar month (each straight from `getProfitAndLoss`), money on
  accounts (with a point: its own accounts + its non-cash account), receivables/payables from the debts reports, own
  finished goods on STORE shelves at cost and at the point's price, top-5 of the month. Point filter on the page;
  `/dashboard/summary` takes `locationId` too. Other roles keep the revenue-only cards.
- **ДДС by point / account / direction** (ТЗ §6.3): `locationId` / `accountId` / `direction` on every `/finance/cash-flow*` endpoint.
  `events/cash-scope.ts` filters CASH LEGS: an account keeps only its legs (a transfer stays as its internal movement, so
  closing = the account's balance and it reconciles); a point keeps movements whose document (sale, return, expense,
  supplier order) is at that point, else whose account is tied to it — no reconciliation for a point (shared accounts).
  A scoped request is always live (the frozen snapshot is the network's).
  A direction keeps only movements whose document has one (`cashScopeIndex`: sale / its return by `businessDirectionOf`,
  an expense by its `direction`, a customer payment with no sale = wholesale, a correction follows what it corrects);
  common expenses, suppliers, transfers and opening balances have none — no reconciliation for a direction.
- **ОПиУ по точкам** (ТЗ §8.2): `GET /finance/pnl/locations` → one `getProfitAndLoss(…, locationId, { ownExpensesOnly })`
  per active point + the network total; whatever no point has (expenses with no point, depreciation, cost correction)
  is ONE column «Не отнесено к точкам», so the columns add up to «Итого» (spec). The ordinary single-point P&L still
  includes company-wide expenses (unchanged). Card `location-pnl-card.tsx` under the ladder when no point is filtered.
- **Баланс**: «Запасы» carries `breakdown` (сырьё на складе / незавершённое производство = сырьё в цехе, i.e. at a
  BAKERY_PRODUCTION point / готовая продукция) — `BalanceService.inventoryAt`, each product valued exactly as before and
  shared by where its quantity lies, so the total never changes (presentation only).
- **Склад → «Перемещение»** (ТЗ §3.3): the SAME document as the требование-накладная, `MaterialRequisition.kind = TRANSFER`
  (migration `20261116120000`, numbering per kind), `POST /inventory/transfers` (INVENTORY_MANAGE_ROLES) creates and posts
  at once (a failed post deletes the draft); finished goods allowed; reason «Перемещение №n»; audited `stockTransfer.*`.
- **Выпуск**: `CompleteBatchDto.outputLocationId` puts the output straight into another point (PRODUCTION_OUTPUT movement
  there, reason «… → точка»); everything else about the batch stays at its own point. «Акт выпуска»
  (`GET /production/batches/:id/document`, link on a completed batch): per ingredient norm / fact / stamped price / sum /
  deviation, batch cost (the norm, D1) and unit cost, «Прочее» = untracked ingredients; printable.
- **«Приход / заказ»** (Закупки, `new-purchase-order-modal.tsx`): the window opens on «Товар привезли» — the order is
  created and received in ONE step (`createOrder` then `receiveOrder` with no line changes, «Оплачено сразу» optional;
  a failed receipt keeps the created order and a retry only receives it); «Заказать на будущее» = the order alone,
  received later with «Принять». Same two documents as ever — no new data. The owner found order-then-receive clumsy
  for goods that simply arrive.
- **Заказ поставщику** (migration `20261117120000`): `supplierDocNumber` + `note` (at creation or receipt);
  `receive({ payNow: { accountId } })` = «Оплачено сразу»: checked first (SUPPLIER_PAYMENT_ROLES, cutover on, account),
  then the receipt, then `recordPayment` of the balance due (note «Оплачено при приёмке»).

## ТЗ audit follow-ups (04.11.2026) — small items closed after the strict audit

- **ОПиУ by article**: `ProfitAndLossDto.operatingExpenseLines` / `otherResultLines` (`{label, amount}` per finance article,
  «Без статьи» for none; disposals of fixed assets as their own line) shown as sub rows in `pnl-ladder.tsx`. The P&L
  «Excel» is ONE workbook: ОПиУ + По товарам + По точкам + По направлениям (the two cards hand their sheet up via `onSheet`).
- **Closing a month** = `PERIOD_CLOSE_ROLES` (OWNER/ADMIN/ACCOUNTANT); reopening stays OWNER only.
- **Second audit (05.11.2026), the ТЗ read word by word**: Отчёты → Рентабельность takes `directionId` (sales filtered by
  `directionIdOfSale`) and shows «Доля в выручке»; Склад → ОСВ shows «Средняя цена» at the end (value ÷ quantity);
  Производство → «Выпуск» carries the point's default direction (column + filter, «Без направления»); the dashboard takes
  `directionId` — revenue / gross profit / margin from `getPnlByDirection`, top-5 from the direction's own lines; money,
  debts and the shelf stay per point; a bank line posted as an expense takes `locationId` / `directionId`
  (`PostBankLineInput`). The guide lists what is still different from the ТЗ (no direction field on purchase orders /
  transfers / «Новая операция», no read-only owner role, reopening a month is OWNER only, surplus nets inside
  «Потери по запасам», prices to 2 decimals).
- **Balance**: «Денежные средства» broken down by account (`cashByAccountAt`), expense payables by article.
  Articles marked «Оплата труда» (`FinanceCategory.payroll`, migration `20261120120000`, checkbox in the article form) show
  their unpaid confirmed expenses as `BalanceLine.PAYROLL_PAYABLES` «Задолженность по оплате труда» — presentation only
  (events/ledger keep them inside EXPENSE_PAYABLES; CONTROL compares the sum), live date only.
- Отчёты → Рентабельность «По группам товаров» (top-level category of the sale-time snapshot); Склад → ОСВ group filter.
- Sale card shows cost / gross profit / margin / markup for FINANCE_VIEW_ROLES (`SaleItemDto.unitCost`, the line stamp).
- X/Z reports and «Смены»: card takings «в т.ч. Kaspi QR» (`Sale.terminalMethod === "qr"`, `till-takings.ts`).
- `WriteOffReason.TASTING` «Дегустация» (manual reason; migration `20261118120000`).
- «Сверка дня»: lines carry today's `unitCost` (own goods); the summary adds `shortageCost`/`surplusCost` beside the price
  figures — information only, the result stays at the price.
- Инвентаризация: «Excel»/«PDF» = инвентаризационная опись (by book / fact / difference / cost / sum), not in a blind count.
- **Purchase orders have our own number** (`PurchaseOrder.number`, unique per org, nullable only for rows written straight
  to the DB by specs; `ProcurementService.withNextNumber`; migration `20261118130000` numbered existing orders by
  `orderedAt`). `GET /procurement/orders/:id`. «Новый заказ поставщику» has a «Сумма» per line: typing it sets the price
  = sum ÷ quantity to the тиын (prices are stored to 2 decimals).
- **Checks have our own number** (`Sale.number`, unique per org; `Organization.saleSequence` incremented INSIDE the sale's
  transaction in `SalesService.create`, so the org row is locked until commit — two tills never share a number; migration
  `20261119130000` numbered existing sales by `soldAt` — sales have no `createdAt` column, a first draft of the migration
  failed on exactly that). Printed on the till receipt «Чек № N», `GET /sales?number=` (Продажи → «№ чека»; the till's
  «История» treats digits in its search as a check number on any day). Clean start resets the counter to 0.
- `FinanceCategory.code` (optional, ≤ 20 chars, «Статьи ДДС» shows it before the name; empty string clears it).
- Склад → «Движения»: `StockMovementDto.document` names the source (check, return → its check, purchase order / supplier
  return → the order, production → «Акт выпуска», requisition/transfer №, stocktake, «Сверка дня»); sale, order and batch
  open in place.

## «Начать учёт с чистого листа» (clean start) — built, the owner presses it himself

Owner's decision (04.11.2026): the first two months were invented (stock received from nothing, sales rung up without
production, no expenses/payroll), so every figure was a lie. Настройки → «Начать учёт с чистого листа» (OWNER only,
`NotDemoGuard`, `apps/api/src/clean-start/`, `components/clean-start-card.tsx`): preview (`GET /clean-start/preview`,
writes nothing) → `POST /clean-start {confirmation: "ОЧИСТИТЬ"}`, refused without a backup download
(`dataExport.download` audit row) in the last 24 h. ONE transaction (timeout 5 min): `clean-start-plan.ts` deletes every
transactional table of the organization children-first (sales, returns, stock movements/levels, stocktakes, production,
requisitions, purchases, invoices, cash movements, expenses, bank statements, till shifts, reconciliations, fixed assets,
periods/snapshots/cost corrections, journal, routes, HR shifts/time) and resets cached figures
(cash account balances → 0, `Product.averageUnitCost` → null, `financeInitializedAt`/opening values/`ledgerStartsAt`/
`journalEntrySequence`); then checks every removed table is empty or rolls back; audited `organization.cleanStart`.
KEPT: products, prices, photos, categories, recipes + versions + stages, locations, users/PINs, customers, suppliers,
loyalty members/consents/birthdays, finance categories, accounts, bank rules, promotions, CRM, planning, audit log.
**The bonus programme and the CRM are NOT touched** (owner, 14.11.2026): `loyalty_points_entries` stay — the plan only
sets their `saleId` / `saleReturnId` to NULL before the checks go (migration `20261202120000`: the points trigger allows
exactly that one change, anything else is still refused). A detached EARN counts as «welcome already given», so the next
purchase is not a «first» one again. What cannot survive because it is READ from sales: levels' spend (the level is
held until `tierHeldUntil`, then recomputed), the CRM board «Кому написать», RFM/analytics, a member's purchase history.
**Every table with `organizationId` must be listed as removed or kept** — `clean-start.spec.ts` fails otherwise; a new
table needs a decision. Afterwards the opening stock goes in as Склад → «Приёмка» per point (raw materials first, WITH a
unit price — that sets the moving average and the card price; then finished goods at recipe cost), NOT as a stocktake: a
stocktake on zeroed stock books the whole shelf as a surplus = an inventory GAIN in the P&L, while a manual receipt is
balance-only (`INVENTORY_GAIN` event with no P&L leg). Then Финансы → «Запустить» freezes stock/debts as the opening position.
Verified on a full clone of the local database (cleared in ~130 ms, every page loads on the empty books).

## «Уход в минус» before the first stock count (built 05.11.2026)

For opening a new shop/workshop before anyone could count the stock. `Organization.allowNegativeStock` (migration
`20261122120000`, Склад → Остатки: «Разрешить уход в минус» / «Выключить», OWNER/ADMIN via `PUT /inventory/settings`,
audited `inventory.allowNegativeStock`): ONLY production consumption and till/«Новая продажа» skip the stock check
(`common/stock-guard.ts` `allowsNegativeStock` + `decrementStock`, which upserts a negative level); write-offs,
transfers, supplier returns etc. stay strict. Everything is written as usual (consumption at the norm and the current
cost). The first count is approved with «Начальные остатки» (`StocktakeService.approve(…, {opening: true})`, allowed only
while the switch is on): every difference — surplus AND shortage — becomes a signed RECEIPT «Начальный остаток
(инвентаризация)» (a shortage is the opening being smaller, not a loss of these days), `Stocktake.opening = true`,
skipped by the event projection, and — if Финансы → «Запустить» was already done — its value is ADDED to
`Organization.openingInventoryValue` (as if counted at the start); before the launch the launch values it from the
stock. With «Непосчитанные считать нулём» (`approve(…, {opening: true, uncountedAsZero: true})`, opening only, ticked by
default; «Начальные остатки» is ticked by default too while the switch is on) every line left blank is set to 0 (the
line's count is stored as 0), so a product nobody found on the shelf leaves its minus at zero (owner, 08.11.2026: the
first weeks were chaos — nothing received or transferred — and the count must clean it up without deleting history).
**Per-point exception** (owner, 11.11.2026, to check one shop's cashiers by the shelf): `Location.strictStock`
(migration `20261127120000`, «Запретить уход в минус на этой точке» in the point form, listed as «Кроме точек: …» in the
Склад → Остатки banner) — `allowsNegativeStock(tx, organizationId, locationId)` is the org switch AND NOT the point's
flag, so that point's till and production check stock as before. A shortage stays an ordinary adjustment. Intended order: «Запустить» on the first morning (cash counted),
switch on, work, count with «Начальные остатки», switch off. Launching LATER is also fine (the owner waits for the bank
question): `BalanceService` adds the cash of every event dated before go-live to «Денежные средства» and to opening
equity, so the days traded before «Запустить» are part of the opening position (spec: «launching finance after…»).
Spec `inventory/negative-stock.spec.ts`.

## One price list for several shops + no raw materials at a point of sale (built 06.11.2026)

- **«Цены: как на точке …»** (Склад → «Цены по точкам», `Location.priceSourceLocationId`, migration
  `20261123120000_location_price_source`, `GET|PUT /products/location-prices/:locationId/source`, PRODUCT_MANAGE_ROLES,
  audited `location.priceSource`): a point linked to another STORE charges that point's `ProductLocationPrice` rows.
  EVERY read of point prices goes through `common/price-source.ts` (`priceListLocationId` / `priceListLocationMap`):
  catalogue `effectivePrice` (the till), `assertTillPrices`, coupon pricing, the dashboard shelf at sale price. The
  follower's own prices stay stored and come back on unlinking; editing them while linked is refused; no chains (a
  source cannot follow, a point followed by others cannot follow). A new reader of point prices must use the helper.
- **The base price is edited on the same screen** (owner, 15.12.2026): «Базовая цена» on Склад → «Цены по точкам» is an
  input too (PRODUCT_MANAGE_ROLES, saved on blur/Enter through the ordinary `PATCH /products/:id {price}` — the same
  `Product.price` as Номенклатура, so every point without its own price and every wholesale customer without an agreed
  price follow it). Editable even while the point follows another point's list.
- Склад → Приёмка / Списание / Корректировка at a STORE point hide raw materials from the product picker unless that
  point already has some on its books (UI only — the server still accepts them, e.g. the Telegram bot).

## «Корректировка остатка» of a cash/bank account (built)

Финансы → Банк и касса → «Корректировка остатка» on each active account (`CASH_ADJUSTMENT_ROLES` = OWNER/ADMIN/ACCOUNTANT,
`components/cash-adjustment-modal.tsx`): type the counted balance → ONE `ADJUSTMENT` movement dated now for the difference
(`CashMovementsService.adjust`, row locked, nothing earlier changed, audited `cashAccount.adjust`). The difference needs a
fully classified article of the right kind; for a SHORTAGE `ownerWithdrawal: true` books it to «Изъятие собственника»
(found by name, else created EXPENSE / NOT_IN_PNL / FINANCING / OWNER_WITHDRAWAL — the bank import's preset), so years of
unrecorded выемки do not become a loss in the P&L. Built after a till's books showed 4.3 M ₸ that was not in the drawer.

## «Личные кошельки» — a participant pays with their own money (built 25.11.2026)

Raw materials are often paid for out of pocket by two participants (Амир, Гауһар) and the business pays them back
later, usually from Kaspi. `CashAccountType.PERSONAL` «Личные средства участника» (migration
`20261210120000_personal_accounts`, additive: two enum values + two columns on `supplier_intakes`), one account per
person, made in Финансы → Банк и касса → «Новый счёт». Spec `finance/personal-accounts.spec.ts` (ledger on, diagnostics
clean at every step). Rules that are easy to break:

- **It is a `CashAccount` and its movements are ordinary `CashMovement`s** — so every existing payment form (supplier
  payment, «Оплачено сразу», «Новый расход», invoice, fixed asset…) takes it with no change. But it is **never the
  business's money**: balance below zero = the business owes the participant, above zero = the participant holds the
  business's money. No point, never default, no opening balance; transfers and withdrawals from it skip the
  «недостаточно денег» guard. **Every sum over cash accounts must leave it out** (`type: { not: "PERSONAL" }` /
  shared `isPersonalAccount`): done in the balance sheet, ДДС reconciliation, both dashboards, planning, AI-центр,
  till shift targets, the consignment fallback account, ledger diagnostics. A new reader of account balances must too.
- **Events (`finance/events/cash-events.ts`), no plug:** a movement on a personal account is the same event its type
  gives, passed through `viaPersonalAccount`: the `CASH_AND_BANK` leg becomes `BalanceLine.PARTNER_PAYABLES`
  «Задолженность перед участниками» (liability, sign turned), and beside the payment's own cash leg (operating:
  «Оплата поставщику», the expense's article) stands a FINANCING leg of the opposite sign labelled
  `PARTNER_FUNDS_LABEL` «Средства участников (личные)» (`CashLeg.label`). The two net to zero, so the statement's
  closing is the business's accounts and I2 holds. A transfer with a personal account on one side is NOT an internal
  transfer: `partnerTransferEvent` (`FinancialEventType.PARTNER_SETTLEMENT`) — the business account's leg is FINANCING
  («Возврат средств участнику» / «Поступление средств от участника») against the liability. Nothing of this reaches
  the P&L: the expense itself is the business's expense once (its own accrual event), the payment and the repayment
  are not.
- **Ledger:** `SystemAccountKey.PARTNER_PAYABLES`; `decideEvent` skips cash legs on a PERSONAL account (they only place
  the payment in the statement). Creating a personal account adds the ledger account when the organization's system
  accounts already exist (`ensurePartnerLedgerAccount`). Diagnostics: `PARTNER_SUBLEDGER` (personal accounts = GL),
  `CASH_BANK_SUBLEDGER` without them. `proposeOpening` carries what was owed at the launch.
- **Balance sheet:** «Денежные средства» excludes them; the liability line (with a per-participant breakdown, shown
  whenever a personal account exists) comes from the accounts' own ledger, CONTROL compares it with the events. Debts
  that existed before «Запустить» enter the opening position (liability up, opening equity down).
- **Shown as a debt**: Банк и касса has its own block «Личные средства участников» («Должны: 87 000 ₸», «Вернуть
  деньги» = the transfer form prefilled), Финансы → Сводка and the main dashboard show «Должны: <имя>» cards
  (`PartnerDebtDto`, `partnerShortName` strips «(личные)»), the staff Telegram bot likewise.
- **Bakers:** `SupplierIntakePayment.PERSONAL` + `paymentAccountId` / `paymentAccountName`; the buttons come from
  `BakerCatalogDto.personalAccounts`, never from code; `SupplierIntakeDto.paymentLabel` is what every list shows.
- **«Помощник»:** `CASH_TRANSFER_ROLES` lets it reach `POST /finance/movements/transfer`, and the service refuses it
  any transfer that has no personal account on either side.
- Not built: entering a debt that already exists today (there is no opening balance; «Корректировка остатка» is not
  offered on a personal account in the UI) — needs the owner's word on what the other side is; a personal account in
  the bank import's suggestions (a line can still be posted by hand as «Перевод» to it).

## Phone layout + product photos (built)

**Phone (below `md`, 768 px) was redone on 11.11.2026** (owner: «всё большое и широкое, нужно крутить в стороны»). One
shared base, not a phone version of each page — keep it that way:
- `components/mobile-nav.tsx`: bottom bar = the first four of Дашборд / Продажи / Склад / Производство / Закупки /
  Финансы the role may open + «Меню» (not on the till). The menu (`Sidebar`) is a full-screen grid of tiles on a phone,
  a side drawer on a tablet. Topbar is 3rem high; its menu button shows on a phone only where there is no bottom bar.
- `components/mobile-enhancer.tsx` (in the `(app)` layout): marks every `<table>` `data-m="cards"` (one header row,
  ≤ 8 columns, no merged header cells) and gives each cell `data-label` = its column heading; `globals.css` then shows
  rows as cards (first cell = the title). Anything else is `data-m="wide"`: scrolls inside its own box, first column
  sticky. Put `data-wide` on a table to force that. Only attributes are added — never nodes (React owns the DOM).
- `globals.css` phone block: fields are 16px (below that iOS zooms the page in on focus and leaves it zoomed — the
  likely cause of the complaint; `maximumScale: 1` in the root viewport too), tab bars (`.flex.bg-surface-muted.p-1`)
  are one swiped line, stat tiles (`.grid > .rounded-2xl.shadow-card.p-5`) go two in a row, a document line with a
  `ProductSelect` (class `product-select`) puts the product on its own line and the figures under it (`.doc-head`
  column captions are hidden — give the inputs placeholders), filters share the line.
- `Modal` is a bottom sheet (class `modal-sheet`, sticky title). `PeriodPicker` is a `<select>` on a phone.
- Heights use `100dvh` (iOS address bar). Check a new page with the scratch sweep idea: no element of `main` may end
  right of `innerWidth` unless inside a scrolling box — at 390 and 320 px.

- **Below `lg` (1024 px) the menu is a drawer**: `Sidebar({open, onClose})` slides over the page, opened by the topbar's
  «Меню» button (`Topbar({onMenu})`), closed on navigation; ≥ lg nothing changed. `main` padding is `px-4 sm:px-6 lg:px-8`.
- Pages were NOT rewritten one by one: a block at the end of `globals.css` (`@media (max-width: 1023px)`, scoped to
  `main`) makes any table's parent scroll sideways (`:has(> table)`), and lets rows of buttons / selects / inputs, tab
  bars (`.flex.bg-surface-muted.p-1`) and `justify-between` rows wrap. A new page gets this for free; check it at 390 px
  (`document.querySelector("main").scrollWidth` should equal the width).
- Till on a phone: the check sits under the product grid; a bottom bar «Чек · N поз. · сумма» jumps to it and hides
  while the check is on screen.
- **Product photo** (finished goods, «Фото для кассы» in the product form): resized IN THE BROWSER to ≤ 480 px JPEG
  (`lib/product-photo.ts`), stored in the DB (`ProductPhoto`, base64, one per product, cascade with the product; migration
  `20261119120000`) — there is no file storage. `PUT/DELETE /products/:id/photo` (PRODUCT_MANAGE_ROLES, audited
  `product.photo[Remove]`, ≤ 400 KB; JSON body limit raised to 1 MB in `main.ts`). The picture is served WITHOUT a login by
  `ProductPhotoController` `GET /products/:id/photo?v=<photoVersion>` (an <img> cannot send a token; immutable cache, a new
  photo = a new `v`). `ProductDto.photoVersion` (ms of the last change, null = none). POS tiles show it only when present.

## Baker's calculator (расчёт техкарты на количество) — built

Производство → a calculator icon on every active recipe card and on every task row (task opens at its
plan/fact). `GET /recipes/:id/breakdown` (open to every role, like the list) returns the recipe laid out
for its own yield through `expandRecipe` — virtual fillings become raw materials in ONE list, a STOCKED
semi-finished stays one line «со склада», exactly what production consumes. All scaling is pure shared
maths (`packages/shared/src/recipe-scale.ts`): by quantity, or by weight of a base (default «Вся мука» /
the one flour / the heaviest ingredient), baker's % against that base, split into equal mixes by
`Recipe.mixCapacityKg` (migration `20261018120000`, «Вместимость замеса, кг» in the recipe form; the owner
uses 20 kg for bread, 10 kg for cakes/pies; editable per calculation). Pieces and stocked fillings are
not in the mix mass. Print = a plain HTML window. No money is shown on it. Hiding cost/margin from
production staff elsewhere was discussed but NOT built (the one laptop user is also the accountant).

## «Сверка дня» (till + shelf against the ledgers) — built

Продажи → «Сверка дня» (`/sales/reconciliation`, `RECONCILIATION_ROLES`: OWNER/ADMIN/REGIONAL_MANAGER/
STORE_MANAGER/ACCOUNTANT/OPERATOR — cashiers deliberately excluded, they count blind). One location, one Almaty
business day: per product opening (all movements before the day) + received − sold + returned + other = closing
by the system, vs the count typed in; money per tender: cash expected = размен + cash sales − cash refunds + the
till's other movements that day (paid-out expenses, withdrawals… — SALE_RECEIPT/SALE_REFUND/OPENING_BALANCE
skipped, taken from sales/returns), card/transfer = sales − refunds. Result = money difference + goods
difference at the product's price: goods missing with the same money extra nets to 0 (sold without ringing up),
missing goods with no extra money is a loss. Pure maths shared (`packages/shared/src/reconciliation.ts`), so the
screen recalculates as typed. `apps/api/src/reconciliation/`, migration `20261023120000` (two additive tables).
**It moves nothing** — saving stores only the counts and the summary as it stood (history); the expected side is
always recomputed. One worksheet per location+day, saving again replaces it (audited `dailyReconciliation.save`).
The till and the shelf are one unit (3 cashiers share one till at Мерей), so there is no per-cashier split.

**«Применить к остаткам» + «Печать бланка»** (migration `20261028150000`): applying a SAVED worksheet writes, once, each
counted line's DIFFERENCE (counted − the day's closing) as an ADJUSTMENT with `StockMovement.dailyReconciliationId`
(reason «Сверка дня ДД.ММ.ГГГГ») — a difference, never "set to the count", so sales after the evening count are not
undone; uncounted lines untouched; `appliedAt` flipped conditionally (no double apply); the counts are locked after it
(money stays editable); `INVENTORY_MANAGE_ROLES` (same as «Корректировка»). The worksheet's own adjustments are left out
of its own day, so it keeps showing the shortage it found. Lines are in shelf order (category «Родитель › Под», then
name, consignment last) — the printed count sheet (no expected column: blind count) and the screen read the same way,
and Enter in a count jumps to the next one. **Lines = every product the point's till offers** (owner, 23.11.2026: the sheet is printed in advance at another
point, which has the printer): active tracked finished goods, not «Произвольная сумма», consignment only at its own point —
plus anything else with stock or movement that day there. A blank line counts for nothing. The printed sheet carries a
blank «Дата» instead of the day, so it can be printed the day before.

**A cashier's price is the server's** (`SalesService.assertTillPrices`): a CASHIER line must be the point's price or one of
its fixed markdowns (`markdownPrice(price, percent)` for `MARKDOWN_PERCENTS` = 10, 30 and 50 — 10 % and 30 % added on the owner's request 08.12.2026, with `fullUnitPrice` = point price) — the only things the till sends; anything else is
refused. **«Произвольная сумма» is REMOVED everywhere** (owner, 24.11.2026, «чтобы не мучился с галочками»): no till tile, no
point checkbox, no `/products/open-price` endpoint, the row is left out of `GET /products`, and `SalesService.create` refuses an
`isOpenPrice` product for EVERY role; the columns (`Product.isOpenPrice`, `Location.tillOpenPrice`) stay for history. Before
that it was per point (owner, 11.11.2026, after first switching it off for «Сверка дня»: an
amount with no product cannot be checked against the shelf): `Location.tillOpenPrice` (default OFF, migration
`20261126120000`, checkbox «"Произвольная сумма" на кассе» in the point form, STORE only) — the till shows the tile only
there, and a CASHIER line on the `isOpenPrice` product is refused elsewhere (and at 0 ₸ everywhere); the product row itself stays (history, and other roles' sales on «Продажи») (a 0 ₸ check with the cash pocketed balances perfectly in «Сверка
дня»). Coupons/points are applied by the server after this. Other roles keep a free price (wholesale on «Продажи»).
The till's «История» loads the whole Almaty day (not the latest 50) and filters by product (`GET /sales?productId=`).

**The operator does not see the takings as totals** (owner's decision): `REVENUE_VIEW_ROLES` = every role but OPERATOR, CLIENT_MANAGER and the till's staff
gates `/sales/summary|report|profitability|dynamics|demand`, `/dashboard/summary`, the map's revenue and the staff bot's
sales figures/«Средние продажи». The web hides Дашборд/Отчёты (`NavItem.roles`, `isBlockedRoute`/`homeFor` in `lib/nav.ts`
— an operator lands on /sales) and the cards on Продажи. The list of checks, «Новая продажа», the till and its history stay.

**Several products in one stock document** — Склад → Приёмка / Списание / Корректировка take many lines
(`InventoryService.applyBatch`, `POST /inventory/{receipts|write-offs|adjustments}/batch`, max 100 lines,
`STOCK_BATCH_MAX_LINES`). One transaction: one line short of stock stops the whole document and names the product;
a product twice is refused; an adjustment line that already matches is skipped and reported. An empty quantity is
never read as 0 (that would empty the shelf on a correction). The single-product endpoints are unchanged — the
Telegram bot still uses them.

## «Пересчёт» — the cashiers count the shelf on their phones (built 28.11.2026)

Owner: the cashiers wrote the count on a printed sheet and it was typed into «Сверка дня» afterwards; finding a product
in the whole list was slow. Now `/count` (outside `(app)`, own manifest `public/count/`, `app/count/count-app.tsx`):
search (every word, ё = е), category chips, «Не посчитано: N», a progress line, big rows.
- **One login per point** (owner's choice): `Role.SHELF_COUNTER` «Пересчёт остатков» (migration
  `20261217120000_shelf_count`, additive), tied to its point, made in Настройки like any employee; `ROLE_API_SCOPE`
  keeps it to `/auth` + `/count`; its login token lives 30 days (`AuthService.signLogin`; a password change ends every
  phone's session); out of revenue views and the staff bot. `homeFor` → `/count`.
- **Several phones at once, amounts ADD UP**: `ShelfCount` (one per point + Almaty day) + `ShelfCountEntry` (quantity,
  kind ADD | SET, `deviceId` from the phone's localStorage, unique `clientId`). A product's total = Σ its entries; «Исправить»
  (SET) is stored as the difference (computed under a row lock), «Нет на полке» = SET 0. A product is counted once it
  has an entry. The phone keeps what is typed in localStorage (`count_pending`) until the server has it and resends
  with the same `clientId` — a lost signal loses nothing and doubles nothing; it reads the sheet every 6 s.
- **Blind**: `GET /count` gives the same product list as «Сверка дня» (`ReconciliationService.get`) with every figure
  of the books left out (a spec asserts the answer names no opening / closing / price).
- **Nothing may stay uncounted** (owner, 28.11.2026): `send` refuses while any listed product has no entry («Не посчитано товаров: N (…)»); a product not on the shelf is «Нет на полке» (0). The phone's button reads «Осталось посчитать: N» and a tap shows the uncounted filter instead of sending.
- **«Остальные N — нет на полке»** (owner, 02.12.2026: cashiers pressed «Нет на полке» on dozens of products daily): a
  secondary button above «Отправить», shown once something is counted. A confirm lists the products (first 8) and warns
  if the other phone typed within 5 minutes; then ONE request `POST /count/zero-uncounted {deviceId, productIds}` writes
  SET 0 only for products of today's list that have NO entry at that moment (`zeroUncounted`, same sheet lock) — what
  another phone counted meanwhile is skipped and reported. Each stays fixable with «Исправить» before sending.
- **«Отправить пересчёт»** (`POST /count/send`): the totals are written into that day's «Сверка дня» through
  `ReconciliationService.save` (its money figures and products the phones did not touch stay), the sheet becomes SENT
  and the phones read-only. It moves NO stock — «Применить к остаткам» stays the manager's press. Refused once the day
  was applied. «Сверка дня» shows what the phones have done (`GET /reconciliation/phone-count`, read again when a send
  arrives) and «Вернуть на пересчёт» (`POST …/phone-count/reopen`, RECONCILIATION_ROLES, today only, audited
  `shelfCount.reopen`); the next send replaces the phones' figures.
- **Two phones** (owner, 02.12.2026): sending does NOT wait for the other phone. So the confirm before «Отправить» warns
  when another phone (`deviceId`) typed within `OTHER_PHONE_QUIET_MIN` (5) minutes — after the send its late figures are
  refused. Once sent, the phone offers «Поделиться пересчётом»: the same picture as the bakers' «Остатки на точках»
  (`renderCountPages`, built on the phone from the sheet by `sentPoint`) through `WaybillShareModal` — for WhatsApp groups.
  Since 03.12.2026 it is PAGES, not one tall picture (owner: a cashier's ~250-row picture was unreadable once WhatsApp
  shrank it): phone-shaped 1080×1920 pages «N из M», the shelf one row per product, «Нет на полке» as a run-on paragraph
  of names, a section continued on the next page repeats its heading «(продолжение)». Shared with Склад → «Пересчёты».
- Own home-screen icon (owner, 02.12.2026: boxes + checklist + «+ −» on orange): `public/count/icon-192|512.png`,
  `icon-maskable-512.png` and `apple-touch-icon.png` (corners filled, iOS rounds them itself), set in `app/count/layout.tsx`.
- **«Пересчитывать раз в неделю»** (owner, 10.12.2026: weighing every stick of Керемет's sausages each evening took the
  cashiers too long; camera scanning of the weight labels was weighed and put off — iPhone, fridge far from the till):
  `Product.countWeekly` (checkbox in the product form, tracked products) + `Organization.weeklyCountWeekday` (1 = Mon …
  7 = Sun, default 7; Склад → «Пересчёты» `WeeklyCountCard`, `GET|PUT /count/settings`, OWNER/ADMIN, audited
  `shelfCount.weeklyDay`; migration `20261224120000_count_weekly`, additive). On other days the phones' list, the
  «nothing uncounted» check and «Остальные — нет на полке» leave such products out (`ShelfCountService.listing`) — unless
  a phone already typed something for one that day. On the weekly day the phone shows a chip «Раз в неделю: N».
  «Сверка дня» itself is unchanged (a blank line counts for nothing).
- `reconciliation/shelf-count.service.ts` + controller, shared types in `reconciliation.ts`, spec
  `reconciliation/shelf-count.spec.ts`. Removed by clean start. Not built: names of who counted (a PIN on top, like the
  bakers), counting a day other than today (a count after midnight belongs to the new day).

## Кассовая смена (till shift, ТЗ §5.4) — built

**OFF the till since 23.12.2026** (owner: two or three cashiers and the baristas ring up on one till): no «Смена» button on /pos,
`SalesService.create` no longer calls `assertTillShiftOpen` (the guard and its spec stay), the «Продажа на кассе только в
открытой смене» checkbox is gone from Продажи → «Смены» (history and the line-removal switch stay; the till reads that
switch itself). To bring shifts back: put `TillShiftControl` on /pos and the guard call back. What follows describes
the feature as built.

The till's «Смена» button (`components/till-shift-control.tsx`): open with the cash counted in the drawer → («Внесение» /
«Выемка» with a comment — their buttons were REMOVED from the till on 23.11.2026, owner: cashiers neither add nor take
cash, it is collected only after the shift is closed; the forms and the API stay) → («X-отчёт» any time — button removed the same day, owner) → «Закрыть смену» with the cash counted → Z-отчёт (printable via
`printSheets`). Продажи → «Смены» (`/sales/shifts`, `TILL_SHIFT_HISTORY_ROLES` = RECONCILIATION_ROLES): every shift with
расчёт / посчитано / расхождение, Excel/PDF, and the switch «Продажа на кассе только в открытой смене»
(`Organization.tillShiftsRequired`, default OFF, OWNER/ADMIN; when on, a CASHIER's sale without an open shift at that point
is refused — `till-shifts/till-shift-guard.ts`, called in `SalesService.create`). With it on and no open shift, the till pops the open-shift window by itself once the cashier is signed in
(not under a shared login; owner, 23.11.2026: cashiers «только пин ввели и зашли»). `apps/api/src/till-shifts/`, shared
`till-shifts.ts`, migration `20261112120000_till_shifts` (additive table; one open shift per point by partial unique
index; a closed shift cannot be updated — trigger).
- **A shift owns nothing**: it is a time window over the point's own documents. Figures = `reconciliation/till-takings.ts`
  (`tillTakings`, the SAME tender rule «Сверка дня» uses — extracted from it) + the point's CASH accounts' other movements
  in the window. Expected cash = opening count + cash sales − cash refunds + those movements.
- **Внесение / выемка = an ordinary transfer** between the drawer (the point's CASH account, default first) and another own
  account chosen by the cashier (`CashMovementsService.transfer`, reason «Выемка (смена №n): …») — no new accounting rule.
- **Blind count for the till's own staff** (owner's decision, 04.11.2026 — a cashier saw «По учёту в кассе: 4 357 195»):
  for `TILL_ROLES` (cashier, senior cashier) the SERVER withholds the drawer's book balance, «Должно быть в кассе», the
  cash takings/refunds, total revenue (it would give the cash back), the CASH tender row, `bookCashAtOpen` and the
  difference (`blindShift`/`blindReport` in `till-shifts.service.ts`, `TillShiftReportDto.blind`). They see checks,
  card/transfer/Kaspi QR, the opening count they typed and their own внесения/выемки, and close by typing the count.
  Managers see everything in Продажи → «Смены» (stored figures are unchanged).
- Closing stores the Z-report JSON, expected, counted and the difference; **it moves nothing** (an adjustment of stock or
  cash stays «Сверка дня»'s / Банк и касса's job). Audited `tillShift.open/close/setRequired`.
- **PIN + «Старший кассир»** (migration `20261113120000`, `auth/till-pin.ts`): `Role.SENIOR_CASHIER` (till like a
  cashier — `TILL_ROLES` = CASHIER + SENIOR_CASHIER are kept on /pos and priced by the point; in SALE_CREATE_ROLES,
  CASH_REGISTER_MANAGE_ROLES and SALE_RETURN_ROLES). `TILL_APPROVER_ROLES` = OWNER/ADMIN/STORE_MANAGER/SENIOR_CASHIER.
  - PIN = 4–6 digits set by OWNER/ADMIN in the employee card (`PUT /users/:id/pin`, audited `user.pin`); stored ONLY as
    `User.pinDigest` = HMAC(JWT_SECRET, org:pin), unique per organization (so the PIN alone identifies the person),
    redacted from backups. 5 wrong PINs in 5 min per device user → 5-min lock (in memory).
  - «Сменить кассира» on the till (`POST /auth/pin-login`, needs a signed-in device; same point or org-wide) → a normal
    login token for that employee.
  - Approval: `POST /auth/till-approval {pin, action}` → a 10-min JWT signed with a DIFFERENT key (`…:till-approval`), so it
    can never be used as a login; bound to the action, the asking cashier and the org (`resolveTillApproval`). An approver
    role approves itself.
  - **Скидка на чек** (`CreateSaleDto.manualDiscount {percent|amount}` + `approvalToken`): spread over own goods at their
    normal price by the SAME `distributePointsDiscount` as points (till previews identically) as a lower unit price with
    `fullUnitPrice` = list price → the P&L/events DISCOUNTS line, returns and fiscal need no special case;
    `SaleItem.manualDiscount` marks the lines so markdown figures skip them; `Sale.manualDiscountAmount` +
    `discountApprovedByName`; audited `sale.manualDiscount`. Not combinable with a coupon or points.
  - Возврат: a CASHIER may return only with an approval (`SALE_RETURN_WITH_APPROVAL_ROLES` on the route, check in
    `SaleReturnsService.create`); `SaleReturn.approvedByName`. The till's «История» → a check → «Возврат» asks the PIN.
  - **Общий вход кассы точки** (owner, 23.11.2026; migration `20261207120000_shared_till`, `User.sharedTill`, checkbox in
    the employee card for till roles, «Общий вход кассы» tag in the list): the login a point's monoblock signs in with
    opens the till but never sells, returns or opens/closes/moves a shift (`common/shared-till.ts` `assertPersonalTill`
    in `SalesService.create`, `SaleReturnsService.create`, `TillShiftsService.open/moveCash/close`; shared
    `SHARED_TILL_MESSAGE`); `pinLogin` refuses to switch INTO a shared login. The till shows a banner «Кассир не
    выбран…», the pay buttons open the PIN pad BEFORE any terminal is touched, and the cashier button reads «Введите
    PIN». The shared token is kept in localStorage (`bakery_device_token`, `till-approval.tsx`) when a cashier switches
    in; dismissing the Z-report after closing a shift hands the till back to it, so the next cashier must type her PIN.
    Off by default — nothing changes until the owner ticks it on each point's login.
  - Удаление позиции / уменьшение количества: only with the switch `Organization.tillLineRemovalApproval` (default OFF,
    Продажи → Смены) — then a cashier needs the senior's PIN, logged as `till.lineRemoval` (the cart is client-side, so the
    approval log IS the record).

## Debts — дебиторка/кредиторка by document, акт сверки (built, ТЗ stage 1)

From the financiers' ТЗ (iiko-style). `apps/api/src/debts/` (read-only service), shared pure maths in
`packages/shared/src/debts.ts`, migration `20261102120000_debts` (additive: `Customer/Supplier.bin` + `paymentTermDays`,
`Sale.paymentDueAt`, `Organization.legalName` + `bin`). Финансы → «Дебиторская/Кредиторская задолженность» = `DebtsReport`.
- **Nothing is stored about debts**: open items come from the same documents the balances do — sale total − `amountPaid`;
  received purchase orders after the cutover − payments not reversed; CONFIRMED invoices and expenses − `amountPaid`;
  consignment takings per Almaty day settled oldest first by returns + payouts (`settleOldestFirst`). On a past date
  («На дату»), cash movements after that day are put back. Today's totals equal `getAccountsReceivable` /
  `getAccountsPayable` (a spec asserts it) — the old payables tab missed orders and consignment; this one does not.
- Due date = the sale's own `paymentDueAt` (set at creation: stated in «Новая продажа», else today + the customer's
  deferral) or document date + the counterparty's current `paymentTermDays` (none = due that day). Age buckets are
  days since the document (0–1, 2–7, 8–30, 30+, as the ТЗ lists them); overdue days are past the due date.
- Card / акт сверки (`GET /debts/statement`): our side, debit = raises what they owe us. Customer: sale debit, payments
  credit (a paid-at-sale amount with no cash movement counts on the sale day), a return credit + its refund debit.
  Supplier: delivery/invoice/consignment day credit, payments and consignment returns debit, reversal credit.
  Balance > 0 = they owe us. The act prints from the browser (PDF via «Сохранить как PDF»), Excel alongside (see «Excel exports»). Organization requisites for its header: Настройки → «Реквизиты организации» (OWNER/ADMIN).
- Overdue receivables: a live notification per customer (`OVERDUE_RECEIVABLE`, critical after 30 days) and two cards on
  the dashboard for `DEBT_VIEW_ROLES`. `/finance?tab=…` opens a tab directly.
- **A return against a sale on credit cancels the debt first** (migration `20261110120000`, `SaleReturn.creditedAmount`
  + running `Sale.creditedAmount`; shared `splitSaleReturn`): the unpaid part of the sale is credited (no money moves),
  only the rest is refunded as SALE_REFUND movements. Owed = `totalAmount − amountPaid − creditedAmount` EVERYWHERE
  (sale DTO, payment guard, customer card/list, `getAccountsReceivable`, debts report incl. «На дату», акт сверки —
  «Возврат денег» shows only the money part, «Сверка дня» refunds, AI-центр). Events/ledger needed no change: the
  return event already lowers RECEIVABLES by the goods' value and only a refund raises it back. A fiscal return with a
  credited part is refused (a return receipt says money went back). Retail (paid in full) behaves exactly as before.
- **Авансы (advances) — built.** Supplier: a PLACED order can be paid ahead (`recordPayment`, only with the purchasing
  cutover on, up to the ordered total; Закупки → «аванс» on the row) — the receipt then settles by itself (owed =
  received − paid; a short delivery leaves `PurchaseOrderDto.advance` = overpaid). A PLACED order with an active payment
  cannot be cancelled (reverse the payment first). Customer: «Принять оплату» on the customer card
  (`POST /sales/customer-payments`, PAYMENT_RECORD_ROLES, audited `customer.payment`) pays unpaid sales oldest first;
  the rest is a CUSTOMER_PAYMENT movement with NO `saleId` = an advance, counted toward the customer's next credit sale
  automatically in `SalesService.create` (`sales/customer-advances.ts`, customer row `FOR UPDATE`; append-only
  `CustomerAdvanceApplication`, migration `20261110140000`; raises `Sale.amountPaid`, moves no money). Events/ledger are
  unchanged: advances live NET inside RECEIVABLES / SUPPLIER_PAYABLES; the balance sheet shows them GROSS from today's
  documents as presentation-only `BalanceLine.ADVANCES_PAID` / `ADVANCES_RECEIVED` (`FinanceService.getAdvances`), and the
  CONTROL and AP/AR diagnostics compare net (docs − advances). Debts reports carry `advances` (receivables report:
  supplier advances; payables report: customer advances, «на дату» too); акт сверки shows «Аванс…» lines once (an
  application is not a second payment). Not built: refunding a customer's advance in money, advances in the bank import.
- Supplier returns ARE built (see below).

## Справочники через Excel (built, ТЗ §2)

Номенклатура (Склад → Номенклатура), Клиенты (оптовые), Поставщики (Закупки) each have an «Excel» button
(`components/reference-excel.tsx`): «Скачать шаблон», «Выгрузить справочник», «Загрузить файл» → preview → «Применить».
`apps/api/src/reference-data/` (`GET /reference-data/:kind/export`, `POST …/preview` writes nothing, `POST …/apply`),
shared `reference-import.ts` (columns, header finding, number/yes-no parsing). Roles = whoever may create entries of
that directory by hand (PRODUCT/CUSTOMER/SUPPLIER_MANAGE_ROLES), checked in the service. The browser sends the sheet as
cells; the server finds the header row (first 15 rows, needs «Наименование»), plans every row against the database and
on apply goes row by row through `ProductsService`/`CustomersService`/`SuppliersService` create/update, so every rule of
the form applies; a refused row is reported, the others go in; audited `referenceImport.apply` (counts).
- Match: product by Артикул, else by name (several → error); counterparty by БИН/ИИН, else by name. A new SKU whose name
  already exists with another SKU is refused (no silent duplicates). **A blank cell leaves the value unchanged** — the
  import never clears a field. Categories are found, never created (that is «Классификация»).
- Excel stores digits as numbers: an 11-digit БИН gets its leading 0 back, a phone 7XXXXXXXXXX gets its «+».
- Export → load back = all «Без изменений» (spec asserts it).
- The small directories (Точки on Сеть точек, Счета on Банк и касса, Статьи ДДС, Сотрудники on Настройки) are export
  only (`components/directory-export.tsx`, from the already loaded list): a handful of rows each, typed by hand. PIN
  column says only whether one is set.

## Excel exports, ДДС by month, markup (built, ТЗ stage 2)

- **Every «Excel» button writes a real .xlsx** (numbers are numbers, bold frozen header, widths, title lines). One call:
  `downloadTable(filename, headers, rows, {sheetName, titleLines})` in `apps/web/src/lib/export-table.ts` — same shape the
  old `downloadCsv` had, which stays only as the fallback if the writer chunk fails to load. The writer is `lib/xlsx.ts`:
  an .xlsx is a zip of XML, written by hand with `fflate` (no SheetJS/exceljs — old advisories, heavy bundle), imported
  lazily on click. Strings that look like numbers («1234.50», «12») become numbers; `007`, a БИН (12 digits), phones, «—» stay
  text. Pass `{v, fmt: "percent"|"money"|"int", bold}` for a typed cell. Verified by opening the files in LibreOffice.
- **ДДС by month** (Отчёты → ДДС → «По месяцам», `GET /finance/cash-flow/monthly?fromMonth&toMonth` as `YYYY-MM`, ≤ 24
  months, no future month): `events/cash-flow-monthly.ts` runs the ordinary period statement (`buildCashFlowFromEvents`)
  once per Almaty calendar month and joins the lines by article, so it is the period report's own figures, not a second way
  of counting. Months split at Almaty midnight (`common/month-ranges.ts`); the current month stops at now. A month's opening
  is everything before it, so it equals the previous closing EXCEPT where an account's opening balance is dated inside the
  month — shown as its own row («в т.ч. начальные остатки счетов…»), never as an inflow. Click a cell → the movements behind
  it (`GET /finance/cash-flow/operations`, ≤ 500, newest first). Live from events, not the frozen snapshot: writes into a
  closed month are refused, so they cannot differ.
- **Наценка %** = gross profit / cost (`markupPercent`, null when cost is zero or unknown), next to Маржа/Маржинальность in
  Финансы → P&L by product, Отчёты (P&L, Рентабельность), the product P&L card and the техкарта card.
- **ДДС by weeks / days** (same grid, switch «Месяцы / Недели / Дни», Отчёты → ДДС → «По периодам»):
  `GET /finance/cash-flow/by-date?granularity=week|day&fromDate&toDate` (YYYY-MM-DD; ≤ 62 days / 53 weeks) and
  `…/operations-by-date`; `common/day-ranges.ts` (Almaty days; weeks Mon–Sun cut to the asked range, key = first day
  inside it). Same `buildCashFlowMonthly`, so days chain closing → opening and add up to the period statement (spec).
- **PDF of every report**: a «PDF» button beside each «Excel» runs the SAME export function inside
  `withExportTarget("pdf", …)` (`lib/export-table.ts`); `downloadTable`/`downloadWorkbook` then hand the table to
  `lib/print-table.ts` (a clean A4 page, landscape when > 6 columns, printed date) and the browser's print dialog
  («Сохранить как PDF»). The window must open inside the click, so print-table is loaded statically and stays small
  (`lib/coerce-number.ts` split out of xlsx.ts so fflate is not pulled in). The export function must call
  `downloadTable` synchronously (no await before it). A new report with «Excel» gets PDF by adding the second button.
  Баланс has Excel/PDF too.

## Correcting a received purchase order + document history (built)

From the financiers' answer: a posted document is corrected INSIDE the document, with «кто, когда, что было/стало».
Закупки → click the supplier on an order row → the order as a document (lines ordered/received, «Исправить приёмку»,
«История изменений»). `ProcurementService.revise()` (`POST /procurement/orders/:id/revise`, `PURCHASE_ORDER_REVISE_ROLES`
= OWNER/ADMIN/ACCOUNTANT) and `history()` (`GET …/:id/history`, open like the list). Migration `20261103120000`
(two additive append-only tables, UPDATE rejected by trigger).
- Nothing already written is rewritten: the order's lines/`receivedTotal` carry the current values; a
  `PurchaseOrderRevision` (+ lines) keeps before/after, actor, reason (≥ 5 chars); the stock difference is a NEW
  `RECEIPT` movement on the order with a SIGNED quantity (negative = taken back; RECEIPT's sign is +1, so the stock
  ledger stays consistent); the supplier debt follows by itself (received total − payments).
- Money in the books: `purchase-events.ts` keeps the receipt event at the ORIGINAL total (current − Σ revision
  deltas) and adds one event per revision (`purchaseOrder:{id}:revision:{n}`) for the difference, dated at the
  receipt — so an entry already posted in the general ledger never drifts; the correction posts beside it.
- Raw-material average: `revisePurchaseAverage()` takes the old line out at what it was booked at and puts the
  corrected one in (stock × average stays equal to the book value). If part was already used, its stamped cost stays
  and the remainder absorbs the difference until a month-end cost correction (not built yet, waits for the financiers).
  No stock left / value would go negative → average untouched. The card price follows only if this order is the
  product's latest priced receipt.
- Refused: receipt month closed (`PeriodGuard`), corrected total below what is paid, taking back goods no longer on
  the shelf, anything not RECEIVED. Till checks/sales are never edited (a return is the correction there).
- Not built: adding/removing lines, changing supplier/location, correcting manual Склад → Приёмка (use Корректировка).

## «Возврат поставщику» (supplier return) — built

Goods of a RECEIVED purchase order handed back to the supplier (the goods physically go back). Order document →
«Возврат поставщику» (`SUPPLIER_RETURN_ROLES` = OWNER/ADMIN/ACCOUNTANT), `ProcurementService.returnToSupplier`,
`POST /procurement/orders/:id/supplier-return`. Migration `20261105120000` (`SupplierReturn` + lines, append-only by
trigger; `StockMovementType.SUPPLIER_RETURN`, stock sign −1; `supplierReturnId` on stock and cash movements).
- The order is never edited. Goods leave at the line's RECEIVED price (movement stamped with it, no `purchaseOrderId`),
  the raw-material average gives that price back (`revisePurchaseAverage` before the stock leaves), at most what is left of
  the line, only if still on the shelf.
- Money: ONE formula, `procurement/purchase-owed.ts` `purchaseOrderOwed` = received − credited − paid + refunded, used by
  the order card, the payment guard, `getPurchaseOrderPayables` and debts. If the return credits more than is still owed,
  the supplier gives the difference back (`refundedAmount`) to a chosen account: an ADJUSTMENT cash movement with
  `supplierReturnId`. An order received before the cutover has no debt: goods leave, no money is recorded.
- Events: `purchaseOrder:{id}:return:{returnId}` (type SUPPLIER_RETURN, sourceType PurchaseOrder, so the order's posting
  scope posts it): INVENTORY −credited, SUPPLIER_PAYABLES −credited (legacy: inventory only, unclassified). The refund is
  its own cash event («Возврат денег от поставщика»: cash +, payable +). Descriptions carry «(№n)» — the diagnostics treat
  two entries with the same reference+description as a duplicate posting.
- Cost walk (`cost-history.ts`): a PURCHASE flow with NEGATIVE quantity at the stamped price (replay keeps the average if
  the value would go negative); ОСВ shows it as расход. `product-costs` subtracts returned quantities.
- Акт сверки: «Возврат товара поставщику» (debit) and «Возврат денег от поставщика» (credit).
- After a return, «Исправить приёмку» is refused for that order (the two would contradict each other).
- Not built: a return of goods from a manual Склад → Приёмка or from a supplier invoice (накладная).

## Прибыль по направлениям (опт / розница / заказы) — built

Финансы → «Прибыли и убытки» → table «Прибыль по направлениям» (`DirectionPnlCard`, `GET /finance/pnl/directions`,
same roles/period/location as the P&L). `finance/direction-pnl.ts`; shared `packages/shared/src/directions.ts`.
- **Directions are a directory** (ТЗ §2, migration `20261121120000_directions`, `Direction`, `apps/api/src/directions/`,
  Сеть точек → «Направления», `DIRECTION_MANAGE_ROLES` = OWNER/ADMIN/ACCOUNTANT, delete = HARD_DELETE_ROLES, audited
  `direction.*`). Three SYSTEM rows per organization (`systemKey` WHOLESALE/RETAIL/ORDERS, created lazily by
  `ensureSystemDirections`; renamable, never archived/deleted) keep the automatic rules; hand-made ones (name +
  optional responsible) get sales through a point's `Location.defaultDirectionId` and expenses through
  `Expense.directionId`. Archive refused while a point uses it as default; delete only if unused. Everything keys by
  direction **id** (P&L columns, allocation shares — legacy WHOLESALE/RETAIL/ORDERS keys are mapped on read, ДДС
  `direction` filter). The legacy `Expense.direction` enum column stays, back-filled into `directionId`.
- A sale's direction is read from the sale itself (`directionIdOfSale`): `Sale.crmOrderId` set → «Заказы»;
  `customerId` → «Опт»; else the point's default direction; else «Розница». A return follows its sale. Nothing about
  a sale's direction is stored (changing a point's default re-groups its past sales too — it is a management view).
- `Sale.crmOrderId` (migration `20261106120000`, nullable, SET NULL): the till's «Оплата заказа» (`PosOrderBlock`,
  `GET /sales/open-orders`, SALE_CREATE_ROLES — a cashier cannot reach `/crm`) attaches a prepayment or the rest to an
  open cake order; a CANCELLED order is refused. «Исправить чек» carries it over. Sales before this have no order, so
  «Заказы» starts from now — nothing is back-filled.
- Revenue and cost of goods are each direction's own, read like the P&L (own goods only, line stamp, today's cost
  only without one); a month-end cost correction moves a product's COGS by each direction's share of that product
  sold. **Common costs (inventory losses, operating expenses, depreciation, other result, recorded tax) are allocated
  by share of net revenue — the owner's decision (03.11.2026).** Totals ARE the period's P&L; parts are made to add up
  to the тиын (`allocate`, remainder on the largest). Net revenue ≤ 0 → nothing allocated (`allocated: false`).
- **Allocation base is a choice** (ТЗ §8.2, migration `20261111120000`, `Organization.directionAllocationBase` +
  `directionAllocationShares`, `PUT /finance/pnl/directions/allocation`, `DIRECTION_ALLOCATION_ROLES` = OWNER/ADMIN/ACCOUNTANT,
  audited `directionAllocation.update`): REVENUE (default = the owner's decision above), GROSS_PROFIT, or MANUAL %
  (sum 100, shared `directionSharesError`). The table shows «Прибыль до распределения» (gross profit − the direction's
  own expenses/other result), «Распределённые общие расходы» and «Прибыль после распределения (чистая)», plus EBITDA;
  Excel alongside. A management view only — nothing in the books depends on it.
- **EBITDA** = operating profit + depreciation (`ebitdaOf`, derived on the client so frozen snapshots show it too); the
  P&L ladder shows EBITDA → Амортизация → «Операционная прибыль (EBIT)» and «Рентабельность по чистой прибыли»
  (`netMarginPercent`). Финансы → P&L «Excel» is a workbook: «ОПиУ» (the ladder) + «По товарам» (`downloadWorkbook`).
- **Direct expenses** (migration `20261107120000`; now `Expense.directionId`, see the directory above): «Направление»
  in «Новый расход» (empty = common). A confirmed expense with a direction goes wholly to it — operating ones into its
  «Операционные расходы» (`directExpenses` shown as «в т.ч. прямые»), other/financial ones into its other result —
  and only the REST is shared by revenue. A management dimension only: never in events, the ledger or the P&L total.

## Загрузка банковской выписки (bank statement import) — built

Финансы → «Выписки» (`BankStatementsTab`, `BANK_IMPORT_ROLES` = OWNER/ADMIN/ACCOUNTANT), `apps/api/src/bank/`, shared
`bank.ts` + `bank-parse.ts`, migration `20261108120000` (`BankStatement`, `BankStatementLine`, `BankRule`). The owner's
bank is Kaspi Pay (ИП); all money is to land there. The .xlsx is read IN THE BROWSER (`lib/xlsx-read.ts`, fflate +
DOMParser) and parsed by shared `parseBankStatementRows` (Kaspi «Выписка»: header labels, then a table with «Дата
операции / Дебет / Кредит / Наименование… / ИИК / КНП / Назначение»; times are Almaty +05:00; «ИИН/БИН 12 digits» split
out of the name). Verified on the owner's real October file: 181 lines, opening + Σ = closing to the тиын. The real file
is NOT in the repo (personal data) — specs use invented lines.
- A line is stored once per account (unique `docNumber`); a re-upload skips known lines. A statement with nothing
  posted can be deleted.
- Suggestions: a remembered `BankRule` (by counterparty БИН, or — for Kaspi's own BINs 971240001315/200840000951, which
  carry takings, fees AND QR purchases from any shop — by the purpose with digits stripped, `purposeKey`) → built-ins
  («Продажи с Kaspi.kz» = SALES_SETTLEMENT; КНП 841/851 = «Комиссия банка»; КНП 342 «Перевод собственных средств» =
  «Изъятие собственника») → a supplier by БИН. Preset categories are created classified on first use.
- Posting (per line, own transaction, dated by the BANK — `recordMovement` got `occurredAt`; refused in a closed
  month except settlement/ignore, which write nothing): SALES_SETTLEMENT writes NOTHING (the till already recorded
  the card/Kaspi sale into the default bank account) and is compared per Almaty day with SALE_RECEIPT − SALE_REFUND
  movements of that account; CATEGORY = an Expense (CONFIRMED, paid) or, for OWNER_WITHDRAWAL/LOAN_REPAYMENT categories,
  a CASH_WITHDRAWAL with the category, or for income a CASH_DEPOSIT; TRANSFER = a transfer pair with another own
  account (deposit); SUPPLIER_PAYMENT = `ProcurementService.paySupplierOrders` (received orders oldest first, refused
  above the debt); IGNORE. The browser posts in chunks of 20. The statement view shows the system balance of the
  account at the period end against the bank's closing balance.
- **A point's own account for card money** (migration `20261109120000`, `Location.nonCashAccountId`, Финансы → Банк и
  касса → «Безналичная оплата на точках», `PUT /finance/accounts/non-cash/:locationId`, CASH_ACCOUNT_MANAGE_ROLES,
  audited `cashAccount.locationNonCash`): `common/non-cash-account.ts` `nonCashAccountFor` — the point's active BANK
  account, else the default bank. Used by sales; a refund goes back out of the account the sale's money came into (its
  SALE_RECEIPT movement), else the point's current one. One shop's card money goes to BCC (an ИП account), the rest to
  Kaspi Pay. Settlement comparison is per account, so it only matches once each point is bound right.
- **Банк ЦентрКредит (BCC)** sends «Обороты по счетам» as an OLD binary Excel (.xls, BIFF8). `lib/xlsx-read.ts` sees the
  OLE signature and hands it to shared `readXlsFirstSheet` (`xls-read.ts`, hand-written, no library). The parser takes
  BCC's layout too: bilingual headers («Күні / Дата»), «Label: value» in one cell, period «Движения по счету за … по …»,
  «Исходящее сальдо» AFTER the table, БИН from «БИН отправителя» (credit) / «БИН получателя» (debit). BCC pays a day's
  card/QR takings the NEXT morning («Возмещение коммерсанту / НПК QR: у-во …», BCC's BIN 980640000093 is an aggregator)
  → SALES_SETTLEMENT compared with the PREVIOUS Almaty day. Verified on the owner's October file: 25 lines,
  opening + Σ = closing. Spec fixture `apps/api/test/fixtures/bcc-statement-invented.xls` is invented (xlwt).
- **Any bank by a column mapping** (migration `20261114120000`): .xlsx/.xls/.csv (UTF-8, else windows-1251; `;`/`,`/tab);
  Kaspi/BCC are recognised as before, any other file goes through shared `bank-mapping.ts` (`guessColumnMapping` →
  the person checks it → `parseMappedStatement`), saved per bank name as `BankImportProfile`. A line with no document
  number gets `auto:<fnv(date|amount|bin|purpose)>[:n]`, so a re-upload skips it.
- **Keyword rules** (`BankRule.keyword`, Выписки → «Правила по словам»): a purpose containing the word → an article;
  checked after БИН/purpose rules, longest keyword wins (suggestion source KEYWORD). Audited `bankRule.keyword[Delete]`.
- **Wholesale payments** (`BankLineAction.CUSTOMER_PAYMENT`): an inflow from a customer's БИН is suggested as that
  customer's payment; posting runs the same `sales/customer-payment.ts` `applyCustomerPayment` as «Принять оплату»
  (unpaid sales oldest first, the rest is an advance), dated by the bank.
- Not built: advances to suppliers from the bank import.

## Month-end cost correction — owner DECISIONS (not built yet; steps 3–4 of the financiers' ТЗ)

Decided by the owner on 03.11.2026, so not to be re-asked:
- **Method «Б»**: during the month the raw-material average moves after every receipt (as today). At month close the
  system re-walks the month DAY BY DAY in document-date order (late-entered and corrected receipts in their place) and
  posts the difference as a SEPARATE correcting entry. Documents are never changed. Not a single monthly average.
- **One average for the whole network** (not per location) — transfers between points stay at the same price.
- **Finished goods are recomputed too**, through the recomputed raw-material prices of what actually went into
  production.
- **Till checks are never edited**: a wrong check = a return + a new check (owner's choice after weighing an
  owner-only edit). Still open for the financiers: VAT/tax regime. (Directions + allocation by revenue: decided and built, see above.)
- **Step 3 BUILT — preview** (Финансы → Периоды → «Себестоимость» on any started month; `GET
  /finance/periods/:y/:m/cost-correction`, read-only). Engine: `finance/cost-correction/replay.ts` (pure, tested) +
  `cost-correction.service.ts` (loads flows). Walks ALL history to the month's end, network-wide (transfers skipped):
  a purchase order's receipt is taken from the ORDER as corrected (at `receivedAt`), not its movements; invoice and
  priced manual receipts (`PURCHASE_ACTUAL`) move the average; sales = COGS, write-offs/adjustments = losses,
  production consumption = internal (its recomputed value becomes the batch cost, plus the untracked part = stamped
  ingredient cost − consumption stamps), restocked returns/surpluses reduce what they belong to; consignment and
  untracked products are not walked; annulled movements left out. Stock with no history behind it (level − Σ
  movements > 0) enters at the very start at the «starting average» = first average-based stamp, else card price;
  the same value is used for unpriced stock before any average is known. Outflows with no stamp are counted, not
  corrected. Only the month's outflows are corrected (recomputed − stamped).
- **Step 4 BUILT — the correction at close.** `FinancialPeriodsService.close()` → after the period is CLOSING (no
  business write can be dated in it) `CostCorrectionService.record()` stores a `CostCorrection` (migration
  `20261104120000`, append-only by trigger, `lines` JSON = the per-product figures, next `version` per month) and posts
  it; THEN the snapshot is taken, so the frozen month includes it. Projected as ONE event per month, LATEST version only
  (`finance/events/cost-correction-events.ts`, key `costCorrection:{id}`, type `COST_CORRECTION`, dated at the month's
  last ms): COGS −cogs, INVENTORY_LOSS −loss, INVENTORY −(cogs+loss). A re-close (after reopen) writes version n+1;
  the old event vanishes and its entry is reversed (scope `costCorrectionIds` names both). The ledger accepts this one
  event type into a CLOSING period (`event-posting.ts`); reversals stay dated in the open present. The direct P&L adds
  the same latest corrections whose month ends in the range (`cost-correction/stored.ts`): each product row's COGS
  moves by its own delta, losses get a line «Корректировка себестоимости при закрытии месяца»
  (`InventoryLossKind.COST_CORRECTION`); not on a single location's P&L (the average is network-wide); the product
  drill-down shows it as source `COST_CORRECTION`. Audited `costCorrection.record`. A failed close after the record
  leaves the correction in place; the next close supersedes it. Finished goods are valued at their batches' average
  (see «Raw materials…» above), so the CONTROL «Запасы» check no longer drifts when raw prices move.

## «Пополнение запасов» for a bakery (built 10.12.2026)

The financiers sent a supermarket method (ABC, average sales a day, safety stock, delivery days per supplier, Max =
daily × (delivery + safety), order = Max − stock, grouped by supplier). Planning → «Пополнение запасов» was rebuilt to
that for a BAKERY (`PlanningService.replenishment`, shared `planReplenishment`): rows = what is BOUGHT — raw materials,
packaging and finished goods with no active техкарта (baked goods are made, not ordered). Demand a day = sold at tills
(own goods) + production consumption (+ overuse − savings) over the lookback; `dailySales` / `dailyProduction` shown
split. Supplier = the latest non-cancelled purchase order's; `Supplier.deliveryDays` (migration
`20261225120000_supplier_delivery_days`, «Срок поставки, дн.» in the supplier form, null = the screen's default) is the
row's lead time. A minus in the books is counted as an empty shelf (`negativeStock`, an amber line + «минус в учёте»).
Rows are grouped by supplier; «Только к заказу» (to order or below the minimum); «Создать заказ поставщику»
(PURCHASE_ORDER_MANAGE_ROLES) opens `NewPurchaseOrderModal initial` = «Заказать на будущее», that supplier, the lines
(pieces rounded up whole, weight to 0.1) at the latest price, delivered to the first warehouse else workshop. Writes
nothing by itself. Live data (Помощник, 10.12.2026): all orders were entered after the fact, 11 releases had no
техкарта, 52 products in the minus — the figures are only as good as that data.

## Оборотно-сальдовая ведомость по товарам + остатки на дату (built)

Склад → «ОСВ» (`StockTurnoverTab`, `GET /inventory/turnover?from&to&locationId`, open like the stock; a user tied to a
point sees that point). Per product: начало / приход / расход / конец in quantity and money; the closing columns at `to`
are the stock on that date. Built on the SAME walk as the month-end correction: `finance/cost-correction/cost-history.ts`
(`loadCostHistory` — shared by both; transfers come as `MOVE` flows that never move the network average) +
`replay.ts` with its `onFlow` callback giving every flow's value at the average of its moment
(`stock-turnover.service.ts`). For the whole network a transfer is neither in nor out; for one point it is. Stock with
no history behind it enters as «OPENING» per point. Closing quantity = stock level (spec asserts it).

## Finding and correcting a wrong check (built)

The owner's decision stands: a check is never edited. **«Исправить чек»** (sale card, `SALE_RETURN_ROLES`,
`components/sale-correction-modal.tsx`) is only a shortcut over existing documents: it returns EVERYTHING still on the
check (restocked, reason «Исправление чека: …») and then rings the corrected check as a new sale (same point, customer,
loyalty member; one payment method, MIXED → cash) with editable lines. Two requests from the browser: if the new sale
fails, the return stands and the window offers «Пробить новый чек». Both are dated now (a past day keeps its wrong check
plus the return in history). Finding the check: Продажи has filters «Товар в чеке» (`productId`), «Кассир»
(`cashierId`, options from `GET /sales/cashiers`), «Оплата», «Сумма от/до» (`minTotal`/`maxTotal`), a «был возврат»
marker (`SaleDto.returnsCount`) and reads `?date&locationId&productId` from the URL. «Сверка дня» → a product's
«Движение за день» opens each check (with «Исправить чек») and links to «Все чеки с этим товаром за день».

## «Скачать все данные» (backup / disaster recovery) — built

Настройки → «Резервная копия данных» (OWNER only): `GET /api/backup/export` streams the WHOLE database as one JSON
file (`apps/api/src/backup/`, format in `backup-format.ts`), read inside ONE repeatable-read snapshot, 1000-row pages,
audited (`dataExport.download`), ends with `"complete":true` so a cut-off download is detectable. NO `users.passwordHash`,
no `telegram_link_tokens`/`_prisma_migrations`; a spec fails if a secret-looking column is added without a decision.
Restore: `apps/api/scripts/restore-export.ts <file> --yes` into an EMPTY database after `prisma migrate deploy` —
refuses a non-empty target, all-or-nothing, per-table row counts checked, one temporary password for every user.
FK loops (organizations ↔ users) are loaded with the nullable side empty then filled (`deferred`); a column under a CHECK
is never deferred. Verified round trip: every table identical (md5) and same P&L/stock via the API, with the ledger on.
Not built: an in-app restore button (a wrong click would overwrite live data) and scheduled automatic exports (needs
storage credentials). Full procedure and what to keep where: `docs/RESTORE.md`.

## «Песочница» (sandbox demo company) — built

Настройки → «Песочница» (OWNER only, `DEMO_COMPANY_ROLES`): a SEPARATE organization «Пекарня «Демо»» with ~two months of
invented history (first day of last month → yesterday), for a financier to explore without seeing the real books.
`apps/api/src/demo/` (`demo-catalog.ts` = the invented bakery, `demo-company.service.ts` = generator), migration
`20261027120000_demo_company` (`Organization.demoParentId` unique + `demoReadyAt`, and the SQL function `demo_shift_since`).
- **Generated through the ordinary services** (purchase orders, production, sales by inactive cashier users, returns,
  expenses, supplier/customer/consignment payments, cash transfers, fixed assets) so every report agrees; after each
  simulated day `demo_shift_since(org, since, delta)` moves the org's rows created since `since` back to that day (it
  refuses any org without `demoParentId`, skips trigger-guarded tables), then sales are spread over 08:00–20:00.
- Login = an `OWNER` of the demo org (email `finance-demo-…`, title «Песочница») — FULL rights there, the owner's explicit
  wish («пусть все кликает»; it was an ACCOUNTANT first, migration `20261028120000` upgraded existing ones). What reaches
  beyond one organization refuses a sandbox (`common/demo-guard.ts`: `NotDemoGuard` on backup, fiscal and WhatsApp
  status/templates; no fiscal receipt for a demo sale/return; customer bot/WhatsApp never message or match a demo
  customer). Login looks users up by email across ALL organizations, so `UsersService` now refuses an email used in
  any organization. `OrganizationDto.isDemo` hides those cards on Настройки. Inactive until the history is complete;
  password shown once (`POST /demo-company/password` makes a new one). On Render+Neon a generation took ~2 h
  (≈100× slower than locally) — warn before suggesting a re-creation. One generation at a time (in-memory); a server restart mid-way = state INTERRUPTED → delete and redo.
- Delete = `destroyOrganization` (`common/destroy-organization.ts`, shared with the specs' `destroyOrg`), only for the
  org whose `demoParentId` is the caller's. Balance sheet of a fresh sandbox is BALANCED: purchases at the catalogue
  price, batches exactly as planned, recipe amounts in multiples of yield/1000 — keep those if the catalogue changes.
- Found while building it and FIXED for everyone: production consumption used unrounded amounts (0.18125 kg) — the shelf
  lost the DB-rounded difference while the movement row stored a differently rounded number, so stock drifted from its
  history by grams. `ProductionService.complete` now rounds the consumed quantity once (`round3`) for both; the batch's
  cost still comes from the exact recipe amounts (`production-rounding.spec.ts`).

## Loyalty programme — stage 1 built (retail customer by phone + consent record)

Research and owner decisions: `docs/CRM-LOYALTY-RESEARCH.md` §10–11. Code: `apps/api/src/loyalty/`,
`packages/shared/src/loyalty.ts`, Клиенты → «Розница», and a «Клиент» button on the till (a cashier can
reach only /pos). Migration `20261015120000_loyalty_members`. Rules that are easy to break:

- **`LoyaltyMember` is NOT `Customer`.** Customer is a wholesale counterparty with credit, receivables and
  ledger dimensions; merging two of those would re-point sales/cash history. A member carries no money, so
  it can be merged freely.
- **Phone is the identity**: stored only as `+77XXXXXXXXX` (`normalizeKzPhone` — national part must start
  with 7, so Russian +7 9xx is refused), unique per organization, never edited. A new number = a new
  member merged with the old one.
- **Consent is append-only** (`LoyaltyConsent`, UPDATE rejected by a DB trigger): who (`recordedByName`
  snapshot), when, purpose (`PERSONAL_DATA` / `MARKETING` per channel WhatsApp/Telegram/SMS), source.
  Current state = latest row per purpose/channel. No registration without personal-data consent;
  withdrawing it sets `WITHDRAWN` and closes every open channel with explicit rows; a new grant reactivates.
- **Merge is one-way** (OWNER/ADMIN, reason >= 5 chars): the duplicate becomes `MERGED` with `mergedIntoId`,
  keeps its own consent history, its phone keeps leading to the primary (lookup follows the link). Consents
  are NOT carried over (agreement for one number is not agreement for another). Stage 2 must move the
  points balance on merge.
- **Import only adds**: preview writes nothing; a number already in the base is skipped untouched; a row
  needs «согласие = да»; consents are stamped source IMPORT with the stated origin (e.g. «анкеты 2025»).
- Roles: `LOYALTY_TILL_ROLES` (= sale roles: lookup/register/consent), `LOYALTY_MANAGE_ROLES`
  (OWNER/ADMIN/STORE_MANAGER: browse list, edit name/note), `LOYALTY_ADMIN_ROLES` (merge/import). The list
  is searched server-side (not the client-side picker pattern): it is people's phone numbers and can be large.
- WhatsApp: see «WhatsApp» below (built, waiting for the owner's Meta account).

**Stage 2 — points — built** (migration `20261016120000_loyalty_points`, `loyalty/loyalty-points.service.ts`,
`loyalty/points-ledger.ts`, shared math in `packages/shared/src/loyalty.ts`). Owner decisions: 1 point = 1 ₸;
5 % on a member's first purchase then 1 %; points pay at most 30 % of a check; points live 12 months; no
earning on consignment, markdown/coupon lines or the part paid by points — all rates/limits are
`LoyaltySettings` (owner/admin, audited `loyaltySettings.update`), programme OFF until switched on.
- **Accounting = «способ Б» (APPROVED by the owner): spending points is a DISCOUNT.** It lowers the price of
  the lines it pays for (`fullUnitPrice` = list price, `unitPrice` = net, `SaleItem.loyaltyDiscount` = the points
  part), exactly like a coupon — so revenue, the P&L/event DISCOUNTS line, returns and fiscal receipts need no
  special case and the general ledger follows automatically. Issued points are NOT a liability in the books;
  «Баллов у клиентов» on the loyalty card is information only. Don't add a liability/deferred revenue (МСФО 15)
  without a fresh decision with the accountant. Markdown figures skip lines with `loyaltyDiscount` set.
- **What points pay for (owner, 24.12.2026):** any line at its normal price — goods «под реализацию» («Деревня») too —
  except a markdown / coupon line and a product marked «Не оплачивается баллами» (`Product.loyaltyExcluded`, checkbox in
  the product form; migration `20261229120000` marked everything ordered from «Керемет (мясной магазин)» and «Фараби»; a
  NEW product of theirs must be ticked by hand). His answer on the money: the supplier is owed what the customer PAID
  (1 250 ₸ less 375 points → 875 ₸), i.e. the line's net subtotal as before — no expense of ours, no change in events or
  the ledger. Consignment lines still earn nothing; excluded own goods do earn. «Скидка на чек» kept its old rule (our own
  goods only, `isCheckDiscountableLine`). The till names the lines points do not pay for under the points block.
- Points are spread by one function:
  the till and the server run the SAME shared `distributePointsDiscount`/`loyaltyRedeemCap`, so the total sent
  to the Kaspi terminal equals what the sale records. Weighed goods may absorb a few тиын less than asked;
  the realized amount is what is charged in points.
- `LoyaltyPointsEntry` is an append-only ledger (UPDATE rejected by trigger; unique per sale+type and
  return+type). Positive entries are lots with their own `expiresAt`; negatives consume the earliest-expiring
  live lot (`pointsPosition`). Expired points are written off (EXPIRE) under a `FOR UPDATE` lock on the member
  before any balance change and when the card is opened. Balances never go negative (a return's earn
  reversal is capped). Returns refund spent points and take back earned ones cumulatively (no тиын drift);
  merge moves live lots keeping their expiry; manual adjustment is OWNER/ADMIN with a reason (audited).
- **Welcome bonus** (migration `20261102150000`): `LoyaltySettings.welcomeBonusPoints` > 0 gives a FIXED sum of points
  for the first purchase INSTEAD of `firstPurchaseEarnPercent` (0 = the percent applies; the percent stays in settings).
  It is an ordinary EARN lot (reason «Бонус за первую покупку», `ratePercent` null) with `LoyaltyPointsEntry.availableAt`
  = Almaty midnight `welcomeBonusDelayDays` (default 1) after the sale and `expiresAt` = `welcomeBonusDays` (default 10)
  days after that. Before `availableAt` it is held but not spendable (`PointsPosition.pending`/`pendingFrom`, shown as
  `pointsPending` on the card and till). Any own goods in the basket bring it — marked-down ones too (owner, 08.12.2026:
  customers whose first buy was half-price bread lost it for good); consignment-only baskets do not. Its return reversal is
  in proportion to the OWN goods returned (not only the earning lines), so a marked-down first buy returned takes it back. A
  return of the first purchase reverses it proportionally — even while it is still waiting (EARN_REVERSAL and MERGE_OUT
  consume waiting lots); a merge carries it over still waiting.
- **Welcome bonus by hand** (owner, 09.11.2026: customers registered at the till bought goods not yet in the system, so no
  check carried them): «Активировать приветственный бонус» on the member card (till, Клиенты → Розница) and
  «Активировать бонус» in CRM. `LoyaltyPointsService.activateWelcomeBonus`, `POST /loyalty/members/:id/points/welcome`:
  the same lot a first purchase gives (EARN, `saleId` null, reason `MANUAL_WELCOME_BONUS_REASON`), only while no sale is
  attached (merged duplicates included) and none was given by hand; LOYALTY_MANAGE_ROLES give it themselves, anyone else at
  the till needs a senior cashier's PIN (till approval `WELCOME_BONUS`). A manual welcome lot makes the next real sale
  earn like a later one. Fixed bonus only (`welcomeBonusPoints` > 0). Audited `loyaltyPoints.welcome`.
- **Welcome bonus for many at once** (owner, 11.11.2026, after a clean start wiped the points): CRM → Клиенты has a
  checkbox per row, «выбрать всех в списке» in the header and «Выбрать всех в базе (N)»; «Активировать бонус» →
  `POST /loyalty/members/welcome-bonus/bulk {memberIds ≤ 50 | all + afterId}` (LOYALTY_MANAGE_ROLES,
  `activateWelcomeBonusBulk`): each member goes through the single button's own rule and audit; one who already has a
  purchase or the bonus is SKIPPED (counted), never an error. The browser sends portions of 50 and follows `nextAfterId`.
- «First purchase» = the first sale the member is attached to that has some of OUR money in it (`totalAmount > consignmentAmount`; 20.11.2026: a 0 ₸ check rung the day before used up a customer's welcome bonus — such a check, or a consignment-only one, no longer counts, for the sale rule and for the hand button alike). Sales attach a member via `Sale.loyaltyMemberId`
  (till: «Клиент бонусной программы» in the cart). `SalesService`/`SaleReturnsService` take
  `LoyaltyPointsService` as their LAST constructor argument (defaulted) so hand-wired specs keep working.

**Stage 4 — customer analytics — built** (Клиенты → «Аналитика», `LOYALTY_MANAGE_ROLES`; `loyalty/analytics.ts`
pure maths + `loyalty-analytics.service.ts`; research in `docs/CRM-LOYALTY-RESEARCH.md` §13). No schema change.
Klaviyo's six RFM groups (R/F/M tertiles over the last 365 days, shown only from 30 scored members — percentiles
mean nothing on a handful), Square's «lapsed regular» churn radar (≥N visits in M days, not seen K days — the three
numbers are per-viewer settings in localStorage, never contacts a member who withdrew consent), visit-frequency
buckets, new vs returning per week (Asia/Almaty), Shopify-style monthly cohorts, top members. Visits = sales with a
member attached; amounts are OWN money net of returns (consignment-only baskets ignored); a merged duplicate's
sales count for its primary. No predicted spend, no tags (later, with messaging).

**Customer Telegram bot — built** (`loyalty/customer-bot.service.ts`, migration `20261016150000_loyalty_telegram`).
A SEPARATE bot from the staff one: env `CUSTOMER_BOT_TOKEN` only (off when unset); on boot it registers its webhook
at `${RENDER_EXTERNAL_URL}/api/loyalty/telegram/webhook` with a secret derived from the token. A customer links by
sharing their OWN contact (contact.user_id must equal the sender) → `LoyaltyTelegramLink` per member (merges
followed). Every outgoing message passes `sendToMember`: ACTIVE member + link + current TELEGRAM marketing consent,
claimed first in `LoyaltyMessageLog` (unique member+key) so nothing is sent twice. Consent given/withdrawn in the
bot is a normal `LoyaltyConsent` row (source `TELEGRAM_BOT`, «Клиент (Telegram)»); a 403 (bot blocked) unlinks
and records the withdrawal. Messages: after a sale/return (fired after commit, never awaited — must not slow the
till), points expiring within 7 days (daily cron 12:05 Almaty; free Render sleeps, so a missed day is caught up next
time, the key prevents repeats), and owner-written messages to the churn radar (OWNER/ADMIN). HTML-escaped.
**Webhook self-check** (15.11.2026: the bot ignored /start while the API was up): every 5 min and on the programme
card's status, `checkWebhook()` reads Telegram's `getWebhookInfo` — a different/empty URL is registered again; a delivery
error of the last hour is shown as the card's `problem` («Telegram не может доставить сообщения…»). Spec in
`customer-bot.spec.ts`. The cause of that incident was not seen from here (no production access). A failed bot start
(`getMe` error) is retried every minute (`ensureConnected`) and by `/club/info` itself — while the bot is down the app
says «Вход временно недоступен» (`ready: false`, the only sign-in channel is Telegram).

**Birthdays — built** (migration `20261016180000_loyalty_birthdays`, `loyalty/birthdays.ts` pure date maths,
`loyalty/loyalty-birthday.service.ts`). One phone card holds up to 8 birthdays (`LoyaltyFamilyMember`: the holder
and family, name + optional relation + day/month/optional year); the cashier adds them (cake icon on the till's
member block), removal is LOYALTY_MANAGE_ROLES and only archives. Gift = `LoyaltySettings.birthdayBonusPoints`
(0 = off) as a `BIRTHDAY` points lot expiring after `birthdayBonusDays`; one per row per year
(`LoyaltyBirthdayGrant` unique), granted by a daily cron 12:15 Almaty and on boot, up to 7 days late (free Render
sleeps). Anti-abuse: a date added or changed less than 30 days before the birthday earns nothing that year
(`dateSetAt`). Feb 29 → Feb 28 in common years. Birthdays move to the primary on merge. Keep `birthdays.ts` free
of service imports — `loyalty.service` → bot → `loyalty.service` was an import cycle that broke DI (app-boot spec).
A printable QR for the customer bot is on the programme card («QR-код для кассы»).

**WhatsApp — built, NOT yet live** (migration `20261019120000_loyalty_whatsapp`, `loyalty/whatsapp.service.ts`,
`whatsapp.controller.ts`). Meta Cloud API directly, no intermediary. Off until all four env vars are set on Render:
`WHATSAPP_TOKEN` (permanent System User token), `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_BUSINESS_ACCOUNT_ID`,
`WHATSAPP_APP_SECRET`. Verified only against a fake Meta in `whatsapp.spec.ts` plus Meta's real error answer to a fake
key — the first real send happens when the owner's account is approved; check it then.
- Everything we send first is a TEMPLATE (`WHATSAPP_TEMPLATES`: purchase, return, expiring = UTILITY; birthday, news =
  MARKETING; language `ru`; deliberately NO «reply STOP» footer — the owner's decision, a reminder to unsubscribe in
  every message invites it; «СТОП» is still honoured silently — stopping when asked is the part that must never be dropped). The owner submits them from the programme card
  (`POST /loyalty/whatsapp/templates`); a message goes out only when Meta says APPROVED (statuses cached 10 min), and
  nothing is claimed before that, so it can still go once approved. Changing a template's text = a new name (Meta
  locks approved texts); parameters must have no line breaks (`cleanParam`).
- Same gate as Telegram: ACTIVE member + current MARKETING/WHATSAPP consent; `LoyaltyMessageLog` key `wa:{key}` (one
  send per key), with `providerMessageId`, `status` (SENT→DELIVERED→READ, never backwards; FAILED) from the webhook.
  131050/131026 keep a FAILED row (131050 = the customer stopped marketing → recorded as a withdrawal, source
  WHATSAPP); any other failure deletes the row so it can be retried.
- **One channel per notice: WhatsApp FIRST (the owner's decision — most customers are not on Telegram), Telegram
  for whoever WhatsApp does not take** — `CustomerBotService` stays the single entry point
  (`notifySale/notifyReturn/notifyBirthday/remindExpiringPoints/sendManual`). WhatsApp takes a notice when connected
  + consent + its `LoyaltySettings` switch on (`whatsappSaleNotices` default OFF — most frequent, paid; expiry and
  birthday ON) + template APPROVED (`useWhatsApp()` → `WhatsAppService.canSend`). Decided BEFORE sending, never on a
  send result (a claimed key would otherwise fall through to a duplicate on the other channel).
- No subscribe/unsubscribe prompts anywhere (owner's decision): the Telegram bot menu is «💰 Мои баллы» only;
  linking the bot with one's own number IS the Telegram consent (note «Клиент сам подключил бота»); typed «стоп» is
  still honoured. At registration the WhatsApp channel is ticked by default once personal-data consent is ticked
  (the cashier can untick it).
- Webhook `GET/POST /api/loyalty/whatsapp/webhook`: verify token derived from the app secret (shown to OWNER/ADMIN
  on the card with the callback URL), POST checked with `X-Hub-Signature-256` over the RAW body (`rawBody: true` in
  `main.ts` — never re-serialise the JSON). A customer's message gets their balance as a free reply (24 h window, no
  consent needed); «СТОП»/«СТАРТ» record their consent; `user_preferences` stop = withdrawal.

## Customer app — `ar-amir.com/app` (built, step 1 of 4)

A web app (PWA) customers add to their home screen: bonus card with a rotating QR, balance, history, profile.
Route `apps/web/src/app/app/` (own layout, `club.css` scoped under `.aa`, the site's bakery palette; icons and
manifest in `public/site/app/`); `src/middleware.ts` lets `/app` through as is on ar-amir.com. API `apps/api/src/club/`,
shared `packages/shared/src/club.ts`, migration `20261107120000_club_app` (additive). CORS always allows
`https://ar-amir.com` + `www` (`main.ts`). Which organization: `CLUB_ORGANIZATION_ID` env, else the one non-sandbox org
with the programme on (else the oldest non-sandbox org).
- **No passwords, no SMS** (owner's decision after discussing it): the app shows a 6-digit code; the customer SENDS it to
  our WhatsApp number (a wa.me link with the text prefilled) or opens the customer Telegram bot via `?start=in_<code>` and
  shares their own contact. A message from the number typed in is the proof (`club/club-confirm.ts`
  `confirmClubLogin`, called from `WhatsAppService.onMessage` BEFORE everything else and from the bot's `onContact`).
  A code from another number is refused. Inbound messages cost nothing. **The WhatsApp webhook must be set in Meta**
  for this to work (Клиенты → Розница → «Webhook для Meta»), so WhatsApp sign-in is offered only when
  `LoyaltySettings.clubWhatsappLogin` is on (checkbox «вход в приложение клиента» on the programme card, default OFF,
  migration `20261125120000`); until then the app offers Telegram only (owner, 09.11.2026: the webhook hit Meta's
  unmet requirements).
- `ClubLoginRequest`: PENDING (10 min, code unique among live ones, secret held by the starting browser as sha256)
  → CONFIRMED → USED (= the session, collected once by `POST /club/login/:id/status` with the secret) → REVOKED (logout).
  Rate limit 5 starts per number per 15 min. Club token = JWT signed with `${JWT_SECRET}:club` naming the session
  row (`club-token.ts`): never valid on staff routes, and a staff token is not valid on `/club/me`.
- A first sign-in REGISTERS the member with consent source `CUSTOMER_APP` («Клиент (приложение)», personal data +
  WhatsApp marketing if ticked); a WITHDRAWN member who agrees again is reactivated. Staff endpoints refuse the
  `CUSTOMER_APP` source. A merged record leads to its primary; withdrawn consent → 401 with the reason.
- **Card QR** = digits only (`cardPayload`: 10-digit phone + 6-digit TOTP from `LoyaltyMember.cardSecret`, 30 s steps,
  ±2 accepted, the phone corrects its clock by `serverTime`) — a USB scanner types letters wrong under RU/KZ layouts.
  The till's scan box tries it after product barcodes (`parseCardPayload` → `GET /loyalty/members/card`).
  **No button before the scan** (owner, 31.12.2026: cashiers opened «Найти по номеру» first): the shop's scanner sends no Enter, and the
  16 digits were not in `isCompleteScan`, so they only lay in the search box, while the phone pad took their first ten as the number.
  Now `attachCard` in the POS page runs for a card scanned anywhere — the page, the search keypad, the open phone pad
  (`PhoneKeypadModal onCard`: digits < 100 ms apart are a scanner), the coupon field. Not while a payment window is open.
  Also from the top «Клиент» window (it closes itself). `isCompleteScan` returns ms to wait (0 = no code): an unknown 13-digit code starting
  with 7 waits 600 ms, as every tenth card's first 13 digits pass for an EAN-13 and a stumbling scanner was read as an unknown product.
- Backup: `club_login_requests` excluded, `loyalty_members.cardSecret` redacted (re-issued at next app open).
  «Чистый лист» keeps the sessions (members are kept).
- **Levels are BUILT** (11.11.2026, migration `20261128120000_loyalty_tiers`, additive; OFF until the owner ticks «Уровни
  включены» on the programme card, where he sets the numbers himself): FOUR levels — Бронза (`LoyaltyTier.BASE`, earns
  `earnPercent`) → Серебро → Золото → Платина (migration `20261129120000_loyalty_four_tiers`: the owner's father decided
  2 % from the start rising to 5 %, so it also set `earnPercent` 1 → 2 on existing rows) by the
  member's OWN spend (consignment and returns taken off, merged records counted) over a rolling `tierWindowDays` (90);
  defaults 30 000 ₸ → 3 %, 75 000 ₸ → 4 %, 150 000 ₸ → 5 %, a level reached is kept at least `tierHoldDays` (30). Nothing is scheduled:
  `loyalty/loyalty-tier.ts` `memberTier()` works the level out whenever the member is looked at or buys and remembers only
  `LoyaltyMember.tier` + `tierHeldUntil`; pure rules in shared (`loyaltyTierBySpend`, `resolveLoyaltyTier`,
  `loyaltyTierDto`). A purchase earns the percent of the level the member CAME with (the sale that crosses a threshold
  still earns the old percent); the first purchase keeps its own rule (welcome bonus / first-purchase percent). Shown on
  the till's member block, the member card, the app (card label + «Ваш уровень» with what is left) and the poster
  (a row Бронза 2 % · Серебро · Золото · Платина with their percents, no sums — printed paper outlives a threshold change). Spec `loyalty/loyalty-tiers.spec.ts`. The thresholds are the owner's to choose (he was asking his family). A new settings field must ALSO go into `UpdateLoyaltySettingsDto` — the global `ValidationPipe({whitelist})` silently drops undeclared fields (the «Уровни включены» box did nothing on 11.11.2026 because of it; the spec now pushes the level fields through the same pipe).
- **App notifications (Web Push) are BUILT** (11.11.2026, migration `20261130120000_club_push`, additive; free of charge):
  `loyalty/club-push.service.ts` (`ClubPushService`, `web-push` library). The server's VAPID key pair is DERIVED from
  `JWT_SECRET` (nothing to configure or store; the app re-subscribes if the key changes). A phone = a
  `ClubPushSubscription` row (unique endpoint; it follows whoever is signed in — the app re-posts it at every opening;
  excluded from backups; 404/410 from the push service deletes it); a notice is claimed once per member+key in
  `ClubPushNotice`. Endpoints `GET /club/push/key`, `POST /club/push/subscribe|unsubscribe` (club token; only the browsers'
  own push hosts are accepted — the server sends requests there). Worker `public/app/sw.js` (scope `/app/`, the page is
  `/app`, so the code waits for ITS registration, never `serviceWorker.ready`). In the app: an offer on the card screen and
  a section in «Профиль» (`_components/push.ts`); iPhone only once the app is on the home screen. «Профиль» has NO «Выключить» (owner, 25.11.2026: keep notifications on) — only «Включены» + what they bring, or «Включить»; the phone's settings still switch them off. **Channel order is now
  app → WhatsApp → Telegram** (`CustomerBotService.viaPush`, decided before sending, one channel per notice): purchase,
  return, expiring points, birthday, owner's manual message, plus «Новый уровень» (`recordSale` returns `tierUp`,
  `notifySale(detail, tierUp)`). Verified with a fake transport (`club-push.spec.ts`) and in a browser with the push
  service stubbed; the FIRST real delivery to a phone is still to be seen on the owner's device.
- **Chat in the app is BUILT** (11.11.2026, migration `20261201120000_club_chat`, additive): `loyalty/club-chat.service.ts`
  (`ClubChatService`), tables `ClubChatMessage` (IN = from the customer, OUT = ours; kind TEXT / NOTICE / BROADCAST;
  `readAt`; unique member+`noticeKey`) and `ClubChatBroadcast`; both KEPT by clean start and included in backups. App: a
  4th tab «Чат» (`app/_components/chat.tsx`, polls every 12 s, unread badge from `ClubProfileDto.chatUnread`,
  `/app?tab=chat` and the worker's `aa-open` message open it), `GET/POST /club/chat` (30 messages / 10 min). CRM: «Чаты»
  (`/crm/chats?m=<memberId>`, unread count in the menu, `GET /crm/chats|unread|overview|:memberId`, `POST
  /crm/chats/:memberId`, `POST /crm/chats/broadcast`). Only a customer SIGNED IN to the app (a USED `ClubLoginRequest`)
  can be written to. «Рассылка» goes to a COMPUTED group only — everyone with the app, a level (when levels are on), an
  RFM group (when available) — never a hand-made list; audited `clubChat.broadcast`; each recipient gets a BROADCAST
  message + a push. **Every automatic notice is also written into the chat** (`CustomerBotService.inApp`): purchase,
  return, level up, expiring points, birthday, owner's manual message — for any member signed in to the app, whether or
  not the phone allows notifications; the push (url `/app?tab=chat`) goes only to phones that do, and only then are
  WhatsApp/Telegram skipped. Staff names are stored but never shown to the customer. `LoyaltyAnalyticsService` ↔
  `CustomerBotService` ↔ `ClubChatService` is a loop of files: both ends use `@Inject(forwardRef(...))` — removing it
  breaks boot (caught by starting the server, the app-boot spec did NOT catch it). Spec `loyalty/club-chat.spec.ts`.
- **«Добавьте на экран телефона» before sign-in** (owner, 13.11.2026: people registered in the browser and never added
  the icon): `app/_components/install.tsx` — in a PHONE's browser (not standalone, not signed in, no sign-in under way)
  `/app` shows `InstallGate` instead of the form: Android = one button «Установить приложение» (Chrome's
  `beforeinstallprompt`, caught at import; no offer within 3.5 s → the way by hand), iPhone = steps «Поделиться» → «На
  экран „Домой“» (Safari 26+ starts with «•••»), inside Instagram/Telegram = «Откройте в Safari / Chrome». NO way past it in a
  browser (owner, 14.11.2026, removed the «Продолжить в браузере» link: whoever does not install is registered at the
  till by phone); a computer gets a QR to open `/app` on the phone. Only the installed app shows the sign-in form;
  members already signed in in a browser keep working. **Android exception** (owner, 15.11.2026, a customer's phone:
  Yandex/Opera/Mi browsers make only a plain shortcut that opens in the browser, so the gate never let them in): when no
  real install offer comes, the steps end with «Значок добавлен — войти» → the form, remembered in localStorage
  (`aa.club.androidIconAdded`) so the shortcut opens the form next time. Safe on Android: the shortcut shares the
  browser's storage (unlike an iPhone home-screen app). Chrome / Samsung Internet still get the one-tap install.
  **«Значка нет на экране?» — «Войти здесь»** (owner, 17.11.2026: on many Android phones — a Huawei without Google
  services among them — Chrome said «installed» and no icon appeared; the customer was stuck on «Готово»). Under the
  «Готово» panel AND under the manual steps: a hint (browser permission «Ярлыки на рабочем столе») + «Войти здесь» =
  the same `aa.club.androidIconAdded` + the form. Android only; the iPhone gate is unchanged.
- **No registration at the till** (owner, 14.11.2026: cashiers registered by number, and such members cannot be
  reached): `LoyaltyService.register` refuses `TILL_ROLES` (403 «…регистрируется сам в приложении Ar Amir…»); managers
  still register in Клиенты → Розница. The till's member block = «Сканируйте QR-код из приложения клиента» (the scan field,
  2D scanner bought) + «Найти по номеру» (find only; a number not found says to register in the app). A «QR приложения»
  button that pushed an invite screen to `/customer` was built and REMOVED the same day at the owner's request.
  `LoyaltyMemberDto.hasApp` (lookup / card only: a USED/REVOKED `ClubLoginRequest`) — the till marks «Без приложения».
  **Switch** (owner, 18.11.2026, «на чуточку открой»): `LoyaltySettings.tillRegistration` (migration
  `20261205120000_till_registration`, set ON for existing programmes; checkbox «Кассиры могут регистрировать клиентов по
  номеру на кассе» on the programme card). While on, `register` lets TILL_ROLES through and the till's «Найти по номеру»
  / top «Клиент» panel offer «Зарегистрировать» (`allowRegister`) with the old `LoyaltyRegisterModal keypad`. Switched OFF again the same day
  (owner: «не надо, убери»; migration `20261205130000_till_registration_off`); the checkbox stays for him.
- **Клиенты → «Регистрации»** (owner, 15.11.2026: «сколько кассиры зарегистрировали клиентов по датам»; LOYALTY_MANAGE_ROLES,
  `GET /loyalty/registrations?from&to`, `loyalty/loyalty-registrations.ts`, read-only, no schema change): members CREATED in
  the period (merged duplicates left out) by cashier and by Almaty day — «Новых клиентов / Через приложение (consent source
  CUSTOMER_APP) / По номеру на кассе (AT_TILL) / Сейчас в приложении». An app member counts for the cashier of their FIRST
  sale (`Sale.createdById`), a till registration for whoever registered; no purchase yet = «Ещё без покупки»; managers /
  import = «Другое». Excel/PDF; PeriodPicker. Spec in `loyalty-analytics.spec.ts`.
  «Чеки с бонусной картой» on the same tab (owner, 21.11.2026; `LoyaltyRegistrationsDto.checks`): retail checks of the
  period (no wholesale customer) by cashier and by day — with a card of a member who joined IN the period / one who
  was in the programme before it / «Без карты», and «Доля с картой». The summary tiles sit above the tables.
- **No Telegram on the phone** (15.11.2026, three customers stuck: Safari «адрес недействителен» on t.me): while
  Telegram is the only sign-in channel, the confirm screen shows «Нет Telegram на телефоне?» with an App Store / Google
  Play link (`NoTelegram` in `app/_components/login.tsx`). The real fix is WhatsApp sign-in (Meta webhook).
- **Birthday days with a larger points limit — REMOVED (owner, 12.12.2026)**: from 16.11.2026 to 12.12.2026 points paid up
  to `birthdayRedeemPercent` (50 %) of a check around a birthday. Removed whole: the limit is ALWAYS `maxRedeemPercent`
  (sale, till, app, CRM), no «День рождения: баллами до N%» on the till, no «в дни рождения» in the app, no sentence in
  the birthday message or `/poster/rules`, no field on the programme card; `birthday-redeem.ts` is gone. The DB column
  `LoyaltySettings.birthdayRedeemPercent` stays (no destructive migration) and nothing reads it. A birthday brings only
  the gift (`birthdayBonusPoints`, 5 000), still a week early. Don't bring the larger limit back without a fresh request.
- **The customer's own birthday in the app** (owner, 09.12.2026): «Профиль» → «День рождения» (`BirthdayPanel` in
  `app/app/page.tsx`, `POST /club/me/birthday`, `ClubService.setBirthday`) — entered ONCE as a «Сам клиент» row
  (`SELF_BIRTHDAY_RELATION`; confirm «… — всё верно?» first, NO explaining lines on the screen — owner, 09.12.2026); a second try is refused by the server, the bakery
  corrects it in CRM → «Изменить». Family birthdays stay the cashier's. The 30-day rule still guards the gift. Owner's
  word the same day: NO larger points limit on birthdays (the gift of 5 000 is the whole birthday treat) — removed in
  code on 12.12.2026, see above.
- **A browser that refuses the site its storage** (12.12.2026: a customer's Android Chrome showed «Application error: a
  client-side exception» on /app): with cookies / site data blocked, READING `localStorage` throws. The root
  `AuthProvider` read it unguarded on every page, so /app and the public site went down. Now it is guarded, every read /
  write of the customer app goes through `storageGet` / `storageSet` (`lib/club-api.ts`; values fall back to memory, so a
  sign-in lasts while the page is open), the sign-in screens say «Браузер не даёт сайту сохранять данные…», and
  `app/app/error.tsx` shows «Не получилось открыть приложение» + «Обновить» instead of Next's English error. Never touch
  `localStorage` bare in code that runs on the public pages.
- **The app never sits on its logo for ever** (13.12.2026: the owner and customers saw only the pulsing logo on
  the installed app; the server and the page answered fine from here, the cause on the phones was not seen): every
  `clubApi` request gives up after 20 s (`REQUEST_TIMEOUT_MS`, «Нет связи…» + «Повторить»), and the `/app` layout has a
  plain inline watchdog — 12 s after opening, still on `.aa-splash` and the page script not started
  (`window.__aaBooted`) → one reload to `/app?r=…` (at most once a minute, sessionStorage). Note: ar-amir.com
  answers 308 → www.ar-amir.com (a Vercel domain setting, not our code); tokens live per origin.
- **«Начислить бонусы» in CRM** (client page, OWNER/ADMIN): any amount, «Начислить / Списать», a reason — the existing
  `POST /loyalty/members/:id/points/adjust` (ordinary lifetime, audited). The customer is not notified by it.
- Still not built: (3) a 2D USB scanner at the till (code done; hardware not bought).
- `/poster/rules` («Правила программы (A4)» on the programme card; owner, 02.12.2026, to print, laminate and stand by
  the till): the same look as `/poster`, seven numbered rules + the levels with thresholds + a small QR, every figure
  read live from `/club/info` (`ClubProgrammeDto` got `welcomeBonusDelayDays`, `birthdayBonusDays`,
  `birthdayRedeemPercent`, `tiers.holdDays`). Unlike the QR poster it DOES print sums — reprint after a settings change.
- `/poster` (link on the programme card): ONE A4 design — warm paper, gold hairline frame, Tenor Sans, «Бонусная карта»,
  no slogan, no photo. The owner rejected photo posters, red fills, sage, Cormorant/Playfair titles and slogans.
  The app card's default colour is terracotta (sage stays a choice); do not default to sage anywhere.

## «Новое приложение» — design demo `ar-amir.com/app/demo` (09.12.2026)

A competitor (Samal Cakes, Уральск) shipped a customer app with a cake showcase, a raffle, a floating QR and a shops
map; the owner wants ours «намного лучше». `apps/web/src/app/app/demo/` (styles scoped `.nx`, inside /app's fonts) is a
tappable DEMO — no login, no API, every figure an example: a splash with the bakery logo, «Главная» (hero «Только что
привезли» + rail «Сегодня привезли» with times, level strip, «Огонёк» tile → /app/igra, «Торт на заказ» sheet),
«Витрина» (chips, photo cards with «сегодня 09:40»), product sheet («+N баллов» by level), «Карта» (brushed-metal level
card Бронза / Серебро / Золото / Платина with a moving light and tilt; chips switch the level in the demo), floating
«QR + баланс» pill → QR sheet, «Профиль». Owner's words: «сегодня привезли» first (NOT stock availability — the counts
are not exact enough), no 2ГИС for now, the floating QR and the premium level card are a must. Product names/prices are
real; the 12 photos in `public/site/app/demo/` are Higgsfield stand-ins (0.75 credit each, on cream `#f7e9da` = the
tile colour) until he sends his own. Owner's remarks (09.12.2026), applied in the demo: NO times of delivery on products (a morning time read in the evening
looks stale) — a product only carries «свежее сегодня»; the hero «Только что привезли · N минут назад» is meant for the
first hour after a delivery only; the home shows CATEGORIES with their real counts («Торты · 36 видов», «Все 180+
товаров»), never a short rail of a few products (people would think that is all there is); «Торт на заказ» is OUT for
now (too much work for cashiers and confectioners). The splash is NOT the logo (owner, 09.12.2026: «выглядит дешево»): black only, no photos or video (owner: like Samal Cakes' cherry, but our own idea) — the owner PICKED «надрез» out of three (honey drop / score / falling letters): a baker's gold score slashes across, glows open like a crust in the oven, settles into the line under «Ар Амир», which rises out of a blur with one warm glint, «Дәстүрлі наубайхана» in gold, fade at ~2.9 s, a tap skips (canvas `ScoreName`, a pure function of time). Rejected before it: a drawn wheat ear («дешево»), photos with embers («убери фотки»), powdered sugar settling into the name (too long for every opening). Lesson: show him 2–3 variants side by side, not one at a time. Home screen (owner, 10.12.2026: a random «Только что привезли» product such as самса made the app look like a plain bakery, not a confectionery + bakery): the hero is a slowly sliding showcase of hand-picked beautiful products (`SHOWCASE`, cakes first; in the real app a mark «на главный экран») — he PICKED it (variant «А») over two halves «Кондитерская» / «Пекарня» and round «stories» + «Торт недели». His word (10.12.2026): change it in the DEMO only, do not roll it out to the real app. On 13.12.2026 he disliked it and was shown three other homes (a black-and-gold showcase, «Моя карта» first, «Время дня» by the hour) — he rejected all three («не зашло ни один») and asked for the showcase back (code in commit 96fc908 if ever wanted). The showcase now shows every product WHOLE (owner: photos did not fit the frame): `object-fit: contain`, no zoom or breathing animation, one slide per frame (neighbours do not peek), the photo's edges faded by a mask so its cream square does not show. The game is right UNDER the showcase (owner, 13.12.2026: few people scroll down). `PlayCard` went through two rounds the same day: a strict chocolate/gold card was «слишком деловой»; he liked the OLD orange tile, only «пустовато», and wants it to feel like «переход в другую реальность» without overdoing it. Now: the old orange glow + slowly turning light rays, rising embers, three game cards floating over a glowing flame, «Огонёк: 3 недели подряд», week pips, a «Играть» button; a second look `?game=oven` = the same seen through the arched mouth of a bread oven on dark clay. Mascot (his idea: a four-tailed fox; kawaii was rejected as not fitting the bakery): three storybook-gouache samples by Higgsfield `gpt_image_2_6` — a corsac (steppe fox) baker with a loaf `ccc5c19d-…`, a four-tailed fox whose tails glow like oven embers `8dd2e217-…`, an ember spirit in a clay oven on a loaf `fd7fed38-…` — rejected as «ретро, как в старых мультиках». Then three MODERN looks of the same fox with ember-tipped tails: 3D animated-film `2988a89c-…`, flat vector app mascot `f7a89abc-…`, matte designer vinyl toy `69493455-…` — all rejected; foxes dropped («забудь про лиса»). The mascot is now the «огонёк» itself (his word, 13.12.2026), six looks: glossy 3D drop `5baa76bb-…`, 3D baker with toque + bun `3fa9864e-…`, amber caramel glass `a1d54b04-…`, glowing bread-roll ember `bc702273-…`, felt plush `e984b7e1-…`, flat vector `0798a9ed-…` — rejected: all «пухляши», a chubby mascot is anti-advertising for a confectionery (keep any mascot SLIM). Slim round: candle flame on a striped birthday candle `d9db85f1-…`, flame ballerina `37d52cfb-…`, gold-foil line `2f4c9854-…`, amber sugar-glass figure `82c8fb5c-…`, flat vector slim `5ac6dbd1-…`, candle flame on a slice of honey cake `e18a8417-…` — rejected angrily («скелетские», «у огонька пол появился», «смотреть противно»). Mascot hunt STOPPED: no more mascot samples unless he asks and brings a reference he likes; never give a flame a body, limbs, gender or a human figure. He then asked for a few more styles anyway, kawaii included (13.12.2026) — flame ONLY, no limbs: kawaii sticker `f47dc590-…`, pastel kawaii `13185034-…`, paper-cut `14589d49-…`, neon `82113a32-…`, enamel pin `41fa9912-…` (a matte 3D one `733c837a-…` came out an unfortunate shape and was not shown); his pick is awaited. 15.12.2026 he said the slim ones looked awful BECAUSE they were made thin: «каждое моё уточнение… разрушаешь с обратной стороны». LESSON: a remark means move ONE step, never to the opposite extreme («не пухлый» = ordinary proportions, not skinny). Shown then: ordinary fire-emoji proportions in the cards' own style «А» (reference = croissant job): plain flame `5f113c12-…`, flame over a loaf `ed1e2cc2-…`, winking flame `2fd49ecb-…`. He dropped flames altogether the same day («эти огоньки вообще не собираюсь вставлять… другой маскот, не огонёк») and gave FULL freedom, no reference («сам почувствуй»). Reasoning used: a mascot that is ours and no other bakery's = an animal of the Kazakh steppe, drawn in the new logo's own colours (chocolate brown, burnt orange, cream) with the logo's small white toque, in ONE modern app-mascot style (flat shapes, soft shading, no outline, big eyes; natural proportions; no lashes / bows / clothes) so he judges the character, not the style. Never a rodent (a mouse in a bakery). Shown: «Қарлығаш» a barn swallow with a wheat ear in its beak `7534a92c-…` (my pick: a swallow's nest on a house means құт / береке, its real colours ARE the logo's, slim by nature), «Ботақан» a camel calf `8ea12cc1-…`, «Киік» a saiga calf sniffing warm bread `6c8a397c-…`. His word (15.12.2026): the saiga's STYLE is right (soft flat shading, big eyes, white toque, three curls of bread aroma, sniffing pose), the saiga itself is not. Same style, reference = `6c8a397c-…`: foal «Құлыншақ» `fbdcd0fe-…`, snow leopard cub «Ирбис» `87e6ea62-…`, lamb «Қозы» `ae38947d-…`, bear cub «Аю» `51cb0535-…`. His next word: they must look AT the viewer, not to the side, and stand on TWO legs with two arms like cartoon characters («немного сюрреалистично»), other animals. Shown (same style, front view, holding bakery things): hedgehog «Кірпі» with a loaf `281d6cd0-…`, hare «Қоян» with a rolling pin `c6a7ec7b-…`, snow leopard «Ирбис» with a tray of buns `939bb5f0-…`, red panda with a slice of honey cake `dcdbc2ee-…`; his pick is awaited. **Then (18.12.2026) the owner made his OWN mascot in ChatGPT** — a cream winged fawn-dragon baker with golden antlers, a white toque and a brown apron (character sheet + six bust poses) — and asked whether we can animate it; I showed it animated by CODE, free: `ar-amir.com/app/igra/maskot` (`app/app/igra/maskot/`, `.mk` inside `.gd`; pictures in `public/site/app/igra/maskot/`, cut out locally with rembg `isnet-anime`, ~330 KB). The greeting pose is split into layers (body, two wings, tail — pivots in `maskot.css`) plus a hand-made closed-eye frame (`body-blink`), so it breathes, flaps, swishes and blinks; the other poses (cake = new card, gift, whisk = flame, dream = misses you, tea) pop in with a squash, jump and get sparkles / confetti / hearts / flames / steam drawn by code; a tap on it makes it jump. It stands behind a drawn bakery counter, which hides where the bust pictures are cut off. Higgsfield had 94 credits then (a 5 s 720p clip = 35). He rejected that (body hidden behind a counter, the motion), a full-body dragon (too long) and a round avatar frame («уродливый кружок»), and on 18.12.2026 PICKED a different character of his own: **«The Bakery Griffin»** — a cream-and-butter-yellow owl-like griffin with a red scarf and a wheat badge, compact (≈ 3.5 heads), shown WHOLE, no frame. Its poses were cut from his sheet and upscaled 4× LOCALLY, free (Real-ESRGAN `x4plus_anime_6B` on CPU through torch, then rembg), into `public/site/app/igra/sova/` (front, hug, gift, cake, tray, bag, coupon; ≤ 600 px webp, ~390 KB). `Mascot` in `components/game/parts.tsx` now draws it (moods hi / worry = front, joy = hug, gift, cake; `size` is the width), so both `/app/igra` and `/game-preview` show it. ANIMATED (owner: «как прилетел и так далее», 18.12.2026): three Seedance 2.5 480p drafts, 15 credits each (jobs `66fc3def-…` arrival: start = empty green, end = the front pose; `f59f0e57-…` idle loop; `805f285e-…` gift loop; start = end frame), made on flat chroma green `#00b140` and keyed locally (numpy, despill) into transparent animated webp in `public/site/app/igra/sova/live/` (~1.1–1.5 MB each, 15 fps). `LiveMascot` (parts.tsx): «home» = the arrival once, then the idle loop (both cropped to ONE shared box so the switch does not jump; the timer starts on the image's load), «gift» = the gift loop with a soft fade at its bottom (the clip comes close to the camera). The cake screen is still a still picture. ~49 credits left. Owner's remarks the same day, fixed: (1) the arrival «вылезает из невидимого квадрата» — the clip's first 13 frames had the bird cut by the VIDEO's own edge; they are dropped and the swoop in from the top of the screen is CSS (`gd-fly-in`, 0.75 s) over the rest; the arrival gets a unique address per visit and is put on screen only after it loaded (an animated picture plays once per IMAGE, not per <img> — an SSR'd or cached one was already over or never started); 8 s without it → the standing loop. (2) «качество хуже» — every frame upscaled 4× LOCALLY with Real-ESRGAN `realesr-animevideov3` (CPU, ~3 s a frame, script idea: extract at 15 fps → upscale → Lanczos to 960 → key green → crop to one shared box), no credits spent. Files now: home clips 480 px (~1.7–1.9 MB), gift 600 px (~3 MB). (3) his iPhone recording: a jerk 2–3 s after landing, and the flight «капец быстро» — Safari reads a webp's loop count as REPEATS (loop=1 played the arrival twice) and the arrival ended on a wings-spread pose the idle loop does not start with. Now the arrival = clip frames 13…39 only, ending on the blink with wings down that matches the idle loop's first frame, its LAST frame held 30 s (never a second play), flight frames 90 ms (slower) and the CSS swoop 1.6 s; at 2.3 s the idle loop is laid OVER the held frame and the arrival is removed 0.4 s after the idle one loaded (no blank frame); the idle loop starts after its own blink (frames rotated by 7) so there is no double blink. Arrival 0.76 MB. Checked on his iPad recording: smooth. (4) his iPad: a light outline of spread wings behind the landed bird for 2–3 s, still there after re-encoding the clips with whole frames. The webp files are clean (checked pixel by pixel) — Safari itself drew the traces (an animated image flying under a CSS transform with a second animated image over it). So «home» is NO LONGER an animated webp: `LiveMascot` draws it frame by frame on ONE <canvas> from still sprite sheets `public/site/app/igra/sova/live/sheets/` (`arrive.webp` 27 frames, `idle-1|2.webp` 38 + 38, 480×444 frames, 6 a row; `clearRect` + `drawImage` per frame, requestAnimationFrame), arrival → idle on the same canvas, the CSS swoop on its box; a failed load shows the still `Mascot`. (5) his next word: the tail vanished abruptly at the hand-over (the arrival ended with the tail out, the idle loop started without it). Now the arrival = clip frames 13…33 (21 frames × 90 ms), its last pose (wings spread, tail out) matches the idle clip's frame 19, and the idle sheets start at frame 20 (found by comparing every arrival frame with every idle frame, shape and colour). (6) the cake/points screen is alive too (owner, 19.12.2026): one more Seedance 480p draft, 15 credits (job `21c496e8-…`, start = end = the cake pose on green, a hop + the cake held out + a closed-eye smile), upscaled and keyed locally like the others, `CakeMascot` = an endless canvas loop from `sheets/cake-1|2.webp` (76 frames of 480×461, 67 ms; the still `Mascot mood="cake"` stands in until they load; `LiveMascot` home fetches them early). ~34 credits left. Gift stays one animated webp (`gift.webp?v=2`, whole frames). Not verified in Safari from here (no WebKit). The game widget keeps its plain drawn flame (the strawberry cake stays until he decides). The header logo is his new red «ar amir» with a cart (`public/site/app/demo/logo-red.webp`) — demo only; the real app icon and the website still carry the old one. NOTHING of it is in the real app yet. The real «Сегодня привезли» would read the
bakers' posted notes per point (a public read needs its own endpoint). A raffle like the competitor's needs a lawyer's
word first. Kazakh language: asked for by the look of the competitor, not built (the toggle in the demo is a stub).

**Three new game concepts were shown on 31.12.2026 and ALL rejected; the demo is back to what it was** (owner: «убери все что сделал новое, верни
старую, потом подумаем»): stickers for purchases; «Своя пекарня» (goods bought appear in one's own shop, animal guests buy them — «зачем мне угощать
ёжика, большинство эгоисты»); «Свой торт» (a 3D cake of one's own, layers from purchases, a contest — commit 40fe1dc, reverted whole). Don't
bring any of them back or start another concept unasked. «Три в ряд» was never to be thrown out: what he names is an example, not an order.

**The general clean-up of the demo (26.12.2026, owner: «исправляй свои косяки… доведи до совершенства, только потом скинь ссылку»).**
`/app/demo` + `/app/igra` are now one thing; what a fresh session must know:
- One invented customer for both: `components/game/demo-state.ts` (localStorage `ar.demo.v8`) — flame, points, the dessert, recipes,
  coupons, history. The two used to show different flames (3 and 6 weeks). The game has a way back («‹»), the splash plays once
  per opening, not on every return.
- The shelf = 48 goods with the owner's pictures (job ids: `docs/PRODUCT-PHOTOS.md`) (`demo/products.ts`, `public/site/app/photo/<id>.webp`, `-s` small, `-hero` = the same
  picture with its own background carried outwards so the frame has no seam), prices of the Тәуелсіздік point read 28.12.2026,
  sizes (целый / половина / кусок) in the product sheet, a search. A size may carry its own photo (`sizes[].photo`): every «Половина» (turned ~30°, never straight from the front) and «Порционный» (a wedge) has one since 28.12.2026. «Три шоколада» wears a New Year tree — change after the holidays. «Жаңа жыл» leaves `SHOWCASE` once the holidays are over.
- The card's QR + balance stands in the MIDDLE of the bottom bar (was a floating pill over the page, it covered products and
  buttons). All bottom sheets = `demo/sheet.tsx` (pull down, Escape, cross). No Kazakh switch until there is a translation.
- `.aa button { font: inherit }` outranks a single class: in `demo.css` every rule is written `.nx .nx-…`.
- Eight cards were redrawn FROM the pictures of the real goods (frambini, patyr, borodinsky, nut-bun, bun, vatrushka, samsa,
  pirozhok; style reference = the croissant job `52731b3d-…`); same file names, so `Art` adds `?v=2`.
- **«Три в ряд» was thrown away and built anew the same day** (owner: «дешевая игра… Township, Homescapes… нам нужен шедевр… чтобы
  вообще нигде лагов не было»). All of it is `igra/m3/`: `engine.ts` (`Board`, rules only, no drawing: 60 ticks a second, pieces fall
  independently, a swap is allowed while others still fall; rocket = 4 in a line, plane = 2×2 square (flies to the goal), bomb = L/T,
  rainbow donut = 5; tap or swap fires them, every pair combines; crate / chocolate that grows / ice / jam; holes in the board),
  `view.ts` (two canvases: a still board and a live layer; every picture cut ONCE to its final pixels; no React, blur, shadow or filter
  while the board moves; `window.__m3` with `?probe` for tests), `sound.ts` (all sounds synthesised in code), `levels.ts` (40 levels +
  the later ones again), `level.tsx` (the level screen, three helpers, one of each a level),
  `game.tsx` + `progress.ts` (localStorage `gd.m3.v6`).
- What the stars are FOR (he asked «что выиграют? ничего?»): they rebuild the player's own bakery, 8 steps, 46 stars
  (`TASKS`, pictures `public/site/app/igra/m3/room0…8.webp`). After the 8th step comes the terrace, see below.
- Moves and star scores are never typed by hand: change a goal, run `node tools/m3-balance.js 180` from apps/web (~1 min; a middling
  player: first levels ~97 % won, every 10th ~45 %); it writes `BALANCE` in `m3/levels.ts`.
- Pictures: Higgsfield `gpt_image_2_6`, ~11 credits: pieces `2fc472a2-…` (the style reference), power-ups `25a9304b-…`, obstacles
  `28d05097-…`, room ruined `68a90e91-…` / finished `e1b9dc60-…` / without furniture `ed868820-…`; the steps between are cut from these.
- **The pieces are OUR goods since 27.12.2026** (owner: strawberries and blueberries are «не наш вайб»): клубника в шоколаде, самса, лимонад
  «Киви-лайм», «Картошка» in a blue cup, «Фрамбини» as a slice, «Облако» — glossy, no kawaii faces (jobs `d746a23a-…`, `f49489db-…`; ~6
  credits with the rejected sheet). Rejected: products painted in colours they do not have (a green croissant, a violet vatrushka — «неестественно»),
  a second dark piece beside «Картошка» (one is the most), «Фисташковый торт» (it is in the catalogue but not baked — check sales before drawing
  a product), a light-blue board («не видно ничего»). The board stays plum. The lemonade had no sales on 27.12; a strawberry milkshake is drawn
  in the same sheet if he wants it instead.
- **Pieces since 27.12.2026, evening (owner's remarks):** five kinds a level: strawberry in chocolate (the only red one), «Облако» with VANILLA cream (pure white stood out of the warm
  set), a «Три шоколада» slice, and baked goods that change from level to level (`goodsOf` in `m3/levels.ts`: vatrushka, nut heart, poppy bun, croissant). Never two red pieces together —
  the «Фрамбини» slice was taken off the board for that (it stays a recipe). He threw out the lemonade, the samsa and «Картошка» («фигово выглядят») — don't bring them back; the last two left
  the recipe book too. Made free by scripts: goods cut from our own product pictures (`tools/bake-art/pieces-cut.py`), the chocolate slice repainted from the drawn «Фрамбини»
  (`pieces-chocolate.py`), the atlas (`pieces-atlas.py`; 6 × 4 cells). A word over the board fits itself to the screen (`View.say`: two lines, then smaller letters).
- **The «Три шоколада» slice is gone too (owner, 27.12.2026: «не нравится»)**: its place on the board is a slice of the NORWEGIAN cake, and the croissant is half dipped in chocolate
  (both from one sheet, job `302eb436-5137-4c67-aff1-d699b766deeb`; `pieces-chocolate.py` is no longer used).
- **The nut heart and the poppy bun are gone (owner, 28.12.2026: «выглядят немного уродливо»)** — from the board and the nut bun from the recipe book too (its locked place = «Сан-Себастьян»). Instead: the
  green PISTACHIO dessert and the golden ORESHEK with caramel (two golden ones never meet). Sheet job
  `62ff43ac-919f-4334-959b-7d9b769bebce` also holds a tiramisu cube and a banana-chocolate slice, unused. LESSON: a piece cut from a photo goes muddy at 44 px; draw it, and give each its own COLOUR.
- **TWELVE goods, never more than five on a board (owner, 28.12.2026: «ещё больше фигур… что думаешь сам?»)**: the best games keep few kinds (Royal Match: four) and get their variety from
  obstacles, so the board stays at 4–5 and the ASSORTMENT grew: + tiramisu, banana in chocolate, strawberry roll, honey cake, pistachio cinnabon (sheet job `9a2afbe2-cd6b-415e-b903-69f039cab21b`). The mango of
  that sheet is OUT («у нас нету никакого манго»). **His rule the same day: «за один заход только те, что отличаются»** — so in `SETS` / `FOURS` (`m3/levels.ts`) no two of one COLOUR (red, green, golden, chocolate)
  and no two of one SHAPE (wedge, cube, round bun, spiral) stand together; `tools/bake-art/pieces-pairs.py` checks every set (also: the two most alike ≥ 24) — run it after any change. Goods are only skins:
  goals name a PLACE in the set (FIRST … FIFTH), so moves / BALANCE do not change. Atlas 6 × 4 cells (`?v=8`). Missing colours (blue, violet) were OFFERED through packaging of real goods — cappuccino in a blue
  cup, berry lemonade, trifle in a turquoise cup, a violet gift box (sample sheet job `c374d883-bac7-4046-9929-34f8a6de25a6`); NOT in the game, his word is awaited.
- **The honey cake is gone, a Spanish cheesecake and a «Наполеон» came (owner, 30.12.2026: «медовик смотрится фигово»)** — THIRTEEN goods. He wants SLICES on the board, never a whole cake (a whole
  cheesecake was drawn first: «кусочек только, а не целую»). Jobs: napoleon = bottom left of `38e7b85b-76bd-47bf-bf1a-474edf58d513`, cheesecake `e190741c-3dff-4b50-9d4c-a170fb7f0696`. The atlas has 5 rows now (`ATLAS_ROWS`, `?v=9`).
  The honey cakes stay on the app's shelf: they are sold.
- A recipe's picture must show what is given: «Кусочек «Фрамбини»» stood under a photo of a whole cake. `frambini-slice.webp` is made from his photo of a real slice (a triangular wedge since 28.12.2026). In the app and the game a slice is called «порционный», never «кусочек» / «кусок» (owner, 27.12.2026). The gift is always the dessert the customer chose, never one for all.
- **A «judge» played the game (owner's yes, 30.12.2026: «как закончит, сразу исправляй самое плохое»)**: a fresh agent that did not build it plays on phone screens and lists the ten worst things. Fixed the same day: a win is
  saved the moment the goals are met (`onWin` before the finale; `Progress.owed` = the ingredient still to go into the dessert, put in at the next look at the bakery); the finale is one salvo without new power-ups (≤ ~6 s, it used
  to run up to a minute) and a tap ends it with the same score (`Board.rush`); leaving a begun level asks; the phone's «Back» goes one step up (`igra/back.ts` `useBack`: any new sheet or layer must call it); the lessons draw the real
  figure with that board's goods; the tower gets faster; a new thing in the room is shown with everything in front of it out of the way; a newcomer starts at LEVEL 1,
  with the room half ready (`START.free`). Stars after the terrace (~level 45) have no use yet.
- **«Гость дня» — why one comes back tomorrow, free for the bakery (owner's yes, 30.12.2026)**: `m3/guests.ts` (pure rules) + `guests.tsx`. One animal guest a day beside the stand with a wish; serving them = a level of their own
  (`GUEST_LEVELS`, the favourite is always FIRST; balance: `node tools/m3-balance.js 200 --guests`, ~88 % won, unlimited tries) → up to 3 stars for the repair and their card in the album «Гости» (12, up to 3 hearts each = 36 days);
  then only the SHADOW of tomorrow's guest with «Завтра» stands there. A missed day loses nothing, nothing real is given. First guest only after the first level won. They are served by a tap on them.
  Kept in `Progress.guest / friends / extra / shift`; «новый день» under the game is a demo button. Guests' pictures: `public/site/app/igra/guests/` (`tools/bake-art/guests.py`, job ids there; drawn from the griffin as the style reference).
- **«Башня торта» redrawn (owner, 30.12.2026: «не такие красивые торты… качественно, профессионально»)**: every layer is a drawn picture of a real cake (`m3/layers.webp`, 8 kinds, `tools/bake-art/tower-layers.py`, jobs `1c90d562-…`,
  `90394eca-…`); a cut shows the very place of the cake it went through (`Layer.off`), each piece is painted once (`Paint.piece`) and only moved; a cake lifter carries the layer, its shadow shows where it would lie; a won tower gets a
  strawberry on top and the camera steps back to show all of it. No gradients made per frame. `/game-preview` uses the same component with the old rules.
- Smoothness rules learned here: a sprite sheet takes width × height × 4 bytes once unpacked (the griffin's were 36 MB each — now ≤ 28,
  «-s» files, 15 wake-ups a second, resting off screen; the gift clip is sheets too); no `backdrop-filter`, `mix-blend-mode` or
  animated `filter`/`box-shadow` on the demo. The black strip under the game was the page behind it in a phone's dark mode
  (`html:has(.aa)`); `.gd` now sets its own. Full-screen layers (`OnTop`) must find their host on the FIRST render.
- «Башня торта»: «Идеально» is wider (2 % of the field).
- **The system: the customer BAKES A REAL DESSERT (27.12.2026, second version of the day).** The first version did his idea word for word (energy, a «За призы»
  button, a cup with a rating) and he was not happy: «я ведь идею сказал, а не инструкцию… режиссёр не я, а ты». **He handed the game over to me: I direct,
  he says whether it is good. An idea of his is a hint, never a spec: research how the best do it, then make my own decision.** What decided it: Dodo Pizza's match-3 with
  a rating and a flat by the sea as the prize — 162 000 people, 1.9 games each in four weeks (vc.ru/marketing/318304); Pinduoduo's orchard, where a tree grown
  in the app comes home as a real box of fruit — 60 M a day. So: buying brings the dessert's next ingredient (`BAKE_SHARE` 4 % of purchases at shop price
  = its price ÷ 0.04 split over its steps), a level won puts it in and the dessert grows on the stand, a finished one is a coupon for the real thing (or is given to somebody).
  NO energy, lives, rating, cup or prizes for a score. Everybody gets it, no luck (no lottery question), the cost is ONE percent, and a forged
  score is worth nothing — so the server does not have to replay moves. A recipe opens with the first purchase of that product (this is what the collection became).
  Told to him, his yes to the 4 % and to replacing the server's sets / gifts is AWAITED; nothing of it is on the server.
- **Purchases decide HOW MUCH is given, playing decides HOW FAST (30.12.2026; he asked to tie the game to a real advantage without a loss and gave full freedom).** `demo-state.ts`: an ingredient's road = price ÷ `BUY_SHARE`
  (3 %) ÷ steps; every level won takes `WIN_WORTH` (100 ₸) off it, a guest of the day `GUEST_WORTH` (300 ₸), at most `PLAY_PART` (40 %) of an ingredient (`Bake.play`, gone when it arrives) — so a gift costs 3 % of the purchases of
  somebody who does not play and never more than `BAKE_SHARE` (5 %) of anybody's; without purchases nothing real comes however much one plays. Energy exists only as a BONUS: a purchase heats the oven for 24 h (`hot`, chip «×2»), stars and
  tenge of a win count twice; nothing ever runs out. The bigger gift is opened by achievement: порционный «Фрамбини» with the finished terrace (`Recipe.room` = 17), no longer with a first purchase. The two percents are a proposal: for the
  real app they need his yes.
- **THE SYSTEM NOW (rebuilt 01.01.2027, evening; everything in this section that speaks of ingredients, a dessert baked step by step, recipes, ten stars = a gift, guests or nine rooms describes
  what was before).** His words: no limits («ненавижу ограничения»), «человек должен расти в игре, уровни как в Clash Royale», «за 5000 получаешь ватрушку — хуйня», gifts from a bun to a whole cake, privileges that grow,
  «казино, только халяльное»; do not ask, make it and show it finished. Blanket permission for the DEMO (`/app/igra`, `/app/demo`): «я разрешаю тебе все, перестань спрашивать». A game about a real family running
  the bakery was offered and refused (lawyers). HIS SHOPS ARE IN АКТОБЕ, not Уральск (Уральск is the competitor Samal Cakes).
  - **Two roads without an end.** (1) *The road of gifts* (`components/game/demo-state.ts`, key `ar.demo.v10`): ears of wheat «колоски», 1 per 100 ₸ bought + some per win; gifts come one after another with NO minimum check
    (`FIRST` 20, 45, 90, 150, 180, then a whole cake at 420; later `SHARE` 2.7 % of the raw cost), every 6th is a WHOLE cake; playing covers at most `PLAY_PART` 40 % of a gift; for 24 h after a purchase a win counts twice.
    (2) *The player's level* (`m3/progress.ts`, key `gd.m3.v8`): stars of both games; titles Ученик … Легенда, then «Легенда II…» for ever; a title gives more ears a win and a perk; every level adds to the
    bakery, every 5 open the next place of the world (`m3/places.ts`: 62 places = 20 by day from «Ақтөбе» to the Moon, 7 Наурыз, 18 by night, 17 winter; then again with ★2).
  - Also: wins in a row put power-ups on the next board, three tasks a day, a weekly league (rivals INVENTED, said so on the screen), a stock of helpers, endless self-made match-3 levels (`made` / `levelAt` in `m3/levels.ts`,
    weighed in `m3/bank.ts`: `node tools/m3-balance.js 64 --bank=360 --keep`, ~1 min; a layout longer than 42 moves or lost too often is laid out again).
  - Money, simulated on the real purchases of 525 card customers over a year: gifts cost ~3.2 % of purchases in raw materials (9 % at shop prices), ≤ 4.3 % if everybody plays. The first whole cake = ~90 000 ₸ of purchases, ~54 000
    with full play. His 500 000 ₸ for a cake is far too much: a honey cake costs us ~1 000 ₸ in raw materials.
  - Screens: `igra/road.tsx`, `world.tsx`, `league.tsx`, `place.tsx`, `bits.tsx`, styles `path.css` / `bits.css`; whatever opens over a page goes through `OnTop`. `.hx-table` and `.nx-open__stand` share their `bottom` (the stand
    flies from the app into the game). Pictures: `public/site/app/igra/world/`, `goods/` (`tools/bake-art/world.py`, job ids there). Cinnabon, muffin and coffee are drawn only — no photograph yet.
  - Perks named in the titles (new goods first, a cake with one's name, a place of one's own, a name on the wall) and the gifts themselves must be kept by the shop: his word before real customers see them. No chance, no lottery
    (an ИП may not hold one), no hidden price of a win — children play.
  - **His remarks after playing it (01.01.2027: «сейчас я что-то вижу»), all done the same day.** (1) THE WORLD is a climb through the sky from island to island, like Clash Royale's arenas (`world.tsx`, `isle()` / `skyOf()` in
    `m3/places.ts`, 62 pictures `public/site/app/igra/isle/`, `tools/bake-art/isles.py`, style reference = the yurt, job `9c1f62e9-b6a7-4b3e-a1e1-4ecf8e717872`; night / winter / Nauryz are edits of the day picture). Only TEN places ahead are shown
    («не надо все показывать»), clouds «Новые земли» above them; the road of gifts shows this six and the next. Both still have no end. (2) The two roads feed each other (he asked whether they were «две разные миры»): a gift received =
    `GIFT_STARS` stars, a new level = ears for one win (inside `PLAY_PART`). (3) Words over the board are ONE line and short («Вкусно / Вкуснота / Объедение / Шедевр / Победа»). (4) A gift is a card dealt face down that turns over
    (flat `scaleX`, no 3D); the drawn good turning into a photograph looked wrong to him. (5) The tower's top layer vanished when the camera stepped back: what is off the screen depends on the zoom. (6) The coupon shows the whole photograph.
    (7) Win / level screens stand on the blurred bakery with outlined titles instead of a flat orange. The puffy buttons STAY: he weighed plain ones and decided they would spoil a game.
  - **Level badges, the rooms and the levels of «Башня» (01.01.2027, fourth round).** (1) `Badge` = a soft BLUE STAR with a white number (the owner's pick from six drawn «as in Township», 01.01.2027):
    one shape and one colour for every level, only the number changes; the level's bar is blue too. Star without its number =
    `public/site/app/igra/level-star.webp` (`node tools/bake-art/level-star.js`), the number is SVG text over it (`bits.tsx`). Thrown out before it: star-shields with wings,
    a flat scalloped badge, a puffy ten-pointed biscuit star, a baker's hat, eight badges of mixed materials. What worked: show REAL examples from the best games first, he names one, then variants
    as a picture shown on the real screen, and only after his word into the demo. Never a gold star (that is what wins bring).
    A heavy Clash-like face on the whole game was stopped at once: texts stay Nunito. Never a picture of a pastry as the badge: one would take it for a gift.
    **No dirt and no ruins — but the warm rich light STAYS** («от грязи я бегал, а не от темноты»: pale bright empty rooms were wrong too; «верни, как было»). A place begins as the finished picture
    without its counter, tables and flowers, in the SAME light, its oven burning (`world/o<n>.webp`, jobs in `tools/bake-art/world.py`); every level puts a thing in (`world/p<n>-<1…4>.webp` by
    `tools/bake-art/steps.py`: boxes per place + a minimum cut, so a thing is there whole or not at all). The tower stands in one's own bakery as it is now (`stage(place, step)`). No cobwebs, no burnt goods («они должны вообще не
    подозревать, что у нас могут быть подгорелые»).
    (2) «Башня» has no record any more: 200 levels, then round again (`tower-levels.ts`, pure rules; `tower.tsx` only draws). A level is an order to finish — so many cakes high or so many «Идеально» — with tricks
    met one at a time first: golden cake (gives width back), swing, small cake, swaying tower, changing speed, candlelight; every 5th hard, every 10th a wedding cake in tiers. Stars = how much of the cake is left.
    The pace of every level is found by playing it: after changing a rule or a level run `node tools/tower-balance.js --write` (~30 s; a middling hand wins ~84 %, hard ~65 %, wedding ~72 %). A loss makes the next try slower.
    Without `level` the component keeps the old rules for `/game-preview`.
  - Random-tap test idea: taps, moves and the phone's «Back» for a minute on four phone sizes, looking for page errors, sideways scroll and a screen nothing can be done on.
  - A board froze about once in a thousand games (a piece fell out of a cell still under ice and never landed) — fixed in `engine.ts` `gravity`; after any engine change play a few thousand games and look for a board that never comes to rest.
- **The bakers' town (his «Township») was BUILT and REMOVED WHOLE on 02.01.2027** (owner, the same evening: «убери свой город полностью, верни в прежнее состояние»; he gave no reason). The game is again exactly what it was before it. Don't bring the
  town or any part of it back without a fresh request. The work, if ever wanted: commits 347dd75…986bfff (code `igra/town/`, design and picture jobs `docs/town/`). What was said before it was built:
- **BEFORE THAT, a proposal: «Township по-нашему» — a bakers' town (01.01.2027, his idea, he asked for an honest yes / no BEFORE any work: «не хочу зря тратить время»).** My answer: a full Township — no
  (20 people at launch, 130 now); its heart — yes. The player is the FOUNDER of a bakery a town grows around: an order → won in «Три в ряд» / «Башня» → the van takes it → coins → one puts up a building → new orders. The road of
  gifts, the level star and both games stay; the town takes the place of the single room. Not taken: farming, long timers, a full barn, paying. First step if he says yes: ONE street made completely (people and van moving), shown, then on.
  Proven on pictures: town `dac93531-781e-4a43-a4d3-7f34c229623e`, the same at its beginning as an EDIT of it `abc80389-bfcc-49f7-aa7f-5c8c28303008` — they lie over one another exactly, so buildings can be put in one by one; a street closer
  `fb3e36d4-00f1-4e3b-9ec4-72f804673bfc`. Sources: deconstructoroffun.com (Township), app2top.com (Playrix's talk), glotier.com (950 reviews).
  Then he asked «построили всё — потом что? включай скептика»: three independent critics broke version 1, my «yes, now» became **LATER**: first the present game for real customers, then ONE town without coins. All of it: `docs/TOWN-PROJECT.md`.
- **The game's first taste round (02.01.2027, after the town):** his words: the town was «полная хуйня», testers «вкуса нету своего», the game «тесно, не плавно, не даёт дышать», «посоветуйся со мной перед тем, как делать что-либо». Done at once: «Облако» is out of the
  game (pieces, gifts, league; it stays on the shelf), two goods drawn instead (banana puff, chocolate muffin: `tools/bake-art/pieces-puff.py`, the atlas has 14 goods), the mascot is off the home screen (it stays on win / loss and in «Мир»), no card back with the ear of wheat, real produced
  sounds instead of synthesised ones (`public/site/app/igra/sfx/all.mp3`, made by `tools/bake-art/sounds.py`, one player `m3/sound.ts`; NO bells or chimes on a win), levels fill the whole iPad (`wide.css`, ≥ 700 px). The LOOK is being chosen by him from three trials (А street shop, Б clean
  counter, В level road); nothing is rebuilt before his word. Measured against Royal Match / Township / Candy Crush: theirs have cold AND warm colours (ours was 76–89 % brown-orange), ~10 things on the home screen (ours 24), a board over the whole width, one colour per piece. Township's own
  icons are NOT copied (another company's art): ours are drawn of the same kind. LESSON: praise from testers is worth nothing; compare with the real games side by side and let him choose the look first.
- **No tenge and no minus on a game button (owner, 01.01.2027: «−100 ₸» reads as a charge, «отталкивает»).** The ingredient on its way is ten cells (`CELLS`, `Cells` in `m3/level.tsx`): a win
  fills one (`WIN_CELLS`), a guest two, the hot oven doubles; the buttons say «+1» + the ingredient's picture, the win screen shows the cells filling. The cap is the same 40 % of an ingredient (4 cells;
  a gift never costs more than 5 %), but it is reached in 4 wins instead of ~12; then the buttons promise nothing and the panel says «Остальное — за покупку». `WIN_WORTH` / `GUEST_WORTH` are gone.
- **Both games stand on the home screen side by side and are CHOSEN (owner, 31.12.2026, angry: «должен ждать, когда в рандоме попадётся та игра?… ничего буквально не сделал»).** Two big buttons «Три в ряд» / «Башня» (`hx-games` in `m3/game.tsx`), each with a tag of what a
  win brings (+1 to the ingredient, or the ingredient that waits). Whichever is won brings the same; each goes on by itself (`Progress.stars` / `towers`), one purse of stars. «Башня»: 5 / 9 / 13 layers = the stars, saved on the way, then on up for the record (`Progress.tower`) until a layer
  misses. My «one path, the choice as a reward on the terrace» was wrong: hidden behind 40 levels it was as good as not made. LESSON: what he asked for must be on the FIRST screen of the link; a thing behind progress does not exist for him; explain it in three short lines.
- The demo therefore opens ON the terrace with 15 stars in hand (`SHOWN`, `PURSE`; older saves are lifted to it, keys `gd.m3.v6`, `ar.demo.v8`), and the three-picture intro is told again.
- **The summer terrace = the second room (30.12.2026):** `TASKS` 9–17 in `m3/progress.ts`, `BAKERY` = 8, pictures `room9…17.webp` made by `tools/bake-art/terrace.py` from three aligned pictures (job ids there; a third room is made the same
  way: finished → the same without furniture → the same neglected, both as edits of the first). «Ремонт» has tabs Терраса / Пекарня. «звёзды» under the game is a demo button (+15).
- Each loss gives +3 moves (≤ 12): a level never stands between a customer and the dessert. Words over the board: Вкусно / Очень вкусно / Объедение / Пальчики
  оближешь — never «Божественно» (he asked: believers).
- Files: `components/game/demo-state.ts` (recipes, `deliver`, localStorage `ar.demo.v8`), `igra/stand.tsx` + `bake.css` (the stand, shared with `/app/demo`), `m3/game.tsx` `Bakery`,
  `panels.tsx` (recipe book, coupons, flame, the three-picture intro shown once), `receipt.tsx` (`Receipt` after a purchase, `Ready` = the drawn one turns into the photograph), `hub.css` (`hx-`).
  Sheets are the app's quiet paper, the main button is a glazed orange; no red ribbons, no casino green. The card on `/app/demo` grows into the game's screen: room and stand
  travel to their exact places (`PlayCard.fly`; change `.hx-table` / `.hx-stand` and `.nx-open__stand` together).
- Pictures of the steps `public/site/app/igra/bake/` (va 4, cl 3, fr 5 + ten ingredients) were cut and repainted by scripts (`apps/web/tools/bake-art`, written against scratch files — read them as a recipe, not to run as is) from the match-3 pieces, no credits spent. A new recipe needs its steps drawn;
  without them it stands locked in the book. `igra.css` keeps old classes on purpose: `/game-preview`, `/app/igra/maskot` and the films in `marketing/app-video` load it. In the app and the game the word is «баллы».
- **Typefaces come from `apps/web/fonts/google`, not from Google at build time** (27.12.2026: Google began answering with font addresses Next 14
  cannot read — «Cannot read properties of null (reading '1')» — and no build went through). A new font or weight in a layout: `node tools/fonts.js` from apps/web.
- Still a demo: the ingredients, the dessert and the gift coupon are not on the server, and the shelf is a list in a file.

## «Заказ торта» on the till (built 02.12.2026)

Custom cakes (the customer's photo, an inscription) cannot be catalogue products. The till's «Заказ торта»
(`components/pos-custom-order.tsx`): name, phone, what cake, comment, weight, pickup day + time, price → the check holds
ONE line «Торт на заказ» (`Product.isCustomOrder`, migration `20261221120000_custom_order_product`, made on first use by
`GET /products/custom-order`, untracked, never listed) at the ORDER's price; paid IN FULL on that check (owner: «предоплата»
here means the whole sum, always). `CreateSaleDto.customOrder` → `SalesService.create` creates the `CrmOrder` (stage
PREPAID, `prepaid`) inside the sale's transaction and links `Sale.crmOrderId` (direction «Заказы»). `checkTillCustomOrder`:
exactly one line, qty 1, price = the order's, no other order; the line is refused without an order; till price check
skips that line only. «Заказы» on the till = `GET /sales/till-orders` (open orders, nearest first) + «Выдан»
(`POST /sales/till-orders/:id/handed`, stage DONE). Spec `sales/till-custom-order.spec.ts`.
NOT built yet — the raw materials: the cake has no cost in the P&L. A plain «Списание» would book them as a loss, not
as the cake's cost; the agreed way is to post them as a production of «Торт на заказ» (first from the confectioners'
paper notes, later perhaps one average техкарта per kg) — needs the owner's word before building.

## «Подарочный сертификат» (built 28.12.2026)

A sum on paper or in a messenger, spent ONCE at any till. **How the owner sells them (28.12.2026):** he asks in chat for a batch
(5 000 / 10 000 / 15 000 ₸), the files go to his SMM person, who prints one when a cashier asks for it; the till only SELLS ready paper.
- **`PREPARED`** = printed ahead, worth nothing, in no book. `POST /gift-certificates/prepare {amount, count ≤ 100, clientId}` (OWNER / ADMIN /
  ASSISTANT; date = end of the month a year ahead). The till scans it (scan box, or «Сертификат» → «Продать») → «№ N · 5 000 ₸» → cash / card →
  `POST …/sell {code, payment}`: one conditional UPDATE PREPARED → ACTIVE + the money, `issuedAt` = the sale, `preparedAt` = the paper. A resent press is
  recognised, a second sale refused; an unsold one does not pay a check. No three products in the catalogue: the paper itself carries its sum.
- `TILL_ROLES` never MAKE a certificate (`issue` refuses them) and never see the code of a sold one again (only one a return has just made).
- Look: `isNewYearPaper` (made 1 Dec – 14 Jan) = the owner's new logo «Ар Амир дәстүрлі наубайхана» (`promo/logo-dasturli.webp`), fir, ears of
  wheat, a chocolate stub; the ornament is drawn by `tools/certificate-art.js` (no credits). Other months = the plain look with the same logo.
- Code: `apps/api/src/gift-certificates/` (`gift-certificate-core.ts` = every
effect on the books, called inside the caller's transaction), shared `gift-certificates.ts`, migration
`20261230120000_gift_certificates` (additive), spec `gift-certificates.spec.ts` (ledger on, books clean after every step).
- **Barcode** = EAN-13 `23` + ten random digits + check digit (21 = weight label, 22 = piece label). Whoever holds the digits can
  spend it: lists never carry them (`code: null`, `codeTail`), only `GET /gift-certificates/:id` / issue / lookup do; a cashier
  opens only today's of their point. 500…500 000 ₸, 12 months.
- **A scan does not burn it, the recorded sale does** (one conditional UPDATE ACTIVE → USED in the sale's transaction; two tills at
  once = one sale). It burns WHOLE: the part the check did not use is lost, the till warns first.
- **Money:** buying one is not revenue. Everything runs through one hidden `CashAccountType.CERTIFICATES` account (made on first
  use, in no list or picker, never the business's money: `NOT_BUSINESS_MONEY`; a new reader of account balances must leave it out).
  Bought = transfer clearing → till / bank (event `GIFT_CERTIFICATE`, ДДС «Продажа подарочных сертификатов», liability
  `BalanceLine.GIFT_CERTIFICATES`). Used = SALE_RECEIPT on the clearing account, `PaymentMethod.CERTIFICATE`, no cash leg
  (`viaCertificateAccount`). Unused rest / expired and kept = other income «Неиспользованный остаток сертификатов». A GIFT from the bakery
  (OWNER / ADMIN / ASSISTANT) is in no book until used, then an expense «Подарки клиентам (сертификаты)» of what it covered.
- `CreateSaleDto.certificateCodes` (≤ 10): the server works out what they cover; `paymentMethod` / `payments` describe only the REST.
  Retail only; refused with fiscalisation on. `PICKABLE_PAYMENT_METHODS` is what a person may choose — never offer CERTIFICATE.
- **A return** of the part paid by certificate = a NEW certificate for that sum (`SaleReturnDto.certificates`, printed at once), never
  money. «Исправить чек» refuses such a check. Cancel (OWNER / ADMIN, reason): with the money back or without.
- Card certificates count in «Сверка дня» / shift card takings (`till-takings.ts`) and the bank settlement comparison; cash ones are
  the till's «other movements».
- Screens: the till's check → «Сертификат» (`components/gift-certificates.tsx`: sell / new for managers / issued, print on A4 or the receipt roll, WhatsApp
  picture), Продажи → «Сертификаты» (list, gift). ONE drawing `lib/gift-certificate-image.ts` (canvas; card / phone / slip). Resent requests
  carry `clientId`, so money taken twice never makes two. From chat: `tools/gift-certificate.js` (see `docs/ASSISTANT.md`).
- **Against cheating at the till (owner's yes, 30.12.2026).** What a cashier could still do: take the cash and hand over the paper unscanned; photograph
  the barcode of one they sold and spend it before the buyer; a senior cashier could cancel a sold one with the money back. So: (1) a sale prints the
  BUYER'S CHECK by itself (`lib/gift-certificate-slip.ts`, hidden frame; «Чек» prints it again; never the barcode's digits) + a counter sign
  `public/print/gift-certificate.html` («Бланки»); (2) the list names who sold, who took it, who cancelled, and marks «Продан и использован в один день на
  одной точке»; (3) cancelling = `GIFT_CERTIFICATE_CANCEL_ROLES` (OWNER / ADMIN only); (4) `CertificateNotifier` sends every sale, use, cancellation and
  one made by a return to the linked Telegram of OWNER / ADMIN (after the commit, never awaited). `certificate-news.ts` is a plain in-process emitter ON
  PURPOSE: TelegramModule already imports SalesModule. Papers in hand + sold must equal what was handed out — counted against «Не проданы».
  A photographed code is only made visible, not impossible; a second secret asked at payment was not built.

## CRM — `/crm` (built, stage 1)

A separate-looking app inside the same Next.js project and the same API/database: `apps/web/src/app/crm/`
(own layout, Inter, scoped `crm.css` under `.crm` with light «Notion» / dark «Linear» tokens — the ERP's look and
`--accent` are untouched; the owner chose NOT to restyle the ERP), components in `apps/web/src/components/crm/`,
backend `apps/api/src/crm/`, shared `packages/shared/src/crm.ts`, migration `20261029120000_crm` (additive).
- **Everything is computed, nothing is typed in to make a figure appear** (the owner's explicit wish): the board
  «Кому написать» comes from sales + members + birthdays; RFM groups reuse `LoyaltyAnalyticsService`. Don't add
  manual segments/tags/condition builders without a fresh request — they were proposed and rejected.
- The «Сегодня» board shows the first 4 cards of a column + «Показать ещё N» (owner, 19.11.2026: 60 newcomers pushed
  «Дни рождения» far down the page); a column of ≤ 6 is shown whole.
- Personal rhythm = median gap between purchase DAYS (≥3 days, `medianInterval`); DUE = ≥1 day late and within
  `max(3×rhythm, rhythm+7)`; LAPSED = later but ≤120 days; rhythms >30 days are not reminded. Wholesale customers
  (`Customer`) the same over 180 days. Pure maths in `crm/rhythm.ts` (tested). Only members with a current
  MARKETING consent on some channel appear; a sandbox org gets no WhatsApp/call links (invented numbers).
- «Написать» = a `wa.me` link with a suggested text (works today, no Meta account) + a recorded `CrmContact`
  (append-only, UPDATE rejected by trigger). Contacted today → «Написали сегодня»; then hidden for one rhythm
  (≥3 days). «Вернулись после сообщения» = contacts in 30 days followed by a purchase within 7 days.
- **«Отправить в приложение»** (owner, 19.11.2026: WhatsApp is not connected yet, the in-app chat is): the contact
  dialog's first button for a member signed in to the app (`CrmChannelsDto.app` = a USED `ClubLoginRequest`,
  `CrmService.appReachable`) sends the text through the existing `POST /crm/chats/:memberId` and records the contact
  with `CrmContactChannel.APP` «Приложение» (migration `20261206120000_crm_contact_app`, enum value only). If only the
  mark fails the dialog says so and warns not to send twice. The reply arrives in «Чаты».
- **Suggested texts are bilingual** (`crm/rhythm.ts` `suggestedText(reason, ctx)`): Kazakh first, then Russian, same
  facts — name, what they usually buy, points held with the redeem limit (`maxRedeemPercent`) and, when a lot burns
  within 30 days (`EXPIRY_MENTION_DAYS`), its last day. Wholesale stays Russian. The Kazakh wording was written
  without a native speaker's review — the owner was asked to have it read.
- «Новички»: exactly one purchase day in the year, 1–10 days ago (`isNewcomer`), and no purchase before the
  year either (one extra query) — one welcome each (reason `NEW`, migration `20261030120000`); after the message
  the card never returns. The owner deferred cake orders → production until production/finance are tidied.
- Cake orders (`CrmOrder` + `CrmOrderEvent`): a board with drag-and-drop, numbered per organization. **No money is
  recorded**: price is what was agreed, a prepayment is rung up at the till as an ordinary sale.
- Role `CLIENT_MANAGER` («Менеджер по клиентам»): `CRM_ROLES`, also added to `LOYALTY_TILL_ROLES`/`LOYALTY_MANAGE_ROLES`
  and `ORG_WIDE_ROLES`; the `(app)` layout sends them to `/crm` the way a cashier is kept on `/pos`.
  **Enforced on the server too**, not only the screen (most GET routes are open to any role): `JwtAuthGuard` refuses
  every path outside `ROLE_API_SCOPE` (`common/role-scope.ts`: `/auth`, `/crm`, `/loyalty`) with 403, the staff
  Telegram bot treats them as unlinked (`STAFF_BOT_EXCLUDED_ROLES`), and they are out of `REVENUE_VIEW_ROLES`. A new
  CRM screen that calls another module's endpoint must add its prefix to the scope deliberately.
- **«CRM: просмотр»** (`Role.CRM_VIEWER`, owner, 03.12.2026; migration `20261222120000_crm_viewer_role`, enum value
  only): the new administrator who answers WhatsApp, on her own phone (`/crm`, 30-day login like `SHELF_COUNTER`).
  Reads the whole CRM (in `CRM_VIEW_ROLES`, `LOYALTY_VIEW_ROLES`, `CRM_SCREEN_ROLES`, `ORG_WIDE_ROLES`) and marks
  «написали» (`CRM_CONTACT_ROLES` on `POST /crm/contacts`) — nothing else: a second lock in `role-scope.ts` refuses her
  every non-GET except that one, `ROLE_API_SCOPE` keeps her to `/auth`, `/crm`, `/loyalty`; out of revenue views and
  the staff bot. Screens hide what she cannot do (`components/crm/read-only.ts` `useCrmReadOnly`: «Изменить», bonuses,
  bulk selection, cake orders, chat reply / «Рассылка», «Отправить в приложение»).
- **Purchases are added up by the database, once** (23.12.2026, `loyalty/buyer-activity.ts`): «Сегодня», the list and the RFM
  groups (`LoyaltyAnalyticsService.groups`) read one row per buyer, never a year of checks. In raw SQL compare a Date through its
  `utc()` helper — a bare `::timestamp` reads it on the database's own clock.
- **Bonus level in the CRM** (owner, 16.12.2026): CRM → Клиенты shows a column «Уровень» (Бронза … Платина), chips
  «Уровень: …» with counts and `?tier=` filter; the client card shows «Золото · 4%» and «до «Платина» — N ₸». The list
  works the level out in bulk by the SAME rule as `memberTier()` (own spend over `tierWindowDays` from the already loaded
  sales + `resolveLoyaltyTier` with the stored level / hold) and writes nothing; shown only while «Уровни включены».
- **«Возврат клиентов»** (`/crm/comeback`, owner, 23.12.2026; `crm/comeback.service.ts`, migration `20261228120000_loyalty_comeback`,
  additive; spec `crm/comeback.spec.ts`): one automatic message to whoever stopped coming. Rules = shared `COMEBACK_RULES` (his words): no
  purchase for 14 days AND longer than the person's own usual gap (two purchase days = their one gap); holding < 500 bonuses → GIVEN
  500 (`LoyaltyPointsEntryType.GIFT`, lives 14 days), else reminded of what they hold; bought on ONE day only → thanked, no gift. One message
  per absence and at most once in 90 days; ≤ 100 a day, 11:00–19:00 Almaty (cron every hour at :30, the daily count makes repeats
  harmless; switching on sends at once); skipped: no marketing consent, staff wrote in the last 14 days, nowhere to write (no app session / push / Telegram). Gift and
  `LoyaltyComeback` row commit together under the member's lock. Channel: app chat + push, Telegram when no push; never WhatsApp (paid).
  The screen also says what became of each message (`CrmComebackDto.reach`, 30.12.2026): READ / UNREAD = the app's chat opened after it or not; TELEGRAM = handed over there,
  Telegram never says whether it was read. «Чаты» always lists a customer waiting for an answer, however many notices came after. **OFF until OWNER/ADMIN presses «Включить отправку»** (`LoyaltySettings.comebackEnabled`, own endpoint `PUT /crm/comeback`, audited). The
  written-to leave «Сегодня» for 14 days. Texts: `comebackText` in `rhythm.ts` (= `docs/LAPSED-MESSAGES.md`).
- **«Открытка всем»** (`/crm/mailing`, owner and his father, 30.12.2026, for New Year; `crm/mailing.service.ts`, shared `mailing.ts`, migration `20261230120000_loyalty_mailing`, additive;
  spec `crm/mailing.spec.ts`): ONE picture + a short text to every customer who agreed to messages and is reachable by the app or Telegram; no gift (he refused 1 000 points for all). Two texts with
  `{имя}` / `{баллы}`: whoever can spend ≥ 1 000 bonuses today sees their amount, nobody is told a few. The recipients are written down first (`LoyaltyMailingRecipient`), so a restart goes on where it
  stopped and nobody gets it twice (key `mailing:{id}`); one at a time, not again within 12 h, 9:00–22:00 Almaty; «Остановить». «Отправить пробное» = both texts to one number. OWNER/ADMIN press it, never
  «Помощник». Way: app (chat + push), else Telegram `sendPhoto`; only customers with WhatsApp consent and neither are listed for a person: one after another, «Отправил, дальше» marks this one and opens the next chat; the text ends with
  `ar-amir.com/torttar`, whose og:image (`torttar-link.jpg`) WhatsApp draws above it — a wa.me link carries no picture (a new card = a new link picture too). «Возврат клиентов» rests 3 days after it.
  `ClubChatMessage.picture` = path under /site. The cards: `MAILING_PICTURES`, file in `public/site/promo/`. How the picture was made (he: «офигенные сообщения… коллаж будет дёшево»): real product pictures
  cut out (rembg `isnet-general-use` + the plate as a fitted ellipse) on one ground, 4 cakes with prices, Literata + Onest; he chose RED over green. A changed card = a NEW file name: Telegram keeps a picture by its address (30.12.2026: «Фрамбини» with snowflakes, «Вупи пай» in place of the napoleon). The first real sending was not watched when this was written.
- **What a customer types to the Telegram bot now lands in CRM → «Чаты»** (`CustomerBotService.onText`; it used to be ignored, while our texts
  invite an answer); the staff's reply goes to the app's chat.
- Not built yet (next): a WhatsApp inbox («Чаты») once Meta approves the number (or via Wazzup's API), automatic
  welcome chains. The ERP's Клиенты → «Розница» still exists alongside.

## Public bakery website — `/ar-amir` (built)

`apps/web/src/app/ar-amir/` — the business's public site (Meta business verification needs one, plus a privacy
policy at `/ar-amir/privacy` for the WhatsApp app's Live mode). Outside `(app)`, no login. Styles are scoped under
`.s-site` in `site.css` with their own palette taken from the logo (the ERP's `--accent` is untouched); fonts
Cormorant Garamond (upright) + Noto Serif Display (every italic — Cormorant's italic Cyrillic «т» looks like «m», the owner disliked it) + Manrope via `next/font/google`, loaded only in this layout. Photos (owner-supplied) in
`public/site/`. Every business FACT (legal name, ИИН/БИН, addresses, phone…) lives in `site-info.ts`; an empty value
is not rendered — never put a placeholder or an invented fact on the page. Bonus figures there mirror the loyalty
settings by hand. Domain **ar-amir.com** (bought in Vercel, `.com` on purpose — a `.kz` domain must be hosted on
servers inside Kazahstan, which Vercel is not): `src/middleware.ts` serves the site at its root for that host
(`/` → `/ar-amir`, `/privacy` → `/ar-amir/privacy`, `/ar-amir…` 308-redirects to the clean path) and every ERP route
there is a 404; the ERP stays on the vercel.app address only.

## Opening promo for neighbours — poster + `ar-amir.com/bonus/<code>` (built 15.12.2026)

Owner: laminated A4 sheets stood at neighbouring businesses (first: «Жания», 20 m from the new shop), Kazakh text of
his own (opening, 5 000 ₸ bonus to every buyer, «Тек 3 күн»), his two street photos, and a QR of its OWN that opens a
page explaining where we are and how to get the bonus.
- `lib/neighbors.ts` = the neighbours (`zhaniya`: name, storefront photo, metres) and `promoUrl(code)`. A new neighbour
  = a photo in `public/site/promo/` + one line there; its poster is `?k=<code>`, its QR `ar-amir.com/bonus/<code>`.
- Poster: `/poster/opening?k=zhaniya&look=graphite|white|espresso` (ERP address only, like `/poster`; «Печать»). One
  layout, three colour looks shown side by side — HIS PICK IS AWAITED. Both storefronts stand as on the street: the
  neighbour on the LEFT, us on the RIGHT (owner: «мы справа от Жании»), «10 метр» and an arrow from their door to
  ours between them. BOTH photos in full colour with the same captions — a first version greyed the neighbour's photo
  and caption and he said they would take offence; ours differs only by its gold frame. The Kazakh wording
  on the sheet is his, word for word; mine are only «Біз осындамыз / Сіз осындасыз» and the line beside the QR.
  Two other layouts were tried the same day («в другом стиле, нужно сравнить»: a photo-first one and a heavy-type one
  with a round seal) — «фигня получилась», removed; don't redo them. The header carries the wordmark he sent
  (15.12.2026: brown lowercase «ar amir» with an orange chef's hat and ear, `public/site/promo/logo-wordmark.png`, cut
  out of its cream ground; on the dark looks it stands on a cream plate) — on the POSTER only, the page still shows
  the round logo.
- Page: `app/ar-amir/bonus/page.tsx` + `[code]/page.tsx` → `_components/bonus-landing.tsx` (+ `.css`, scoped `.bn`),
  served at `ar-amir.com/bonus…` by the site's middleware rewrite. Kazakh first, «Рус» one tap away; hero, the two
  storefronts, three steps, «Бонусты алу» → `/app`, and the TERMS read live from `/club/info` (opens the day after the
  first purchase, pays up to 30 % of a check, lives 10 days) — the «5 000 ₸» is the programme's welcome bonus, nothing
  new was built for it. An unknown code shows the page without «you are here». No scan counting.
- Type: Kazakh needs ң ұ ү қ — Manrope and Tenor Sans do NOT have them (they fall back to a serif). Redone 15.12.2026
  (the owner's father: «дешево», letters «мелкие и тонкие»; the owner: heavy type looks cheap too): `lib/promo-fonts.ts`
  = Literata 500–600 (figures, headings) + Onest 500–600 (text), both with every Kazakh letter; nothing under 10 pt.
- **The bonus is said as it really works** (the father objected that «Әрбір сатып алушыға 5 000 ₸ бонус сыйлаймыз» reads
  as cash handed out): no ₸ beside the figure — «5 000 бонус» + «бонустық картаңызға — алғашқы сатып алудан кейін»,
  and a panel «Бонусты қалай алуға болады» beside the QR with three steps (register in the app → 5 000 on the card
  after the first purchase → from the next day pay up to 30 % of a check) + «1 бонус = 1 ₸ · жарамдылық мерзімі —
  10 күн», figures read live from `/club/info` (fallback `BONUS`). The landing page says the same. The owner picked WHITE (15.12.2026): the poster's default look, and the landing page is white too (only the `--bn-*` colour tokens changed). Distance = 20 m
  (owner, `neighbors.ts`).
- Not done: «Тек 3 күн» is only words (the welcome bonus is a setting he changes himself); no video on the page; the
  Kazakh I wrote was not read by a native speaker.

## Security review (25.11.2026) — what guards what

A full check of the system on the owner's request. No secrets in the repository or its history; the live server runs
on its own `JWT_SECRET`; the README's demo logins do not open production. What was found and closed (rules to keep):

- **Ids of another organization** — the sandbox is a second organization on the same server, and its login is an OWNER.
  Every service scoped the document asked about, but a REFERENCE inside a request was missed in places (a stock receipt
  wrote into any `locationId`). `common/org-reference.interceptor.ts` (global `APP_INTERCEPTOR`) now refuses, before the
  handler, any `…Id`/`…Ids` in params / query / body that exists under another organization and not the caller's (field
  name → tables in `modelsFor`; an id found nowhere is left to the handler). A NEW kind of reference field whose name
  does not match needs a line there. The scratch test idea: sign in as one organization, call every route with the
  other's ids — everything must answer 404/403.
- **Sign-in guessing**: `auth/login-throttle.ts` — 10 wrong passwords per email + address in 15 min, 100 per email an
  hour (in memory); an unknown email takes as long as a wrong password. `app.set("trust proxy", true)` for the address.
- **PIN guessing**: a right PIN no longer wipes the wrong-PIN count (four guesses + one's own PIN went on for ever);
  5 misses in 5 min lock for 5 min, 30 in a day lock for the day (`auth/till-pin.ts`).
- **A password change ends earlier sessions**: login tokens carry `pv` (a stamp of the password hash), checked in
  `validateUserById`; tokens without it run out in their 8 hours.
- **Till staff** (`TILL_ROLES`) are refused, on the server, what the till never calls (`TILL_REFUSED_PREFIXES` in
  `common/role-scope.ts`: техкарты, purchases, suppliers, finance, production, margins, dashboard…) and are out of
  `REVENUE_VIEW_ROLES` (the blind count). A deny-list on purpose — a till call missed by an allow-list would stop sales.
  A new till feature that needs one of those areas must take its prefix out deliberately.
- The staff bot's webhook refuses everything when `TELEGRAM_WEBHOOK_SECRET` is not set (it used to accept anyone then);
  the server refuses to start on Render without a real `JWT_SECRET`; both apps send nosniff / frame / HSTS headers.
- Known and left: Next.js 14 has open advisories fixed only in 15.5.x (image optimisation runs on Vercel's side and only
  on our own files; no Pages Router, no rewrites, no server actions) — moving to Next 15 is its own task with a full
  retest. Login tokens live in localStorage (as before).

**Design trials for a new site** (owner, 18.12.2026: «уровня призёров Awwwards»): `app/ar-amir/proba/` — `ar-amir.com/proba`
lists three, `/proba/1` «Утро» (light editorial), `/2` «Печь» (dark, sparks, light follows the finger), `/3` «Слои»
(terracotta, running words, cards in layers). On the CURRENT photos (owner's choice). No library: `_lib/motion.tsx` writes
scroll progress as CSS variables (`Scene` --p/--e, `Steps`, `HTrack`, `Words`, `Rise`, `Counter`, `Embers`, `Spotlight`),
`proba.css` scoped `.pr`. `noindex`, linked from nowhere; the live site is untouched. Waiting for his pick.

## Prisma migration workflow (this sandbox has no direct prod DB access)

Shadow-database diff, not `prisma migrate dev` (which can hang/prompt):

```bash
psql -h localhost -U postgres -c "CREATE DATABASE bakery_os_shadow;"
npx prisma migrate diff \
  --from-migrations prisma/migrations \
  --to-schema-datamodel prisma/schema.prisma \
  --shadow-database-url "postgresql://postgres:postgres@localhost:5432/bakery_os_shadow" \
  --script > migration.sql
# move migration.sql into prisma/migrations/<timestamp>_<name>/migration.sql
npx prisma migrate deploy
npx prisma generate
psql -h localhost -U postgres -c "DROP DATABASE bakery_os_shadow;"
```

Always review the generated SQL is additive (no unexpected drops) before
deploying.

## Verification workflow — do this before calling anything done

1. Rebuild `packages/shared` if touched.
2. `npx tsc --noEmit` in both `apps/api` and `apps/web`.
3. Full build: `npx nest build` (api), `rm -rf .next && npx next build` (web).
4. Kill any stale `nest start`/`next dev`/`next-server`/`dist/src/main`
   processes before restarting dev servers — **running a full `next build`
   while `next dev` is still watching the same `.next` directory corrupts
   it** (RSC-payload mismatch, `__webpack_modules__[moduleId] is not a
   function`, infinite "Загрузка…"). Always stop `next dev`, build, then
   restart `next dev` fresh if you need both.
5. Browser-test the actual flow with Playwright
   (`executablePath: "/opt/pw-browsers/chromium"`, run scripts with
   `NODE_PATH=/opt/node22/lib/node_modules node script.js` since Playwright
   isn't in this repo's own `node_modules`). Screenshot and actually look
   at it — don't infer success from HTTP status alone.
6. Commit, push to whatever branch this session was assigned, **then
   fast-forward `main` to match** — both Vercel (frontend, project
   `repo-web-jzvl`) and Render (backend, `bakery-os-api`) deploy from
   `main` on this repo, so a single fast-forward is enough (see
   "Production deployment" above; this used to require a second branch
   for Render under the old GitHub account's setup — no longer the case
   here).
   ```bash
   git push -u origin <this-session's-branch>
   git fetch origin main && git checkout main && \
   git merge --ff-only <this-session's-branch> && git push origin main
   git checkout <this-session's-branch>
   ```

## Shipping rule (agreed with the owner)

Ordinary work (screens, filters, new features that don't reshape data) is
verified and then fast-forwarded to `main` without asking. If a task **changes
or deletes existing data, recomputes historical money, or touches ledger/tax**,
still build and test it, but state in one line what it changes and get a yes
before pushing to `main` (a merge deploys and runs `prisma migrate deploy` on
production). The owner sometimes relays prompts written by another AI without
reading them: a line like «don't touch production / don't run the migration» in
such a prompt is a hard stop — follow it literally and ask afterwards.

## Known bug classes worth checking for when touching similar code

- **A device with a wrong clock.** A monoblock's clock ran ~15 h ahead (showed 02.11 08:30 while it was 01.11 17:30),
  so Склад → Движения «Сегодня» asked the server for rows from a day that had not started and showed nothing.
  Report boundaries are computed in the browser, rows are stamped by the server: `lib/server-clock.ts` reads the
  server's `Date` header on every API response (exposed by CORS `exposedHeaders: ["Date"]` in `main.ts`) and, when
  the device is >2 min off, `serverNow()` corrects it. `zonedDateKey()` with no argument and `periodRange()` use it —
  for "now" in a report range use `serverNow()`, never a bare `new Date()`.

- **Jest runs spec files in parallel workers, and these specs share one real
  Postgres and one demo org.** `fiscal.service.spec.ts` and
  `sales-fiscal.spec.ts` were interfering: one suite's `afterAll` deletes
  receipts org-wide, which yanked rows out from under the other mid-test, and
  `reconcile()` sweeps the whole org so it picked up the neighbour's
  fixtures. Symptom is a test that passes alone and fails maybe one run in
  five, with an error that looks like a code bug ("Record to update not
  found"). Fixed with `maxWorkers: 1` in the API's jest config — a
  correctness requirement, not a speed preference, so don't "optimise" it
  away. Two lessons for new DB-touching specs: assert about *your own*
  fixture rows rather than org-wide counts, and put fixture cleanup in
  `finally` so a failing assertion doesn't leave rows in the demo data.
  Chasing this flake is also what surfaced a real bug: `reconcile()` aborted
  the whole sweep when a single receipt threw, so one bad row blocked every
  later one — it now logs and continues.
- **Modal mount race condition:** a modal that seeds row/field state from
  `parentList[0]?.id ?? ""` at `useState` initializer time breaks silently
  if the parent's async list fetch hasn't resolved yet when the modal
  opens. Fix: initialize empty, add a `useEffect` that backfills once the
  list arrives, only if the field is still empty (don't clobber user edits).
  Hit and fixed repeatedly in sale/purchase-order/invoice/stock-movement
  modals — check any new modal that takes a list as a prop.
- **Empty-body POST responses break the frontend's `request()` helper:**
  it always calls `res.json()`; a NestJS handler returning `void`/`undefined`
  produces an empty body that throws on parse, surfacing as a generic
  fallback error even though the request succeeded server-side. Always
  return a small object (e.g. `{ dismissed: true }`) from otherwise-void
  endpoints, matching the existing `{ deleted: true }` convention for
  DELETE routes.
- **`pkill -f "next start"` can miss the actual running process** — the
  real process shows up in `ps aux` as `next-server (vX.Y.Z)`, not
  `next start`, so a pattern that only matches the launch command can
  leave the old server alive on the same port. If you then `rm -rf .next`
  and rebuild while that old process is still serving requests, the
  browser gets stale chunk hashes (`Loading chunk N failed`, minified
  React error #423). Always confirm with a bare `ps aux | grep next` (and
  `kill -9` the PID directly) before rebuilding, not just a pattern-based
  `pkill`.
- **Bare `npx next start` can silently resolve a different, newer Next.js
  than the one in this repo's `node_modules`** (it printed "installing
  next@16.2.12" once, versus the repo's pinned 14.2.35) if invoked from a
  slightly wrong `cwd` or if the local binary lookup fails for any reason.
  Prefer `./node_modules/.bin/next start` from inside `apps/web` to
  guarantee the pinned version runs.
- **Background `cmd1 && cmd2 &` runs `cmd1` (including any `cd`) in a
  forked subshell**, so it does not change the calling shell's working
  directory even though it looks like it should. Don't chain a `cd` into
  a backgrounded command and then assume later commands in the same
  session inherited that directory — check `pwd` if unsure.
- **A failed request must never render identically to a genuine empty
  result.** A `.catch()` that just sets the data state to `null` makes a real
  500/network error look exactly like "this customer has zero sales this
  month" — which is exactly what happened with the customer-trend card: a
  stale-backend 404 (see the Render bullet below) rendered as the same
  quiet "Нет данных за период" a real zero would, so the actual failure was
  invisible until directly investigated. Track loading / error / empty as
  three distinct states, and show the real server message on error.
- **A date range computed with `new Date()` plainly during render is a new
  object on every render**, and if a `useEffect`'s dependency array derives
  from it (e.g. `range.to.toISOString()`), the effect re-fires every render
  — including the request it just started, before it can resolve. This
  produced a genuine 1000+ requests/10s loop in the customer-trend card that
  a fast localhost response masked entirely (the chart still appeared before
  the next re-render fired) — it only became visible against a slower real
  network. Wrap any render-time "now"-derived range in `useMemo`.
- **A 401 on an authenticated route proves the route exists no more than a
  404 would disprove it, when a `:id`-catchall route shares a controller
  with a named one.** `GET /sales/:id` and `GET /sales/customer-trend` sit
  behind the same `JwtAuthGuard`, so an unauthenticated probe against either
  returns 401 regardless of whether `customer-trend` is actually registered
  — a stale-deploy 404-via-catchall and a real 404 are indistinguishable
  without a valid token. The actual tell, once authenticated, was the error
  message itself: "Продажа не найдена" is `findOne()`'s NotFoundException,
  and it only appears if the literal string `"customer-trend"` got matched
  as a Sale id — i.e. the newer named route wasn't registered on whatever
  code Render was actually running (a stale/failed auto-deploy), not a code
  bug. When a route that should exist behaves like a sibling `:id` route
  instead, suspect a stale backend deploy before suspecting the new code.

- **A report that reads every check takes the live server down** (29.12.2026; owner: «заходишь — данные не грузятся, обновил — выкинуло, 10 минут не
  войти»). Render free = 512 MB, 0.1 CPU. `getProfitAndLoss` loaded every check of the month with each line's WHOLE product; «Дашборд» ran it three
  times side by side → out of memory → the process died, tills included; by the end of a 9 000-check month every opening did it (502 after 25 s, then
  503). P&L, break-even, «Отчёт», demand and ABC crashed alike. Now: the P&L groups identical lines in the database (`groupBy`, rounding still per line × count);
  everything else walks `common/in-pages.ts` (`for await (const page of inPages(…))`) with a narrow `select`. **Never `findMany` sales / sale items / stock or cash
  movements of a period with `include: { product: true }`; never build `Intl.DateTimeFormat` inside a loop** (it alone cost hundreds of MB).
  Check a new report on ~11 000 checks with `node --max-old-space-size=256`: figures compared before / after, peak RSS ≤ ~350 MB. The events
  (`FinancialEventProjector`) still hold every event since the start in memory — fine for tens of thousands, to be rethought within a year.
- **While the server is down a burst of requests makes it worse**: Render's edge answers an address that keeps asking with «429» + a Cloudflare
  challenge (no CORS headers → the browser's bare TypeError). So `lib/server-wait.ts`: ONE quiet `/health` question every 5 s, all READS and the sign-in wait
  for it (≤ 2 min) and are asked again; writes are never repeated. `ServerWaitNotice` tells the person. `AuthProvider` ends a login ONLY on
  401 / 403 — it used to drop it on any failure, which threw people out exactly when signing in could not work.
- **Don't probe production with heavy GETs** — `/dashboard/finance` called from here (29.12.2026) crashed the live server. Reproduce locally.

## Module status

All primary-nav modules are `status: "live"` in `apps/web/src/lib/nav.ts`
except `/ai` and `/integrations` (`"soon"`, intentionally deferred — see
above). Everything else — Dashboard, Sales, Production/Recipes (with
техкарты), Inventory, Procurement (with Invoices), Logistics, Map, Finance,
HR, Quality и списания, Customers, Network, Reports, Notifications,
Settings/Users — is fully implemented, not a placeholder. Planning (`/planning`:
ABC/XYZ, replenishment, plan/fact, financial model) is live too. The general
ledger is a tab on Финансы («Главная книга»: план счетов, журнал, книга, ОСВ,
отчёты, диагностика, покрытие), visible to OWNER/ADMIN/ACCOUNTANT.

One deferred design decision, not yet revisited: `DeliveryRoute`/`RouteStop`
only reference own Locations, not Customers directly — a sale to a
wholesale customer goes through the source location rather than a
route stop. Revisit only if asked.

Beyond the web app's own nav, there's a second shipped interface: the
**Telegram bot** (see its own section above) — fully live, not a
placeholder. **Fiscal cash register (ККМ) integration is the one active,
not-yet-started thread** — research and architecture are done (own section
above), code has not begun, blocked on re:Kassa's API docs and a hardware
question. Don't start writing it without checking that section first.
