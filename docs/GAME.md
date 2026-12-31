# «Свой торт» — the customer app built around a cake of one's own (31.12.2026)

Tappable demo: `ar-amir.com/app/tort` (`apps/web/src/app/app/tort/`). No login, no API, nothing real is read or written.

## Why this and not the earlier ones
- Owner, 31.12.2026: people are egoists, nobody dreams of feeding a hedgehog. So everything here is MINE: my cake, my name on it, my gift.
- Proven at scale: McDonald's Germany «Mein Burger» (people built a burger, the winner was sold with its author's name; 116 000 burgers,
  called its most successful promotion ever), Dunkin' «Create Dunkin's Next Donut» (≈130 000 donuts built online), Walkers «Do Us a
  Flavour» (1.2 M flavours, sales +8…14 %; a repeat in 2014 did NOT repeat the jump). No bakery was found doing it with a cake in 3D.
- «Три в ряд» STAYS (he was angry when told it was thrown out: his examples are thoughts, not orders).

## The chain
1. **Строить торт** — one tap drops a layer; crooked = it is trimmed, less than half on the cake = it slides off. Then the person pours
   glaze (hold), decorates (one touch lays a whole ring, so every cake comes out beautiful), signs it, cuts a slice, sends the picture.
2. **Настоящий торт** on the home screen: the FIRST layer is earned in the game (8 floors), every next one by a purchase (1 000 ₸ = 1,
   3 000 = 2, 6 000 = 3). A layer has the flavour of what was bought.
3. Full → glaze pours, candles are lit, «Загадай желание» — blow into the phone (microphone) or touch → the cake is cut → a gift is CHOSEN
   and given as a code from the next day for 30 days, off the ordinary shelf. No luck anywhere (an ИП may not run lotteries).
4. **Вкусы**: 14, each taken from our техкарты and opened by buying that product (Норвежский → «Вишня и меренга», Королевский → «Мак и
   курага», Дала наны → «Тары»). A new flavour brings its own decoration. This is what makes people try the whole shelf.
5. **Три в ряд** gives decorations for the cake.
6. **Конкурс**: the best cake is really baked and put on the shelf with its author's name; a purchase = one vote. Names and votes in the demo are invented.

## Gifts and money (checked on 525 real card holders, 23.12.2026)
| Layers | Purchases | Gift | Raw materials |
|---|---|---|---|
| 3 | 2 | ватрушка / булочка / самса | 62–133 ₸ |
| 5 | 4 | круассан | 243–470 ₸ |
| 7 | 6 | половина медовика / рулет / 2 порционных | 539–1 141 ₸ |
| 11 | 10 | целый медовик / карамельный / творожно-малиновый | 1 045–2 147 ₸ |

With the cheapest-to-middle choice: 2.3–2.8 % of the players' purchases in raw materials, 6–9 % at shop prices. If everybody picks the dearest
gift the cost is about twice that — watch it, or keep only the first column's goods. A usual customer (2–3 visits, ≈6 600 ₸ a month) gets the
first gift in ≈18 days, the second in ≈2 months; a frequent one in 8 days and a month. Labour and packaging are not counted.

## Not built / needs the owner's word
The server side (layers from real checks, codes at the till), the percent itself, the monthly baked cake (work for the confectioners), a
lawyer's look at the contest and at children's data, a two-month comparison with half of the customers without the game.

## Technical
- `stage.ts` = one canvas (three.js 0.170, loaded only here), `bake3d.ts` = all shapes and textures made in code, `sound.ts` = all sounds in code.
  ≈80 draw calls, ≈125 k triangles; a slow phone drops its resolution and shadow by itself (`pace`).
- Still pictures (flavours, decorations, contest cakes): `node tools/tort-art.js <esbuild> [f|c|t]`, drawn by the same stage — redo after changing a flavour.
- `?probe` puts the stage on `window.__st` for tests. State: localStorage `ar.tort.v1`.
- The level of «Три в ряд» is the old `PlayLevel` with the optional `ending`; `/app/igra` and `/app/demo` are untouched.
- Not seen on a real iPhone: speed, the microphone, vibration.
