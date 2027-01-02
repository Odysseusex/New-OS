# ART — every picture of release 1 (GDD.md; 02.01.2027)

**S1** = needed for the first showing · **R1** = added before customers. «Have» = exists. One order = one credit (`gpt_image_2_6`, 1024 × 1024, transparent). Files: `public/site/app/igra/town/<name>.<hash>.webp`, webp q88. Style references: `art/bakery.png`, `art/cafe.png`, `art/mill.png`, `art/deco.png`.
Size column = the packed picture in real pixels, width × largest height. The map is packed at 128 px a cell (zoom 1 at DPR 2).

## Rules for the map (a picture that breaks one is refused)
1. Order as an EDIT of the block model of its footprint (`art/block2|3|4.png`): «dress this block, keep every edge, the door stays on the right-hand wall».
2. True isometric, 30°. Squares only: 2×2, 3×3, 4×4. Fills its diamond; nothing beyond the left or right corner; up is free.
3. Light from the upper left, nearly frontal (pictures are mirrored). No shadow on the ground, no letters, no flags with signs, no religious shapes, no apples, no pretzel, no half-timber.
4. **Windows: clear pale-blue glass, no light inside**; that blue nowhere else on the building. Lanterns unlit.
5. One clear roof colour: brick-red, turquoise, honey, white-blue. Ornament = simple Kazakh curls carved on beams. Own yard with ONE soft grass rim, the same everywhere.
6. Checks of `fit.py`: squash of the plot ≤ 5 %; base line of the front wall and of the side wall within 4° of 30° (two points each, marked by hand in `marks.json`); alpha < 41 → 0; window mask from the blue; picking mask at 1/4. Then looked at by eye at 25 % size on our grass beside five others.

## 1. Buildings (21 orders; S1 15, R1 6)
| Name | Cells | What is drawn | Variants | Pixels | When |
|---|---|---|---|---|---|
| `b-bakery` | 4×4 | our bakery: cream walls, brick-red roof, striped awning, arched oven with fire on the left side, a giant патыр over the door, chimney; the front half of the plot is an open paved yard | window mask | 512 × 600 | S1, **gate 2** |
| `b-puff` Слоёная | 3×3 | honey roof shaped like folded layers, a big croissant over the door | mask | 384 × 460 | S1, **gate 2** |
| `b-cakes` Тортовая | 3×3 | round corner house, roof like poured chocolate with a white rim, berries as finial | mask | 384 × 460 | S1 |
| `b-mill` | 3×3 | have: `mill.png`; check walls and windows, else again | mask; sails apart | 384 × 460 | have |
| `b-farm` | 4×4 | low barn with turquoise roof at the back, open fenced yard in front with trough, churn, glass milk pipe; NO animals | mask | 512 × 460 | S1 |
| `b-garden` Ягодный сад | 3×3 | rows of berry bushes, small glass house, two hives, water barrel; low | – | 384 × 260 | S1 |
| `b-station` | 3×3 | small brick station with clock without figures, covered platform towards the upper right | mask | 384 × 420 | S1 |
| `b-flowers` | 2×2 | flower shop, buckets of flowers outside | mask | 256 × 300 | S1 |
| `b-cafe` Кофейня | 3×3 | again after `cafe.png` with a front wall on the axis; the cup stays on the roof | mask | 384 × 460 | S1 |
| `b-fountain` | 2×2 | stone fountain, two bowls, dry (water by code) | – | 256 × 260 | S1 |
| `b-school` | 3×3 | white school, blue roof, bell tower with a globe | mask | 384 × 460 | S1 |
| `b-stage` Летняя сцена | 3×3 | shell-shaped wooden stage, benches | – | 384 × 360 | S1 |
| `b-market` | 3×3 | four stalls with striped cloths round a well | – | 384 × 340 | S1 |
| `b-carousel` | 3×3 | base and posts / top apart (turns as a strip of 8 drawn steps of the top) | 2 pieces from 1 order | 384 × 420 | S1 |
| `b-library` | 3×3 | turquoise dome, columns, stone books beside the stairs | mask | 384 × 460 | S1 |
| `b-tea` Чайная-юрта | 3×3 | large white yurt with ornament band, wooden terrace, samovar | – | 384 × 360 | S1 |
| `b-hall` Праздничный зал | 3×3 | white hall, garlands, large arch | mask | 384 × 460 | R1 |
| `b-cinema` | 3×3 | rounded front, film reel on the roof | mask | 384 × 460 | R1 |
| `b-museum` Музей хлеба | 3×3 | house like a round loaf with a cross-cut roof, ears of wheat | mask | 384 × 420 | R1 |
| `b-lookout` | 3×3 | wooden lookout tower with a balcony | – | 384 × 560 | R1 |
| `b-music` | 3×3 | roof line like a dombra, open windows | mask | 384 × 460 | R1 |
| `b-green` Оранжерея | 3×3 | glass palm house | – | 384 × 420 | R1 |

## 2. Homes (15 orders; S1 10, R1 5)
`h-1` … `h-5`, 2×2, 256 × 320 each: ① log cottage ② white house with turquoise shutters ③ two gables ④ round-cornered with a balcony ⑤ tall narrow. Each in three states as edits of the first: `-0` as bought, `-1` a balcony or porch with carving added, `-2` one storey higher. Roof on a mask, tinted by code to three colours → 15 looks. `h-1-0` is in **gate 2**. S1: states 0 and 1; R1: state 2.

## 3. Building sites and wrappings (5 orders, S1)
| Name | Cells | What | Variants | Pixels |
|---|---|---|---|---|
| `s-site-1` `-2` `-3` | 3×3 (scaled 0.67 for 2×2) | low fence with crates and a table · cage of scaffolding with striped cloth · taller cage; front and back layer apart | 3 | 384 × 300 / 420 / 520 |
| `s-cloth` | 2×2, 3×3, 4×4 | tall present under cloth with a bow; bow apart | 3 sizes | 256 / 384 / 512 wide |
| `s-swing` | 2×2 | алтыбақан: six painted poles; the seat with ropes apart (swung by code) | 2 pieces | 256 × 400 |

## 4. Plinth and monuments (1 order, S1)
`m-plinth` 2×2, 256 × 200: round stone step with ornament, brass plate without letters (date by code). On it stands the already approved drawn good from `goods/<id>.webp` at 200 px: no other order. `m-cloth`: the small cloth over it, from `s-cloth`. Flowers and lamps round it from §5.

## 5. Decorations (26 on sale; 8 orders: S1 5, R1 3)
Have in `deco.png`: берёза, вишня, гортензия (= куст сирени), фонарь (redraw unlit), скамья, тюльпаны, тележка с хлебом.
| Order | Cells | Things | Pixels each | When |
|---|---|---|---|---|
| sheet A (9) | 1×1 | ромашки, ёлка, живая изгородь, плетень, фонарь unlit, камень с орнаментом, клумба, бочка с цветами, песочница | 128 × 160 (ёлка 128 × 240) | S1 |
| sheet B (9) | 1×1 | указатель (board empty; «Ақтөбе» a layer apart, not mirrored), зонтик со столиком, флаги с орнаментом, арка из цветов, часы, скульптура «Колос», колышек, корзина, деревянный ящик | 128 × 200 | S1 |
| `d-balloon`, `d-pond`, `d-yurt` | 2×2 | воздушный шар with basket (sways), прудик, юрта-шатёр | 256 × 420 / 160 / 260 | S1 |
| `d-gazebo`, `d-icecream` | 2×2 | беседка, киоск мороженого | 256 × 320 | R1 |
| sheet C (9) Палисадник | pieces round a 2×2 | flower edge ×2, white fence ×2, gate, lamp, arch with garland, pots, climbing roses | 128–256 wide | R1 |

## 6. People and animals (17 orders; S1 14, R1 3)
Twelve townspeople: учительница, школьник, школьница, дедушка в тюбетейке, бабушка в платке, почтальон, врач, машинист, садовница, студент, мама с коляской, музыкант.
| Name | What | Pixels | Orders | When |
|---|---|---|---|---|
| `p-bust` | twelve busts, facing us, light from the left; wanting | 228 × 228 (76 pt × 3) | 3 sheets of 4 | S1 |
| `p-bust-joy` | edits of the same sheets: eyes closed, chewing with pleasure | 228 × 228 | 3 | S1 |
| `p-walk-1…6` | школьница, дедушка, мама с коляской, почтальон, студент, бабушка: 4 steps towards down-right, 4 towards up-right, from one reference on a fixed grid. Legs that do not match → long coat | 64 × 104 a frame | 6 | S1 three, R1 three |
| `p-place` | sits on a bench, reads, waters, plays with a ball, plays the dombra, couple at a table, child on a swing, waves; two frames each | 96 × 120 | 2 | S1 |
| `p-crew` | three builders: hammer, carry, eat; two frames | 64 × 104 | 1 | S1 |
| `p-carts` | farmer with a hand cart, gardener with a barrow, train driver with a trolley, seen from the front (the morning) | 300 × 300 | 1 | S1 |
| `p-griffin` | our griffin in an apron from the town's angle: stands, carries a basket (reference `sova/front.webp`) | 128 × 160 | 1 | S1 |
Map animals (1 order, S1) `a-map`: three cows 96 × 80 in two poses, hen, cat asleep, cat sitting, dog, two birds.
Sheet D `a-joy` (1 order, R1): cat on a porch, bench with a family, garlands ×2, candle cake in a window, suitcases, cloth cart.

## 7. Vehicles (4 orders, S1)
| `v-side` | Тележка, Мотороллер, Фургон, Большой фургон, side view facing right, open bed with 3 / 4 / 5–6 / 7 empty hollows; trailer | 720 × 260 each | 2 |
|---|---|---|---|
| `v-map` | the same four, towards down-right and up-right | 128 × 110 | 1 |
| `v-train` | engine and two cars for the map along the rail | 384 × 200 | 1 |

## 8. The road (12 orders: S1 8, R1 4). Side view, for the sliding scene
| Name | What | Pixels | When |
|---|---|---|---|
| `r-back` | meadow, birches, hills, pale sky; joins left to right; road in front | 1536 × 660 | S1 |
| `r-mill`, `r-farm`, `r-garden`, `r-station` | each supplier's yard from the front with an empty wooden stall; mill without sails; farm with trough, glass pipe, churn, no cows | 1170 × 900 | S1, 4 |
| `r-cows` | three cows large: head up, chewing, happy | 420 × 340 each | S1 |
| `r-crates` | sacks: flour, rye, bran; crates: milk, butter, cream, curd, eggs | 192 × 192 | S1 |
| `r-crates-2` | sugar, nuts, chocolate, berries, bananas; жетон (honey tile with a little house, white ornament), sun, cloud, lunch basket | 192 × 192 | S1 |
| `r-steps-1`, `-2` | what the yards grow: fourth cow, hens, hives, scarecrow, second sail wheel, … 4 × 4 things in two sheets | ≤ 300 wide | R1 |
| `r-farm-2` + `r-mill-2` | the rebuilt yard, edits; garden and station by the same sheet of props | 1170 × 900 | R1, 2 |

## 9. Counter and kitchen (7 orders, S1)
`c-porch` wooden porch of the bakery from the front, even light, 1200 × 800 · `k-oven` open / shut (2 orders, edit), 840 × 840 · `k-tools` rolling pin, glass, knife, comb, bag, jug, sieve, tray, 300 each · `k-pour` cream and chocolate: stream, puddle rims, drops, 300 · `k-stand` wooden board, lace, porcelain with ornament, golden tray from above at the goods' angle, 840 wide · `k-dough` ball, rolled sheet, butter in envelope, layers from the side, ring, 600. Interiors: have (`world/`).

## 10. Goods (43 orders: S1 31, R1 12)
Large 840 × 840 (280 pt × 3), same camera: from above at about 35°. **Order the raw picture first, the baked one as its edit**; `match.py` refuses a pair whose outlines fit less than 97 % or are shifted more than 2 px. Stickers (222 px), bubbles (144 px) and dock pictures are cut from the finished one. No good enters without the owner's yes beside the photograph.
| Good | Pictures | Orders | When |
|---|---|---|---|
| **патыр** (full show) | raw disc · pressed · cut ring with sesame · baked · torn | 5 | S1 |
| **круассан шоколад-орех** (full) | triangle of layers · rolled raw · baked · dipped with nuts · opened honeycomb | 5 | S1 |
| **Фрамбини** (full) | sponge · cream with berries · closed white top · chocolate top with comb and berries · wedge drawn out | 5 | S1 |
| багет, деревенский, бородинский | raw, baked | 6 | S1 |
| посыпка, ватрушка | raw, baked | 4 | S1 |
| фисташка | finished (baked from the croissant) | 1 | S1 |
| облако, норвежский, тирамису | base, finished | 6 | S1 (−1: норвежский finished exists, upscaled) |
| меренговый рулет, Сан-Себастьян, три шоколада, банан, десерт «Фисташка» | base, finished | 10 | R1 |
| баноффи | finished | 1 | R1 |
| порционные: меренговый | have the other four | 1 | R1 |
Existing `goods/*.webp` (420 px) serve as references for the look and as monuments.

## 11. Ground and surroundings (8 orders, S1)
Seamless 512 × 512: `g-grass`, `g-earth`, `g-stone`, `g-tile` (our ornament), `g-water`, `g-sand`; edges and road joints by code. `g-rim-1`, `-2`: strips outside the world 2048 × 700: wheat, birches, white hill Ақ төбе with a flag. Rail 1 × 1, bridge 1 × 4: from `v-train`'s order.

## Sum
| | S1 | R1 more |
|---|---|---|
| Buildings 15/6 · homes 10/5 · sites 5/0 · plinth 1/0 · decorations 5/3 | 36 | 14 |
| People 14/3 · animals 1/1 · vehicles 4/0 | 19 | 4 |
| Road 8/4 · counter and kitchen 7/0 · goods 31/12 · ground 8/0 | 54 | 16 |
| **Orders** | **109** | **34** → 143 |
With rejects about 350–400 credits of 2 538. What costs is looking at each.
By code, never ordered: sails turning, smoke, steam, flour, water, light, window glow, soft shadows, butterflies, flags moving, confetti, arrows, green and red cells, rings of progress.

## Order of ordering
1. Gate 2: `b-bakery`, `b-puff`, `h-1-0`. 2. Gate 3 (one phone screen): `b-farm`, `b-garden`, `b-station`, `b-cafe`, `b-cakes`, `b-market`, `h-2-0`, ground, sheets A and B, `a-map`, `p-griffin`, `m-plinth`, `s-*`. 3. Gate 4: three full shows, `k-*`, `r-*` of S1, `v-side`, busts, `c-porch`, and the finished pictures of посыпка, ватрушка, багет. 4. The rest of S1. 5. R1 after his yes.
First load of the town ≤ 1.5 MB: the ~14 pictures in the opening frame, ground, people of S1. Textures ≤ 80 MB.
