# «ГОРОД» — game design, final (02.01.2027)

Proof of every number marked ▣: `node r/sim.js` → `r/sim.out`. First screen to scale: `python3 r/plan.py` → `r/plan.jpg`, coordinates `r/plan.json`. Pictures: `ART.md`. Code: `PLAN.md`. Why it is so: `r/decisions.md`.
⚠ = assumed, must be measured on people or phones. **S1** = first showing to the owner (content to level 18). **R1** = first release to customers (content to level 30).

## 0. The game in ten lines
1. You founded a bakery in Ақтөбе. Whenever you play, a **day of the town** passes: morning, noon, evening. The sun moves because you work, never by a clock.
2. Three times a day people come to the door. Over each head is what they dream of; some add «или» something else.
3. You choose what to bake. Every good shows its crates. **One place in the van = one kind of ingredient, any amount.** The brain of the game is one question: **can everybody be made happy with one trip?**
4. In the morning one supplier brings one crate to your door by himself. You choose whose: it takes no place in the van all day.
5. You drive along the suppliers and take what you need with your finger: mill → farm (bran for the cows, milk, churn) → garden → station.
6. One good is made by your own hand, large; the rest bake beside it. One sweep along the people: everybody bites, a melody plays.
7. Evening: 1–3 suns become stars, lunch goes to the builders, a house grows. Move anything, any time, free.
8. «Три в ряд» and «Башня» stay. Each of the three games alone fills every meter; played together they give more.
9. A real gift received in the shop stands in the town for ever as a monument with its date.
10. Nothing waits, runs out or is lost; nobody is angry; nothing is left to chance.

---
## 1. One day
`look` → `morning` → (`counter` ⇄ `road` → `bake` → `serve`) × 3 → `evening` → `look`. Left at any point, it continues from there. Guests come from a seed; a reload changes nothing. Days are made ahead while idle (2–4 ms ▣ on a desktop).

| Phase | Seconds ⚠ | On the screen | The player |
|---|---|---|---|
| **Look** | – | The town | «Печём», or a tap on the bakery |
| **Morning** (from level 8) | 4 | Today's wished goods in one row; under it three carts with faces: farmer, gardener, train driver, each with ONE crate | Touching a cart makes the goods that need its crate hop. Tap = that crate stands by the door all day. «Печём» without choosing = the crate most goods need |
| **Counter** | 7–14 | §2 | Chooses goods |
| **Road** | 2 + 1.8 a stop | §3 | One sweep a stop. Tap on the van = it does it all itself |
| **Bake** | 4.6 + 1.8 | §5 | One gesture for one good |
| **Serve** | 5 | Goods on glass | One sweep along all (or taps): bite, glow, one note a guest; all in one stroke = chord and applause |
| **Between** | 2.5 | Passers-by take what is left (1 жетон each, at most 4). The sun moves, the next people walk up | – |
| **Evening** | 6 | The suns come down as stars; the basket goes to the builders; lamps from the bakery outwards | «Новый день», or builds, or closes the phone |

A day is about 1.7 min ▣⚠, 26–33 % of it thinking.
- Each guest takes the dream if it is baked, else the «или» good. Whoever gets nothing stays and the counter comes back: bake for them too. **A day cannot end with somebody unhappy.**
- **The sun.** Three sun outlines stand in the sky over the porch all day. One trip for everybody → this wave's sun rises gold into its place. A second trip → it rests half behind a small white cloud. In the evening the same three become the stars: 2 each, at least 2 a day. No word, nothing red or grey; the second trip is always free.
- **«Подскажи»** (the griffin's hat) lays a full answer. That wave's sun stays behind its cloud. One can play like this for ever.

### 1.1 The three waves differ
| Wave | Guests (level 1 / 2–4 / 5–7 / 8+) | Character |
|---|---|---|
| Morning | 3 / 3 / 4 / 4 | a quick win; fills all places but one |
| Noon | 3 / 4 / 5 / 6 | the full puzzle; a cake or dessert is always part of a full answer |
| Evening | 3 / 4 / 5 / 6 | from level 6 **one rule of its own**, in turn, a picture over the door and its name once |

| Evening rule | From | What changes |
|---|---|---|
| Именинник | 6 | one guest with a candle dreams of a cake or dessert, no «или» |
| Молоковоз | 9 | milk, butter, cream and curd ride in ONE can; the van has one place fewer |
| Кот едет с нами | 12 | the cat sleeps on one place |
| Все за новым | 15 | three guests dream of the newest good |
| R1.1, one every five levels | 20, 25, 30… | «или» under a cover till touched · guests from the train · a tray for three |

### 1.2 The held thing
Once a day, at noon, one guest holds a thing for the town (a birch, a lamp). The generator gives it only to a guest whose dream is part of a full one-trip answer, so it never fights with the sun. Not served with the dream → he brings it again next day. First one a real day is a new thing; later ones that day pay 20 жетонов. Order = the list of §7.3.

### 1.3 The third evening of a real day
The evening after the third piece of work of the day (any game; second notch of «Дело дня») is **the big one**: garlands, music, families walk, builders bow. Then the camera shows ONE thing begun for the next visit, without words, in a fixed ring:
1. a family with suitcases on the platform → next visit they walk over and bring a thing;
2. a supplier's cart under a cloth → opened with a pull: a decoration;
3. a cake with a candle in a window → that home's birthday: the first evening is «Именинник» with that family, a garland stays on the house.
It happens at the first opening on a later calendar day and waits for ever. «Новый день» stays just as free, but quiet.

---
## 2. The counter
**Where.** Not on the map: the camera moves to the bakery, the town dims, six busts stand on a wooden porch drawn in SCREEN space, fixed places, no overlap, the same whatever the player has built.
- Visible height ≥ 620: two rows of three places 118 × 118, bust 76, bubble 48 beside the head. Lower: one row of six, 50 wide, bubble 46 above, «или» 30.
- **One bubble = ONE picture, the dream.** The second good is a badge on its lower corner joined by the word «или». Dream chosen → the badge goes away. Only the second chosen → it jumps into the bubble and the guest nods.

**Sheet** (312 high at 390 × 664), top to bottom:
1. **Van, 64.** Side view, its places as warm dents. Flour and bran ride beside the driver: they never take a place. Behind the van the small sun: rises as faces light up, gold when everybody is lit, slides behind the cloud the moment the trailer hooks on.
2. **Goods, 2 rows × 5 stickers 74 × 84, no scrolling**: every good wished in this wave, at most ten. Under each picture **its crates, 0–4 pictures of 17 pt**. Crates already in the van (and the one at the door) shine on ALL stickers at once: «this one costs nothing more now» is seen without a touch.
3. **Row, 56:** hat «Подскажи», orange «Поехали».

- **Tap a sticker** = chosen: it lifts, crates fly into the van, faces light up. Tap again = back.
- Hold 250 ms (moved < 6 pt) = the recipe with quantities (`мука 3 · масло 2 · шоколад 2 · орехи 1`), opened over the OTHER stickers, never over the van or the faces.
- More kinds than places → a little trailer with the rest. «Поехали» works from the first chosen good.

### 2.1 Places
Level 1: 3 (Тележка) · 2–4: 4 (Грузовой мотороллер) · 5–15: 5 (Фургон) · 16–23: 6 (Фургон) · 24+: 7 (Большой фургон). They come with the level, never for жетоны.

### 2.2 The generator (`waves.ts`, pure; reference code: `genDay`, `wave` in `sim.js`)
- Guests = the nine homes **in season** (changes every three days, two of them love the newest good); four favourites a home; the first drawn is the dream; one in four wants only the dream.
- The morning's three crates are one of the farm, one of the garden, one of the station. **With EACH of the three there is a full one-trip answer in all three waves.** So no choice is ever wrong: it changes which dreams fit (best 78 %, worst 71 % of guests at level 8 ▣).
- **How hard is set on purpose**: the generator runs the lazy chooser. Noon: 35 % solved by «what most want», 45 % not, 20 % not even by looking at crates. Evening: 15 / 35 / 35 %, and from level 12 in 15 % one exchange is not enough.
- What the eye can read: at most 10 goods; never two croissants or two dark loaves; багет at most once; from five goods on nobody's dream more than twice («Все за новым» excepted).
- A good that opens takes the place of the oldest favourite in a quarter of the homes (two at least, in turn); its picture shows over their roofs. In the first two waves afterwards it is part of a full answer. It is asked for on 87–99 % of the days at its own level ▣.

### 2.3 How much thinking gives ▣ (all three waves; in brackets the evening)
| Level | Goods | Anything | What most faces want | …and looks at crates | …and tries one exchange | Best |
|---|---|---|---|---|---|---|
| 3 | 4 | 60 % | 74 | 100 | 100 | 100 |
| 5 | 6 | 35 | 71 | 98 | 100 | 100 |
| 8 | 7 | 38 | 57 (40) | 83 | 95 (90) | 100 |
| 13 | 9 | 39 | 57 (41) | 87 | 94 (90) | 100 |
| 18 | 12 | 49 | 62 (48) | 79 | 92 (85) | 100 |
| 20 | 13 | 45 | 61 (45) | 77 | 91 (80) | 100 |
| 30 | 18 | 62 | 70 (54) | 82 | 91 (83) | 100 |

«Все мечты» in one trip is possible in about a quarter of waves at levels 8–15, half from 24 ▣: a mark of its own on the evening, for whoever looks for more than the sun.

---
## 3. The road: buying and bringing in
The sheet falls away, **the same van stays** and drives off. A painted road slides past from the side; only the needed suppliers come up, always in this order. At each the van stops, the crates stand on a stall with their жетон tags and glow. **One sweep takes them: they jump into the van's places, tiles fly into the supplier's hat.** Always whole and large, whatever the player has built on the map. Second trip = the same road at double speed with the trailer.

| Supplier | What one sees |
|---|---|
| **Мельница** (always first) | sails, two sacks: flour AND bran. The bran is for the cows |
| **Ферма** | bran goes into the trough, three cows eat, milk runs up the glass pipe into cans, the churn turns it into butter, cream or curd. **The first farm stop of a day is by hand**: one swipe along the cows («Коровы сыты»). Later that day they are fed |
| **Ягодный сад** | sprinkler, bushes, hives |
| **Станция** | the train with sugar, nuts, chocolate, bananas |

Nobody has enough жетонов → the crate comes with a handshake instead of the tag. Crates are fresh for the wave and used up: no store, no stock to count. Crates cost 8–25 % of a day's takings ▣.
On the map the little van also cruises the player's roads as scenery.

## 4. Goods
Amounts are kitchen units, never our техкарта. A tray is enough for everybody who wants it; a cake is cut, the guest carries the порционный. Names as in the shop, never «Nutella».

| Lvl | Good (shelf id) | Family | Recipe shown | Places | Pays |
|---|---|---|---|---|---|
| 1 | Патыр «Юбилейный» `patyr` | хлеб | мука 3 · молоко 1 · кунжут | 1 | 6 |
| 1 | Булочка с посыпкой `bun-crumb` | сдоба | мука 2 · молоко 1 · масло 1 · сахар 1 | 3 | 7 |
| 2 | Круассан «Шоколад и орех» `cr-nutella` | слойка | мука 2 · масло 2 · шоколад 2 · орехи 1 | 3 | 9 |
| 3 | Багет `baguette` | хлеб | мука 3 · закваска | 0 | 6 |
| 4 | Ватрушка с вишней `vatrushka` | сдоба | мука 2 · творог 2 · ягоды 1 · яйца 1 | 3 | 7 |
| 5 | **Торт «Фрамбини»** `frambini` | торт | мука 2 · шоколад 4 · сливки 3 · ягоды 3 · яйца 2 | 4 | 12 |
| 8 | Десерт «Облако» `cloud` | десерт | мука 1 · шоколад 2 · яйца 2 · сливки 3 | 3 | 10 |
| 10 | Норвежский торт `norwegian` | торт | мука 1 · яйца 4 · сахар 2 · сливки 2 · ягоды 2 | 4 | 12 |
| 12 | Круассан «Фисташка» `cr-pistachio` | слойка | мука 2 · масло 2 · орехи 2 · сливки 1 | 3 | 9 |
| 14 | Хлеб «Деревенский» `village` | хлеб | мука 3 · ржаная 1 · закваска | 1 | 6 |
| 16 | Хлеб «Бородинский» `borodinsky` | хлеб | ржаная 3 · мука 1 · сахар 1 · закваска | 2 | 6 |
| 18 | Тирамису `tiramisu` | десерт | мука 1 · сливки 3 · яйца 2 · сахар 1 · шоколад 1 | 4 | 10 |

**S1 = these 12.** R1 adds: Меренговый рулет 20 · Круассан «Баноффи» 22 · Сан-Себастьян 24 · Три шоколада 26 · Банан в шоколаде 28 · Десерт «Фисташка» 30 (crates of all in `sim.js`, `GOODS`). Later the rest of the shelf, one every second level. Булочка с орехами, булочка с маком and medoviks enter only after the owner has approved their large picture: he found them ugly. **Law: no good enters the game before its 280-pt picture is approved beside the real photograph.**
A dream pays × 1.5, rounded. Crate prices: ржаная 1 · молоко, масло, сливки, творог, яйца, сахар 2 · орехи, шоколад, ягоды, банан 3 · flour and bran 1 together. Закваска: a jar that breathes on the shelf, never bought.
Baking houses: Пекарня (хлеб, сдоба), Слоёная (level 2), Тортовая (level 5). They come ready under a bow. A good opens with the LEVEL even if its house lies in the box.

---
## 5. Baking
**One good a wave by hand**, by default the newest without lace, else a cake; a tap on another tray takes that one. All others go through the oven at the same time beside it (1.8 s in all). Product 280 pt (on narrow screens width − 100), the kitchen the player has reached in «Мир» behind it. Only tools, no hands.

**Three shows are made completely; every other good uses its family's.**
| Family | Show | Gesture | Same family |
|---|---|---|---|
| **Хлеб, сдоба — Патыр** | flour, milk, ball | press the middle, then run round the ring: cuts turn like a turbine, sesame rains | багет: slanting cuts · деревенский: cross cut · бородинский: wet palm · посыпка: crumb strewn by the finger · ватрушка: press the well, curd and cherries fall in |
| **Слойка — Круассан** | butter in an envelope, layers from the side | three pulls roll it up | шоколад: half dipped · фисташка, баноффи: a zigzag on top |
| **Торт, десерт — Фрамбини** | sponge, cream, berries | hold in the centre, chocolate flows outwards, let go at the rim | облако: one turn of cream · норвежский: tap, it crackles · тирамису: cocoa strewn |

- Dough → baked changes **at a covering moment** (oven glow, flour puff, steam), never by a colour spreading over the picture. Only the chocolate pour has a moving glossy lip; it is drawn by code over a plain top. Squash and stretch, no spring net.
- First time of a good 7–9 s, then 4–5. A tap shortens, never below 1.6 s. No gesture → it happens by itself, just as beautiful. There is no bad product.
- **«Безупречно»**: cut ≤ 14 pt from the glowing line · ring ≥ 300° in all, several strokes count, begins anywhere · press ≤ 18 pt from the centre · pulls within ± 20 % · pour within ± 9 % of the rim · tap always. It gives the good's **stand**: wooden board → lace (3) → porcelain with our ornament (10) → golden tray (25), seen in the guests' hands. In R1.1 each stand also opens a second pattern to draw.

---
## 6. The map and free placement
**Grid**: true isometric, one constant everywhere: `TW = 64, TH = 36.95` pt at zoom 1; art 128 px a cell. `x = (i − j)·TW/2`, `y = (i + j)·TH/2`. Zoom 0.42–**1.0** (art is not sharp beyond at DPR 2); opening 0.53, iPad 0.72.
**World** 40 × 40 = 100 plots of 4 × 4. Fixed 21: railway (j 8–11) with the station 3 × 3, its square, river (j 32–35) with sandy bank and bridges. Open at the start 16; to win 63. Outside: painted meadow, wheat, birches, the white hill Ақ төбе with a flag; no sky. Unopened land is a flowering meadow with a peg.
**Footprints: squares only.** 4 × 4 Пекарня, Ферма · 3 × 3 all other working and public buildings · 2 × 2 homes, flower shop, fountain, swing, monuments, big decorations · 1 × 1 the rest. Пекарня owns a paved forecourt 2 × 4, laid by code, moved with it. Doors look down-right; mirrored, down-left.

**Moving: everything except rail, station, river; from the first second, free, without limit.** One state «in hand», two ways in:
- **Tap** on a movable thing → its answer (mill whirls, cow moos, a family looks out with its four favourites) and for 2 s a four-arrow handle; dragging the handle lifts at once. While «Строить» is open every tap lifts. Holding anything 350 ms lifts it too.
- **In hand**: it bobs on green cells (red where taken) with four arrows round its base. Dragging from ANYWHERE moves it, 90 pt above the finger, cell by cell with a wooden tick; a tap on free ground jumps it there. Three 60-pt buttons at the lower right: **✓** (puts down) · повернуть · в ящик. «Назад» returns it. Held and dragged directly → let go on free ground = placed.
- New things arrive the same way: in hand at the centre of the view.
- Near an edge the map glides; two fingers always move the map; undo 20 steps.
- «Ящик» takes anything for ever. Nothing can be sold, broken or lost.
- **Roads**: brush; земля, камень, плитка с орнаментом, трава. Free, knit by themselves.
- **No score for placing, ever.** The town answers: guests walk home along YOUR roads and sit on the nearest bench with what they got; children run to the swing; a cat picks a porch.

**Light**: one global colour grade: morning rosy gold → noon → evening gold. Morning wave = a circle growing from the bakery in 2.5 s; whatever it touches wakes (shutters, sails, fountain, cows, whistle, hens, people), each the next note of our tune. Windows are clear pale-blue glass by day and filled warm in the evening from a mask, each with a soft glow on the ground.
**People**: six walk (four drawn steps), others sit, water, read, play in place. 10 in sight at the opening, at most 20. The griffin stands at the door.

## 7. Building
### 7.1 Two honest sources
**Lunch for the builders** = finished work of any game. Feeds public buildings, land, storeys. Cannot be bought.
**Жетон** = the town's tile, a honey-glazed tile with a little house. Buys homes, decorations, gardens, yards, feasts, crates. **Never on the first screen**: tiles fly into a wooden box at the bakery's door; the number stands only inside «Строить» beside the prices.

| Lvl | Ready, under a bow | Public building → lunches |
|---|---|---|
| start | Пекарня, Мельница, Ферма, Станция, 2 homes | – |
| 2 | **Слоёная** | Цветочная лавка → 1 |
| 3 | – | Кофейня → 1 |
| 5 | **Тортовая, Ягодный сад** | – |
| 6 | Фонтан | – |
| 7 · 9 · 11 | – | Школа → 3 · Летняя сцена → 4 · Рынок → 4 |
| 13 | **Карусель** | – |
| 15 · 17 | – | Библиотека → 6 · Чайная-юрта → 7 |
| 19 · 21 · 23 · 25 · 27 · 29 (R1) | – | Праздничный зал 7 · Кинотеатр 8 · Музей хлеба 8 · Смотровая башня 9 · Музыкальная школа 10 · Оранжерея 11 |

With the goods of §4, the evening rules and the bigger vans every level 1–30 brings something with a picture, besides a home to sell. After 30 each level gives a decoration or a home's new look, never an empty card.
**Homes**: on sale `2 + level`, at most 30; №n costs `round10(20 + 18n)`, at most 600. Buying = **three families** with faces and their four favourites: whom to invite. They really come to the counter.
**Land**: 3 lunches (plots 1–10), 4 (11–25), 5 (26–45), 6 (46–63); each has one found thing. **Storeys**: every home two steps, 4 and 8 lunches.
**How it grows**: three stages shared by all buildings: fence with crates → cage of scaffolding with striped cloth → taller cage, the roof peeping out. Inside a stage: gold loaves on the builders' table, one more flag. The last lunch: the cloth drops, the finished building stands.
The player chooses the site; lunches without one lie on the table. Everything built and fed → 1 lunch = 20 жетонов.

### 7.2 What the жетоны are for
| | Steps | All |
|---|---|---|
| Homes | 28 | 7 870 |
| Decorations | 26 | 2 510 |
| Палисадники: each home 200 / 400 / 800 (flowers → fence and lamp → arch) | 90 | 42 000 |
| Дворы поставщиков: each of four 300 / 600 / 1 000 / 1 600 / 2 500: four things one sees at every stop (a fourth cow, a hive…), the fifth = the yard rebuilt and **its crates without a tag for ever** | 20 | 24 000 |
| **Праздник**: 500, once a real day, for ever: garlands, music, costumes, one guest more at every wave; leaves a dated garland | ∞ | |

A family pleased with its dream 3 / 7 / 15 times: a cat on the porch / the family on a bench before the house / its favourite good as a sign over the door.

### 7.3 Decorations (the order in which guests and levels give them)
5: тюльпаны, ромашки · 10: берёза, куст сирени, ёлка · 20: вишня, живая изгородь, плетень · 30: фонарь, скамья, камень с орнаментом · 40: клумба, бочка с цветами, указатель «Ақтөбе» · 60: зонтик со столиком, песочница, тележка с хлебом · 90: флаги с орнаментом, арка из цветов · 120: часы, беседка 2×2 · 200: скульптура «Колос», киоск мороженого 2×2 · 400: прудик 2×2, юрта-шатёр 2×2, воздушный шар 2×2. The алтыбақан 2×2 is a present (§10.2).

### 7.4 «Грифон строит»
For whoever plays only the other games. On until the player has placed three things, switch in «Строить». After a win, on the first screen, ONE thing happens in 1.5 s with the camera on it: a building, a storey, a plot, a home. Places from `plan.json`, then the first free spot by a road. He never moves what the player placed.

---
## 8. Three games, one growth
### 8.1 Pay (one table, `PAY` in `rewards.ts`)
All stars count double from now on: `starsFor(n) = 2 · min(25, 2 + ⌈0.6n⌉)` and every player's total is doubled in the same step, so nobody's level or bar moves.
| | День города | «Три в ряд» won | «Башня» won |
|---|---|---|---|
| Blue stars | 2 a sun, at least 2 | 2 × its gold stars (2 / 4 / 6) | **1** |
| Work | 1 | 1 | ¼ |
| Ears, through `earn()` | `power(level)` | `power(level)` | `⌈power/4⌉` |
| Lunches | 1 | 1 | ¼ |
| Жетоны | 80 → 165 net ▣ | 40 % of a day at this level | 10 % |
| First win of the day | +4★, +1 lunch | the same | the same |
- **«Дело дня»**: after 1, 3, 5 pieces of work +2, +4, +6★. One bar for all games.
- **Three lamps** on the three game buttons: a win in a game whose lamp is dark lights it; the second lamp +1★, the third +2★ and they go out. Any number of times. A game already lit again → only its lamp stays.
- Why the tower pays 1: by our own bots a won tower is 9.6 cakes and under 8 s of moving cake, 15–28 s in all; paid by its gold stars it gave 2–3 times more a minute than anything else. Its gold stars stay on its levels and in «Мастерство». Say it to the owner in one sentence.
- Today's three tasks go; «Дело дня» replaces them.

### 8.2 Ears: one door, two leaks closed FIRST
```ts
earn(road, n): got = max(0, min(n, playRoom(road), earsTo(road.i) - road.buy - road.play)); road.play += got
walk: into the next gift cross bought ears only: over = max(0, buy - (need - play)); play = 0
swap(i, id): play = min(play, round(earsTo(i, new) × PLAY_PART))
```
Level-up ears too. A button shows exactly what `earn` returns. ▣ Everybody filling the cap costs 4.3 % of purchases in raw materials, nobody playing 2.7 %: plan with 4.3 %. No new real cost.
**The gift never leaves the evening.** The next gift stands in the town under a cloth on its plinth from the start. Ears fly to it. Its bar has two parts: played (40 %) and the shop's. When the played part is full, every finished day adds one flower or lamp to the plinth, up to 12; they stay on the monument. The shop's part shows a small picture of our door with an ear: no sentence, no call to buy.

### 8.3 Each game sends a thing (waits for ever, at most 3, more → 10 жетонов each)
| From | To | |
|---|---|---|
| first and every third «Три в ряд» won that day | **поднос** of a good from that board | the griffin brings it AFTER the van, at the sweep: whoever dreamt of it and got «или» gets the dream |
| first and every eighth «Башня» | **торт с башни** | the same for any one guest |
| a day with three suns | one helper for «Три в ряд», one a day | |
| a purchase in the shop | **угощение** for the guests of the next day: the good on the check | as the tray, all three waves |
They light no face at the counter and free no place: the question stays the player's own. Pictures without captions.
Laws with tests: no act of the town needs another game and the reverse; both games run with the town's state deleted; no text says «сыграй в…».

### 8.4 League
Purchase stars and the doubled part of the hot oven go to the level only: `withStars(p, n, { league: false })`. In the demo the rivals stay invented and say so. **For real customers no invented people**: until there are enough real players the tab shows «моя неделя» against «моя лучшая неделя».

---
## 9. «Я становлюсь лучше»
Blue star and titles = how long we are together. **«Мастерство»** = what I can do; second tab behind the star. It only rises: bests, never averages. Hints, purchases and time do not count. An untouched craft is not shown.
| Craft | Measured | Пробую → Умею → Уверенно → Мастерски |
|---|---|---|
| **Пекарня: с первого раза**, one row for each van | longest run of noon and evening waves in which the trailer never appeared while choosing | 0 · 3 · 6 · 12 in a row. At level 13 ▣ «looks at crates» needs about 4 / 13 / 69 waves for it, «one exchange in the head» 4 / 10 / 19, «what most want» 18 / 215 / never. A bigger van opens a new row |
| **Пекарня: руки** | goods on porcelain | 0 · 3 · 8 · 12 |
| **Три в ряд** | best median of 10: moves left against the middling player | < 0 · 0 · 3 · 6 |
| **Башня** | best median of 10: miss as share of the cake | > 12 · 12 · 7 · 4 % |
Each row has «Тогда | Сегодня»: her first патыр with her own line beside today's. Praise names a true deed: «С первого раза» · «Ровный срез» · «Коровы сыты» · «Все мечты».
The town keeps its layout of day 1, 7, 30, 90, 365 (a slider then ↔ today). **Every placing is logged from the first release.**

## 10. Screens
### 10.1 First screen, 390 × 664 (`r/plan.jpg`)
- Top 52: back · star with title and bar · sound. Nothing with a number that could be money.
- Town: the rest. In sight: bakery, mill, farm with three cows, garden, station, Слоёная, Тортовая, Кофейня, 2 homes, the market under its cage, the present, the plinth, three monuments along the bank; grass, water and road 53 %. `plan.py` refuses a plan where bakery, present, farm, mill or garden is covered by more than 10 %.
- Above the buttons: the next real gift 150 × 50 (photograph, two-part bar) left, «Строить» right, «Забрать в магазине» at the left edge when a gift waits.
- **Three equal buttons 118 × 60: «Печём» orange with the griffin · «Три в ряд» blue · «Башня» pink**, a lamp on each, the bar of «Дело дня» under them.
- Tabs 56: Город · Подарки · Мир · Лига. «Мир»: a tap on a reached place makes it MY KITCHEN. Place 3 becomes «Центр Ақтөбе».
- While something is in hand, baked or served all this leaves the screen. Demo strip: заново · с нуля · полный колос · покупка.
- 320 wide: gift 128, buttons 94. iPad: map edge to edge, sheets 600 in the middle; landscape later (after R1).
- **One law of the real thing**: a real good has one look used nowhere else: the photograph, the white coupon, the words «Забрать в магазине». Everything in the town is drawn. «Есть у нас» with the photo stands only in the recipe book.

### 10.2 The link, first seconds (SHOWN town: level 12, 6 stars short of 13)
Clouds move gently until every building in the frame is on the card; then the clock starts.
| s | |
|---|---|
| 0–1 | Clouds part. Rosy light, oven glowing |
| 1–3 | The circle of light. Mill turns; **a cow eats, a can hops onto the little van, it drives to the bakery** |
| 3–6 | Over the bakery a round window opens, 110 pt: **chocolate closes over «Фрамбини»**. A guest at the door dreams of it, takes the wedge, bites |
| 6 | The window stays and breathes; the present on the lawn hops |
| tap on the window or «Печём» | the day begins; the first thing by hand is the pour over «Фрамбини» within 20–25 s |
| tap on the present | cloth flies, **an алтыбақан as tall as a house is in his hand**; ✓ → children run up and swing |
At second 6 one still shows a cow, the van, a product being made and a guest with a bubble. He can touch at any moment.
**First wave, by hand**: butter stands at the door. Four guests: «Фрамбини» · «Фрамбини» или ватрушка · «Облако» или «Фрамбини» · круассан или патыр. The road passes all four suppliers. ▣ Фрамбини + круассан = one trip; + «Облако», which costs nothing more, = all four dreams, exactly 5 places. Six guests from noon on.
**First evening**: at least 8 stars → level 13 → **the carousel arrives**; 4 ears are missing to «Норвежский, порционный» and a win brings 4 → **a real gift**, its monument unveiled; the market's last lunch → its cloth drops.
State: жетоны 180 · road `{ i: 3, buy: 96, play: 50 }` · three monuments by the river · market 3 of 4 · `plan.json`. «полный колос» shows an evening with the played part full.

### 10.3 A newcomer («с нуля»): one new gesture a wave
The first two times a pale hand shows the stroke on the object every 1.5 s and the game waits 6 s before finishing it itself; then 2.5 s; 1.2 s after five successes. Finger down = the clock stops.
| | New | Content |
|---|---|---|
| start | put down | The bakery in hand: «Где встанет пекарня?» ✓, it grows to full size |
| day 1, wave 1 | sweep | three want патыр, six lie ready |
| wave 2 | tap a sticker; the ring | патыр ×3; the van loads itself |
| wave 3 | sweep the crates; the cows | патыр · булочка · булочка или патыр: both, 3 places, one trip |
| evening | place a home | stars, level 2; a family with suitcases, 40 жетонов from the neighbours' box |
| day 2 | «или», shared goods | булочка ×2 + «патыр или булочка» (one good pleases all) · круассан или булочка, булочка, патыр (the small wish saves a place) · круассан, круассан или патыр, булочка (shares butter; one exchange solves it) |
From level 3 waves come from the generator. Both other games are open from the first second.

### 10.4 Sheets
**Строить** (38 % high): Дома · Украшения · Дороги · Ящик; purse here; what waits under a bow first. · **Рецепты**: shelf order, stand, recipe, «Есть у нас». · **Level up** as now, then the building in hand. · **Site**: picture, loaves, «Строить здесь».
**All words**: Печём · Три в ряд · Башня · Город · Подарки · Мир · Лига · Строить · Забрать в магазине · Дома · Украшения · Дороги · Ящик · Повернуть · Назад · Отменить · Готово · или · Поехали · Подскажи · Новый день · Строить здесь · Открыть землю · Рецепты · Мастерство · Уровень · Тогда · Сегодня · the four steps · Безупречно · С первого раза · Ровный срез · Коровы сыты · Все мечты · Дело дня · Праздник · Печь горячая · Есть у нас · Где встанет пекарня? · Грифон строит · the evening rules · names.
**Never**: не хватает, не влезает, заказ, доставка, завтра, последний, потерял, купить, гостинец, за покупку, a minus, ₸.
Coming back after ≥ 3 h: the box at the door is full: `⌊min(h, 12)/12 × ½ × day's net⌋`. One tap, no window.

## 11. The real shop
**Purchase**: ears, stars to the level, 24 h «Печь горячая» (shown as thanks after the fact, never as an offer before), угощение next day. **Gift received**: its plinth is unveiled: the good as tall as a house, date on brass.
**The base, for the server** (`total` = our own goods, money really paid, minus returns; no goods под реализацию, no part paid by points or certificate): `ears = ⌊total/100⌋ − given`, `stars = 2·⌊total/1000⌋ − given`, counted on ONE running total a customer. Hot oven and угощение at most once a day, from a check of ≥ 500 ₸ of own goods. A return lowers the total; nothing is taken away on screen, next purchases fill the gap. Test: 40 checks of 50 ₸ = one of 2 000 ₸.
**Law**: no call to buy addressed to a child, no purchase that lifts one person above others, no chance. A lawyer reads the purchase texts once before customers see them.

---
## 12. Growth ▣
| Lvl | ★ to next | Days of the town | Net a day | Earned | Home | Left | Minutes ⚠ |
|---|---|---|---|---|---|---|---|
| 1 | 6 | 0.7 | 81 | 59 | 40 | 19 | 1 |
| 2 | 8 | 1.0 | 97 | 94 | 60 | 34 | 3 |
| 3 | 8 | 1.0 | 95 | 92 | 70 | 22 | 4 |
| 4 | 10 | 1.2 | 89 | 108 | 90 | 18 | 6 |
| 5 | 10 | 1.2 | 117 | 142 | 110 | 32 | 9 |
| 6 | 12 | 1.5 | 121 | 184 | 130 | 54 | 11 |
| 7 | 14 | 1.8 | 122 | 217 | 150 | 67 | 15 |
| 8 | 14 | 2.0 | 149 | 291 | 160 | 131 | 19 |
| 9 | 16 | 2.2 | 149 | 326 | 180 | 146 | 23 |
| 10 | 16 | 2.1 | 152 | 320 | 200 | 120 | 27 |
| 11 | 18 | 2.4 | 153 | 365 | 220 | 145 | 32 |
| 12 | 20 | 2.7 | 151 | 403 | 240 | 163 | 38 |
| 13 | 20 | 2.7 | 151 | 403 | 250 | 153 | 43 |
| 14 | 22 | 2.9 | 146 | 424 | 270 | 154 | 49 |
| 15 | 22 | 3.0 | 144 | 435 | 290 | 145 | 55 |
| 16 | 24 | 3.3 | 146 | 490 | 310 | 180 | 62 |
| 17 | 26 | 3.5 | 147 | 517 | 330 | 187 | 69 |
| 18 | 26 | 3.7 | 147 | 545 | 340 | 205 | 77 |
| 19 | 28 | 3.9 | 152 | 594 | 360 | 234 | 85 |
| 20 | 28 | 4.2 | 155 | 650 | 380 | 270 | 93 |
| 21 | 30 | 4.4 | 154 | 673 | 400 | 273 | 102 |
| 22 | 32 | 4.6 | 151 | 701 | 420 | 281 | 112 |
| 23 | 32 | 4.6 | 152 | 694 | 430 | 264 | 121 |
| 24 | 34 | 4.8 | 152 | 724 | 450 | 274 | 131 |
| 25 | 34 | 4.6 | 152 | 693 | 470 | 223 | 140 |
| 26 | 36 | 4.9 | 162 | 794 | 490 | 304 | 150 |
| 27 | 38 | 5.1 | 165 | 836 | 510 | 326 | 161 |
| 28 | 38 | 5.4 | 169 | 915 | 520 | 395 | 172 |
| 29 | 40 | 5.7 | 167 | 949 | 540 | 409 | 183 |
| 30 | 40 | 5.6 | 166 | 930 | 560 | 370 | 195 |

### 12.1 Players
Purchases equal for all: 4 000 ₸ every 12 days. Light = 6 min, three days a week; daily = 15; hooked = 60. Averages of six runs; level is the whole ladder, goods end at 18 because R1 has 18. Gifts: with play (without play).
| Plays | How much | Day | Level | Goods | Public | Homes | Storeys | Land | Gardens | Yards | Жетоны earned | Ears by play | Gifts |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| только «Три в ряд» | light | 1 | 4 | 5 | 2 | 5 | 0 | 1 | 0 | 0 | 127 | 8 | 0 (0) |
| только «Три в ряд» | light | 7 | 11 | 8 | 3 | 8 | 1 | 1 | 0 | 0 | 454 | 41 | 2 (1) |
| только «Три в ряд» | light | 30 | 24 | 15 | 9 | 17 | 2 | 2 | 0 | 0 | 2507 | 105 | 3 (2) |
| только «Три в ряд» | light | 90 | 42 | 18 | 15 | 30 | 8 | 9 | 0 | 0 | 8244 | 242 | 5 (4) |
| только «Три в ряд» | daily | 1 | 7 | 6 | 2 | 7 | 0 | 1 | 0 | 0 | 364 | 8 | 0 (0) |
| только «Три в ряд» | daily | 7 | 26 | 16 | 9 | 19 | 3 | 3 | 0 | 0 | 3403 | 61 | 2 (1) |
| только «Три в ряд» | daily | 30 | 57 | 18 | 19 | 30 | 17 | 17 | 30 | 3 | 16265 | 121 | 3 (2) |
| только «Три в ряд» | daily | 90 | 130 | 18 | 25 | 30 | 60 | 54 | 81 | 8 | 49158 | 361 | 5 (4) |
| только «Три в ряд» | hooked | 1 | 13 | 9 | 5 | 14 | 3 | 3 | 0 | 0 | 1810 | 8 | 0 (0) |
| только «Три в ряд» | hooked | 7 | 47 | 18 | 17 | 30 | 15 | 16 | 30 | 0 | 14756 | 61 | 2 (1) |
| только «Три в ряд» | hooked | 30 | 136 | 18 | 25 | 30 | 60 | 63 | 90 | 17 | 66166 | 121 | 3 (2) |
| только «Три в ряд» | hooked | 90 | 366 | 18 | 25 | 30 | 60 | 63 | 90 | 20 | 199836 | 361 | 5 (4) |
| только «Башня» | light | 1 | 4 | 5 | 2 | 4 | 0 | 0 | 0 | 0 | 112 | 8 | 0 (0) |
| только «Башня» | light | 7 | 10 | 8 | 4 | 7 | 0 | 1 | 0 | 0 | 420 | 44 | 2 (1) |
| только «Башня» | light | 30 | 22 | 14 | 8 | 16 | 2 | 3 | 0 | 0 | 2259 | 118 | 3 (2) |
| только «Башня» | light | 90 | 39 | 18 | 15 | 29 | 8 | 8 | 0 | 0 | 7652 | 251 | 5 (4) |
| только «Башня» | daily | 1 | 6 | 6 | 2 | 6 | 1 | 1 | 0 | 0 | 312 | 8 | 0 (0) |
| только «Башня» | daily | 7 | 24 | 15 | 9 | 19 | 3 | 3 | 0 | 0 | 3112 | 61 | 2 (1) |
| только «Башня» | daily | 30 | 52 | 18 | 18 | 30 | 16 | 16 | 30 | 0 | 14839 | 121 | 3 (2) |
| только «Башня» | daily | 90 | 119 | 18 | 25 | 30 | 60 | 45 | 77 | 8 | 45818 | 361 | 5 (4) |
| только «Башня» | hooked | 1 | 12 | 9 | 5 | 13 | 2 | 3 | 0 | 0 | 1631 | 8 | 0 (0) |
| только «Башня» | hooked | 7 | 43 | 18 | 16 | 30 | 14 | 15 | 23 | 0 | 13393 | 61 | 2 (1) |
| только «Башня» | hooked | 30 | 119 | 18 | 25 | 30 | 60 | 63 | 90 | 13 | 61000 | 121 | 3 (2) |
| только «Башня» | hooked | 90 | 317 | 18 | 25 | 30 | 60 | 63 | 90 | 20 | 185062 | 361 | 5 (4) |
| только город | light | 1 | 4 | 5 | 2 | 6 | 0 | 0 | 0 | 0 | 273 | 8 | 0 (0) |
| только город | light | 7 | 11 | 8 | 4 | 11 | 1 | 1 | 0 | 0 | 1144 | 41 | 2 (1) |
| только город | light | 30 | 23 | 14 | 9 | 23 | 2 | 2 | 0 | 0 | 5495 | 96 | 3 (2) |
| только город | light | 90 | 42 | 18 | 15 | 30 | 6 | 7 | 34 | 4 | 17953 | 225 | 5 (4) |
| только город | daily | 1 | 7 | 6 | 3 | 9 | 0 | 1 | 0 | 0 | 945 | 8 | 0 (0) |
| только город | daily | 7 | 24 | 15 | 8 | 25 | 3 | 3 | 6 | 0 | 7658 | 61 | 2 (1) |
| только город | daily | 30 | 55 | 18 | 19 | 30 | 13 | 14 | 64 | 8 | 35381 | 121 | 3 (2) |
| только город | daily | 90 | 134 | 18 | 25 | 30 | 60 | 38 | 90 | 20 | 107972 | 361 | 5 (4) |
| только город | hooked | 1 | 13 | 9 | 5 | 15 | 3 | 4 | 11 | 0 | 5057 | 8 | 0 (0) |
| только город | hooked | 7 | 44 | 18 | 16 | 30 | 14 | 14 | 60 | 7 | 33047 | 61 | 2 (1) |
| только город | hooked | 30 | 133 | 18 | 25 | 30 | 60 | 63 | 90 | 20 | 144475 | 121 | 3 (2) |
| только город | hooked | 90 | 377 | 18 | 25 | 30 | 60 | 63 | 90 | 20 | 435116 | 361 | 5 (4) |
| город и «Три в ряд» | light | 1 | 4 | 5 | 2 | 5 | 0 | 1 | 0 | 0 | 158 | 8 | 0 (0) |
| город и «Три в ряд» | light | 7 | 12 | 9 | 4 | 9 | 1 | 1 | 0 | 0 | 756 | 46 | 2 (1) |
| город и «Три в ряд» | light | 30 | 26 | 16 | 10 | 21 | 2 | 2 | 0 | 0 | 3990 | 98 | 3 (2) |
| город и «Три в ряд» | light | 90 | 46 | 18 | 16 | 30 | 10 | 11 | 22 | 0 | 13226 | 240 | 5 (4) |
| город и «Три в ряд» | daily | 1 | 7 | 6 | 2 | 8 | 1 | 1 | 0 | 0 | 570 | 8 | 0 (0) |
| город и «Три в ряд» | daily | 7 | 26 | 16 | 10 | 23 | 3 | 3 | 0 | 0 | 5295 | 61 | 2 (1) |
| город и «Три в ряд» | daily | 30 | 61 | 18 | 20 | 30 | 16 | 17 | 53 | 4 | 25750 | 121 | 3 (2) |
| город и «Три в ряд» | daily | 90 | 148 | 18 | 25 | 30 | 60 | 62 | 90 | 20 | 79005 | 361 | 5 (4) |
| город и «Три в ряд» | hooked | 1 | 14 | 10 | 5 | 16 | 3 | 4 | 2 | 0 | 3412 | 8 | 0 (0) |
| город и «Три в ряд» | hooked | 7 | 49 | 18 | 17 | 30 | 14 | 15 | 50 | 4 | 24231 | 61 | 2 (1) |
| город и «Три в ряд» | hooked | 30 | 146 | 18 | 25 | 30 | 60 | 63 | 90 | 20 | 105662 | 121 | 3 (2) |
| город и «Три в ряд» | hooked | 90 | 406 | 18 | 25 | 30 | 60 | 63 | 90 | 20 | 318309 | 361 | 5 (4) |
| все три | light | 1 | 4 | 5 | 2 | 5 | 0 | 1 | 0 | 0 | 142 | 8 | 0 (0) |
| все три | light | 7 | 12 | 9 | 4 | 9 | 1 | 1 | 0 | 0 | 727 | 46 | 2 (1) |
| все три | light | 30 | 26 | 16 | 10 | 21 | 2 | 3 | 0 | 0 | 3857 | 102 | 3 (2) |
| все три | light | 90 | 49 | 18 | 17 | 30 | 13 | 13 | 21 | 0 | 13001 | 243 | 5 (4) |
| все три | daily | 1 | 7 | 6 | 3 | 8 | 0 | 1 | 0 | 0 | 581 | 8 | 0 (0) |
| все три | daily | 7 | 28 | 17 | 10 | 24 | 3 | 3 | 0 | 0 | 5367 | 61 | 2 (1) |
| все три | daily | 30 | 66 | 18 | 21 | 30 | 18 | 18 | 53 | 4 | 25607 | 121 | 3 (2) |
| все три | daily | 90 | 160 | 18 | 25 | 30 | 60 | 63 | 90 | 20 | 77793 | 361 | 5 (4) |
| все три | hooked | 1 | 14 | 10 | 5 | 16 | 3 | 3 | 1 | 0 | 3346 | 8 | 0 (0) |
| все три | hooked | 7 | 51 | 18 | 18 | 30 | 13 | 13 | 48 | 4 | 23790 | 61 | 2 (1) |
| все три | hooked | 30 | 154 | 18 | 25 | 30 | 60 | 63 | 90 | 20 | 104292 | 121 | 3 (2) |
| все три | hooked | 90 | 428 | 18 | 25 | 30 | 60 | 63 | 90 | 20 | 313892 | 361 | 5 (4) |

| Level after 30 days | «Три в ряд» | «Башня» | Город | Город + «Три в ряд» | All three |
|---|---|---|---|---|---|
| light | 23.5 | 21.7 | 23.0 | 25.7 | 26.0 |
| daily | 56.5 | 51.8 | 55.2 | 61.0 | 65.5 |
| hooked | 135.5 | 118.8 | 133.0 | 146.2 | 154.3 |

What it says:
- **Each alone goes all the way**: after a month the three differ by 8 % (light, daily) and 12 % (hooked). A minute at level 13 ▣⚠: town 2.1–3.1★ by how one thinks, match-3 2.5, tower 2.1. Town buildings, homes, storeys and land grow for all.
- **Together is more at the same minutes**: town + match-3 +8–9 % level after a month, all three +11–16 %; besides, each sends things to the others.
- Haste without thought pays 2.6★ a minute, like the slowest honest play; fast AND right 6.9, as fast and good match-3 (6.2).
- **Something new opens on every one of the first 21 days** of a daily player (4–31 things a day ▣), and still 4–9 a day for a hooked one in the third month (levels, feasts). But the strong news, new goods, end for a daily player about day 10 and for a hooked one on day 3–4, and a hooked one has built all of R1 in a month with жетоны to spare. That is what R1.1 and later are for.

---
## 13. «Построил всё. И что?» (after R1, in this order)
1. **R1.1**: goods from 31, a new evening rule every five levels, second patterns on every good, yards to ten steps, film «Мой город» from the log.
2. **Calendar of Ақтөбе**: Жаңа жыл, 8 Марта, Наурыз, День детей, 1 сентября, День Республики, first snow: one dated landmark each. No religious days.
3. **Задача недели**: the same three waves for everybody, any number of tries, the answer shown as a film on Sunday.
4. **Большие дела**: landmarks for 20 lunches + 5 000 жетонов. 5. **Выездная пекарня**: five waves among strangers in the 62 places of «Мир». 6. Every new product of the shop enters the book.
The road of gifts and its row of monuments has no end.

## 14. Releases and gates
| Gate | What is shown | Passed when |
|---|---|---|
| **0. Paper** | six bubbles with «или», ten stickers with crates, drawn on one still | 4 of 5 people who know nothing leave out the second good; say what makes the sun rise after one round |
| **1. Bench** | a page on a hidden address with today's 11 sprites | owner's iPhone, iPad and one cheap Android: ≥ 50 frames/s while dragging at DPR 2, no reload after 20 entries into match-3. Else DPR 1.5, half the people, no cloud shadows |
| **2. Three buildings** | Пекарня, Слоёная, home №1 on one grid | all three within 4° of the axes and ≤ 5 % squash, beside each other on our grass, yes from the owner. If not within ~15 credits: simple 3D models, only repainted |
| **3. One phone screen** | that screen finished, things carried by hand | somebody told nothing moves a tree within 20 s; the owner moves things himself |
| **4. Counter, road, three shows** | патыр, круассан, Фрамбини, six goods in the puzzle | twenty waves in a row by somebody who did not build it, the twenty-first pressed unasked. Otherwise the puzzle changes and no further house is drawn |
| **5. S1** | the link of §10.2, content to level 18 | the owner |
| **6. R1** | content to level 30, everything above | 3 people, 10 waves a day on 5 separate days: on the fifth they open it unasked. Checks of §15 |
| **7. Customers** | | server: save, ears by §11, cap, one-time coupon at the till; no invented rivals; a lawyer has read the texts; five customers asked «what can you get in the shop for this tile?» answer «nothing» |

If something must go: decorations to 18 → train standing still → three walkers → the rebuilt yards (fifth step). **Never cut**: free moving with undo, cows fed by hand, taking the crates by hand, «Фрамбини», the sweep, the present, both games on the first screen.

## 15. Done means (`tools/town-sim.js`, Playwright at 320×460, 320×568, 390×664, 393×852, 820×1180)
1. 20 000 days at levels 1–60: with each of the three crates a full one-trip answer in every wave; fewer than 1 % fall-back waves. 2. Noon and evening from level 8: «what most want» ≤ 60 % to level 20 and ≤ 70 % after, «crates + one exchange» ≥ 80 %; from level 3 the order anything < most < crates ≤ exchange holds at every level. 3. A good that opens is asked for on ≥ 85 % of days at its level; held dreams always possible. 4. No day can close with a guest unserved; no state without a next step (purse 0, no road, every building in the box). 5. Played ears ≤ 40 % of any gift in 3 000 random lives, `swap` included. 6. At equal minutes, measured seconds: each game alone within ± 15 % after 30 days; town + match-3 not below either alone; all three ≥ + 5 %, for light, daily and hooked. 7. 1 000 random saves: level and bar equal before and after the doubling; running it twice changes nothing. 8. Two players equal but for purchases have equal league points. 9. With `gd.town.v1` deleted both games work unchanged. 10. 10 000 random place / lift / box / undo: nothing lost or overlapping; 0 wrong pairs in the drawing order. 11. Every level to the release's last, and every one of the first 21 days, has a next thing with a picture. 12. A still at second 6 of the link shows cow, van, a product being made, a guest with a bubble; in the first wave a crate of every supplier is touched. 13. No bubble covers a face; dream ≥ 44 pt, «или» ≥ 30. 14. A minute of random taps, carries and «Back»: no error, no sideways scroll, no dead end. 15. No forbidden word, ₸ or minus; no photograph outside coupon, gift and book. 16. 0 frames under a game; first view ≤ 3 s on 4G; one WebGL context.

## 16. Not proved
1. That the one-trip question is a PLEASURE: arithmetic only; gates 0 and 4 decide. 2. All human seconds, hence parity and minutes: put a clock into the bots and into the first 20 real levels, then set `PAY`. 3. Any real phone. 4. That the image model keeps the walls on the axes even from a block model (`art/block.py`). 5. Win rates and gold stars of the other games are our bots'. 6. Whether the recipe lines are believable: ten minutes of a baker. 7. «Фрамбини» as a name in a game, «одна башня = одна звезда»: tell the owner once.
