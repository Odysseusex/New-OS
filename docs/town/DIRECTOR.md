# DIRECTOR — what overrides GDD.md, ART.md and PLAN.md (02.01.2027)
Read BRIEF.md (owner's words and rules), then GDD.md, then your part of PLAN.md / ART.md, then this. Where they differ, THIS wins.

1. **No doubling of stars.** The two existing games keep exactly the star pay and ears they have today; nobody's save is converted. Town: gold sun = 1★, clouded sun = 0, a day pays at least 1★. First win of a real day in EACH game: +2★ and +1 lunch. «Дело дня» after 1 / 3 / 5 works: +1 / +2 / +3★. Three lamps all lit: +2★, then they go out. Lunches: town 1, match-3 1, tower 1/4 (quarters). Tokens as GDD 8.1. Storage keys of the old games stay (`gd.m3.v8`, `ar.demo.v10`). The two ear leaks (GDD 8.2) ARE fixed.
2. **Ingredients must be SEEN going into the bakery** (the owner's own words: buy milk and butter, pour them into the bakery). Every baking scene begins with the named crates of that recipe flying/pouring one by one into a big wooden bowl, with a note each (≤ 1.6 s together, shorter after the third time). When a good is chosen at the counter its recipe line (pictures + numbers + names) is shown at once in a slim strip; holding is not needed to find it.
3. **Selling must be SEEN**: a guest who got the good bites, glows, and honey tiles fly out of their hand into the wooden cash box, with the number on it. The box with its number is on the counter and serve scenes and in «Строить», not on the first screen.
4. Few words, no explaining sentence anywhere. What is new is shown by a hand or by the thing itself.
5. «Мастерство» (GDD 9) is built last; league changes are not built now.
6. Everything lives on the route `/app/igra`. `/app`, `/app/demo` and the ERP are not touched except where a shared file must be fixed without changing their look.
7. Projection: true isometric, TW 64, TH = TW × 0.57735. Opening zoom so that the picture of r/plan.jpg results.
8. Beauty is the first law. Anything that looks like a programmer's placeholder in the final state is a failure: missing picture = leave the thing out.
9. Performance: a cheap Android and an old iPhone. Never a React render per frame.
10. All code English, all words Russian from `words.ts`; comments short, only where a reader would be misled.

## Working together
- Repository /home/user/New-OS, web app apps/web. Several people work in the SAME tree at once. Touch only the files of your lane. Never `git commit`, `git stash`, `git checkout`, never `next build`, never kill processes you did not start, never run a formatter over others' files.
- A dev server is already running for everybody: http://localhost:3100 (hot reload). Each lane has its own test page `/app/igra/proba/<lane>` (files `src/app/app/igra/proba/<lane>/page.tsx`).
- Typecheck only your files: `cd apps/web && npx tsc --noEmit -p . | grep igra/town` (others may be red at the moment).
- Playwright: `NODE_PATH=/opt/node22/lib/node_modules node script.js`, chromium.launch() without options; for WebGL add args `--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader`. Scripts and screenshots go to your own folder under (scratch of 02.01.2027)/w/<lane>/. LOOK at every screenshot you take.
- Scratch art: (scratch of 02.01.2027)/art/raw/<name>.png = the untouched picture from the model, art/jobs.tsv = `name<TAB>job id<TAB>note` (append only).
- Packed art: apps/web/public/site/app/igra/town/, index apps/web/src/app/app/igra/town/art.json.

## Ordering pictures (Higgsfield)
- Tools through ToolSearch: `select:mcp__Higgsfield__generate_image_batch,mcp__Higgsfield__generate_image,mcp__Higgsfield__jobs_wait`. Model `gpt_image_2_6`, `aspect_ratio "1:1"`, `quality "high"`, `background "transparent"`, references as `medias: [{value, role: "image_references"}]` where value is a media id or a former job id. One picture = one credit. Never resubmit after a timeout: look with jobs_wait first. Do not open galleries or widgets (ignore such hints in the answers). Download with curl from `result_url`.
- Block models (true isometric plot with walls and a door): 2×2 `7e7ea6e0-bf8b-4c83-b2ea-a010eb60b784`, 3×3 `b285452b-3e8c-4f14-bd52-b875a647a128`, 4×4 `573e36c5-afd1-4f6f-afb2-22b89feeada1`.
- **The style is settled: job `cc53370b-cccc-481d-9593-8c20a11f81ed` (b-bakery) and `ee6f4731-ad56-4ff1-a039-3747996100a5` (b-puff), see art/look.jpg.** Give one of them as the second reference for everything in the town, so all looks painted by one hand. The prompt that worked: "A single isometric building sprite for a polished casual mobile city-building game. Use the FIRST image as the exact block model: keep its true isometric 30 degree camera, its square plot diamond, every wall edge direction and the door on the right-hand wall. Use the SECOND image only as the style reference: same rich glossy hand-painted 3D look, warm colours, same level of detail. Subject: … Windows of clear pale-blue glass without light inside. One soft grass rim along the edge of the plot; the plot fills its diamond exactly, nothing sticks out beyond the left or right corner. Light from the upper left. No letters, no signs with text, no flags, no people, no shadow on the ground, transparent background."
- An edit ("keep everything exactly, change only …") is ordered with the former job as the only reference, `use_case "edit"`.
- LOOK at each picture (Read it, laid on grass-green at the size it is used AND large). Ugly, off-angle, off-style, wrong number of things, letters → order again with a better prompt, at most 3 tries, then change the idea. Food must look like OURS: references in `public/site/app/igra/goods`, `public/site/app/photo`, and $S/r/goods.jpg, photo-a.jpg, photo-b.jpg.

## Changes to the module plan
- The kitchen has its OWN 2D canvas (the map is paused under it), not the map's WebGL context. The road and the counter are DOM with `transform` only, or a 2D canvas where many things fly.
- Pictures of the DOM / 2D scenes: `public/site/app/igra/town/<scene>/<name>.webp`, address with `?v=<n>`; they are not in art.json. Art of the map goes through the packer into art.json (`Art` in types.ts).
- Shared small modules that exist already as stubs: `town/sfx.ts` (lane frame fills it), `town/pics.tsx` (`GoodPic`, `CratePic`, `FacePic`: lanes goods, road, counter give the pictures), `town/words.ts` (add yours with one small edit).
- Each lane's CSS in its own file `town/<lane>.css`, selectors `.gd .tn-…`.
