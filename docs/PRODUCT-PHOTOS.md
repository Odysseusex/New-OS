# Product pictures for the customer app

Owner, 24.12.2026: pictures of every product for the app's showcase («Витрина», still only the demo `/app/demo`).
He sent phone photos of the real shelf; the pictures are made FROM those photos, not from names (the first ten,
drawn from recipes alone, did not match). Waiting for his word on the 32 below; since 26.12.2026 the 30 pictures
stand in the DEMO `/app/demo` (`apps/web/public/site/app/photo/`); nothing is in the customers' app or the ERP yet.

- Model: Higgsfield `gpt_image_2_5`, `quality: medium`, 1k, 1:1 (0.5 credit). Two `image_references`: the cropped phone
  photo of the product, then the EMPTY set (white plate, cream ground) `1ecfc1dc-926c-4b48-ad78-27ba1b769684`. Never
  use a picture with food as the set: its shape leaks into the new one (a half-moon samsa came out triangular).
- **Second round (his words: «не аппетитные… сделай сочными»)** — the list below. Model `gpt_image_2_6`, medium (1
  credit): the phone photo only tells WHICH product it is, the piece itself is the best of the batch — plump, high, well
  filled — in warm golden light from behind-left, big in the frame. The first round copied dents and flat light.
  Samsa and pirozhki stay CLOSED (two whole ones), Деревенский is ROUND, croissants full-bellied, Cloud cake taller,
  baguettes longer. Do not add what is not on the real thing (coriander got onto Бородинский once).
- **Third round (27.12.2026, 17 pictures from his new photos, he confirmed every name)**: the second round's prompt on
  `gpt_image_2_5` medium (0.5 credit) came out as good as `gpt_image_2_6` — use it for the next ones. They stand in the
  demo too (46 goods there now); «Фрамбини порционный» is shown when that size is picked and on the gift.
- **Fourth round, a trial (owner, 27.12.2026: the cakes look «сгенерированные, фальшивые» — juicy, but REAL)**: nine models, the same
  Norwegian cake, the same prompt and references. Best = `nano_banana_3` 1k (0.5 credit): it carries the real torn meringue, squashed
  cherries and squeezed cream over from his photo (job `8ec5176d-09ad-4b50-9f39-57224b5db594`, juicier `0694d9a5-509d-4a22-b1cd-39aed7c446da`).
  Half of the gain is the PROMPT, not the model: «real unretouched photograph», 85mm f/4 with the back out of focus, matte materials, uneven
  layers, torn (not round shiny) cherries, clean plate, «no HDR, no oversharpening, no evenly repeated texture». To give a piece another's
  size, pass that picture as the second reference «ONLY for the layout». 
- **Fifth round (his answer the same day: «убрал свет, насыщенность… я избегал фальшивости, а не красоты»)**: the fourth round was real but
  dull — LESSON: real ≠ ugly; the target is a real cake shot in a good studio. What works is TWO steps: (1) `nano_banana_3` from his photo
  gives the true cake (0.5 credit); (2) an edit by `gpt_image_2_5` medium (0.5) re-shoots it: warm light from behind-left, reflector in the
  cut, richer colour, wet halved cherries, a generous cream, a clean plate, bigger in the frame. Never give the OLD picture as a reference:
  every model copies it, fakeness included. Step 2 can straighten layers into bricks (pistachio) — then keep step 1 and only grade it
  (exposure, soft contrast, vibrance; free, Pillow). In the demo now (his yes, 27.12.2026): all eight cakes,
  Сан-Себастьян, Фисташка. gpt_image_2_5 gives ganache tiny pores: a third edit by `nano_banana_3` («change ONLY the ganache: smooth satin»)
  cures it. Everything else on the shelf stays of the second / third round.
- **Sixth round, STOPPED (27.12.2026)**: the whole shelf was started over literally from his phone photos; the croissants came out flat, angular
  and grey-lit («уродливые… мрачно») and he stopped it. His word: the croissants, the vatrushka and the rest of the OLD pictures STAY; he
  names what to change himself. LESSON: a phone photo tells the filling and decoration, never the shape or the light — croissants plump and
  round, light bright and sunny. Do not redo a picture he did not name. Changed on his word: «Воздушный наполеон» (big thin puff-pastry
  leaves instead of even crumbs, `gpt_image_2_6` high) and the banoffee croissant (an edit of the old one: only the bananas, fresh not burnt).
- San Sebastian and pistachio were brought to the tiramisu's exact size (28.12.2026: ~596 px wide of 720, bottom at y = 600) without a new
  generation: the picture scaled to 0.95, the freed strip filled by carrying the plate's rim on. A warp bends the plate — don't.
- **Halves and honey cakes (owner, 28.12.2026)**: every cake sold as a half has a picture of the half (`<id>-half.webp`, shown when «Половина» is
  picked). `gpt_image_2_6` high (1.25 credits), three references: our whole cake (its look and inside), the first finished half (the Norwegian
  one) «ONLY for the shape, position, plate and light», the owner's phone photo (true construction). All eight came out right the first time.
  «Три шоколада» wears the New Year tree from his photo and is shown UNCUT (a wedge cut the tree in two; the side shows the layers anyway) —
  change both of its pictures after the holidays, together with the snowflakes on the honey cakes. Its ivory came out butter-yellow and was
  taken down by a script (Pillow: the light yellowish pixels inside the top's ellipse mixed 55 % towards ivory). An edit asking for «flat,
  clean» honey layers gave drawn-looking stripes — the first, slightly uneven ones stayed.
- **Halves TURNED, portions as wedges (owner, the same day: «с неправильного ракурса… повернуть в сторону»)**: halves shot straight from the
  front looked flat. Now every half stands at ~30° (cut + top + round side); the first turned one («Фрамбини», angle taken from his honey-cake
  photo) was the reference «ONLY for the angle and position» for the rest. «Порционный» = a triangular wedge, tip to the camera, made from his
  photo of a real slice; that picture is the angle reference for every other slice (`<id>-slice.webp`).
- Rules: same plate, angle and light for all; whole round cakes with one wedge removed; fillings and cake layers as in
  the техкарта; say «irregular, no round beads» for nuts and crumble, else they look generated.

| Product | Job id |
|---|---|
| Фрамбини (white fondant snowflakes, 30.12.2026) | a0cc886c-936e-49ea-a2f6-c670b29a0641; before the holidays f6124d76-6872-47da-97d2-6c5cea182bc1 (from 5c2b37e1-d35e-4b64-801f-95a45bed4ea3; despeckled) |
| Вупи пай (New Year wreath, whole / half) | 39542e7f-9fa7-406e-9994-d6e29f475801 / d6ef6e29-6e6b-41ea-8526-7a6e9abdeb35 |
| Воздушный наполеон | 0c154663-23ed-44c6-997a-b2d27ce9b3d9 |
| Три шоколада (New Year tree) | 485ebab8-38ae-4c9b-be86-09ba3f355a21 (from 6c2996d4-7240-4575-b890-607dc11f0afc), ivory graded; before the holidays 63520654-9462-4366-b80f-eebf8e0029a0 |
| Карамельный медовик | d61e5d1c-a272-49ec-9e66-9a88e5a83b33 |
| Сливочный медовик | aeb52477-cd80-4010-a932-4cc74185ff86 |
| Половины: Фрамбини | with snowflakes 8801ffc8-2c9f-465e-bf45-49e707a4f191; before the holidays 02e4db7c-c1a8-4619-9bb9-d57ad15f4bc2 (from the front view af3f8dc5-c6ee-4c1a-9325-93a48aaafc4a) |
| — Норвежский | b6bcc146-5f14-40b1-8c8b-130ef92347a6 (from the front view e804e92f-1428-44cf-82a4-afcb93cea5ae) |
| — Банан в шоколаде | 30574d3c-eba0-49b3-a3c3-3dfe5c5ecaf8 (from the front view 80c330b6-ed14-49a1-aa1e-119656f50502) |
| — Три шоколада | 085f1264-a778-4db0-b41b-48908d24b025 (from the front view 6f9d8354-a271-418c-b6fa-cbb9f6ba6913) |
| — Творожно-малиновый | f339f075-e921-4205-ada7-e5e0192a4f2d (from the front view 07052145-4635-461e-a952-9abd690f50b2) |
| — Королевский | d8b113df-4743-42bd-b8cd-03e628f6320b (from the front view 0d723790-125f-454d-9399-0059b6d2832c) |
| — Карамельный медовик | 23de11a0-e370-44bd-9867-db0d00d25444 (from the front view f28a0596-2fe8-4963-8a6b-4b531331c473) |
| — Сливочный медовик | a219c85b-70ca-4c09-a536-7772fe0ceb28 (from the front view 29d762bb-8b70-4017-84a2-266e73db15d4) |
| Норвежский торт | aa14a7cc-a8c0-47f0-9cb6-cbea489817e9 (from 0694d9a5-509d-4a22-b1cd-39aed7c446da) |
| Творожно малиновый | d5d9951a-8c19-4ddb-be77-d2d1da2900cf (from 75230002-a554-4209-a91f-1b25afadc416) |
| Круассаны Nutella | 7713dee4-5edc-47a0-b323-49d73faff679 |
| Круассан Баноффи Пай | 2e8ca036-416b-4820-887b-1b89ad236560 (an edit of 20be5ae3-f2d4-4401-8aa3-37218c637da3) |
| Круассан Фисташковый | cbc61013-57fe-41f6-9a5d-2e2185e176b0 |
| Круассан с заварным кремом | 4ecb5590-3d67-442f-aaa0-be43d7a5d3ef |
| Трайфл «Воздушный наполеон» | 90e4309c-4400-4f80-a6d7-0c3e772eedab |
| Cloud cake (облако десерт) | 689a127d-8b70-415f-ab0d-3472586ebf36 |
| Картошка с глазурью | d8d8460a-dcba-400e-badf-936c2fec30c5 |
| Клубника в шоколаде | 80434fed-8687-4725-9f2d-3d82015dadb4 |
| Булочка с посыпкой | 7169e342-9fc1-495a-9710-56b53e5d5d8d |
| Булочка со сгущенкой (closed, no filling visible — owner, 25.12.2026; an edit of 7ac9089d-74de-4024-ba64-2f9b94f85397) | 1b79d8fd-54f9-469b-bd88-171ce7e44043 |
| Ватрушка с вишней | d55fb4b6-023a-4e44-a50f-8aeec9162fa8 |
| Булочка с орехами | e58324da-0d45-4010-bcdd-44a74e62f44a |
| Булочка с маком | 826ab711-b156-4333-b493-3fbdb782830d |
| Самса говяжья | 480d7670-0895-4d1a-a91b-8a3cc583297a |
| Самса куриная | e3629b31-02d1-4a53-a0ef-b5d7383a2314 |
| Пирожки с капустой | 8d5dbf3f-0bc5-4ffc-91dd-e53aa34ffa5b |
| Пирожки с картошкой | f90b274e-b2a1-4a5e-be34-d39850fa67c6 |
| Пирожки с ливером | 283cc33b-e5e1-49a0-be20-963aaf8ef2f1 |
| Хлеб «Деревенский» | 88b99d04-2758-4911-9929-52ad58513d4b |
| Хлеб «Багет» | 7b4f41d8-cc69-4221-aa37-f7277ab0f14d |
| Хлеб «Бородинский» | 614c53c1-a28a-44c6-a8fd-a265c2bf2255 |
| Хлеб «Фитнес» | b85d645c-ec1d-4948-b072-ab9df0435ba3 |
| Хлеб «Баланс» | 3f248754-21e4-46bb-a802-0721ea732e58 |
| Дала наны | 6f6f7713-81dd-4139-b83e-84e1c9de1386 |
| Хлеб «Гречневый» | c177c76c-28b5-4aed-9a3c-bbcf3758afaf |
| Керемет | 8c1b39b0-b8c3-458e-8759-ea1f8bb3e348 |
| Хлеб Патыр «Юбилейный» | ef2cbdae-4ff4-4c92-8d65-2a0a7f94b3cd |
| Банан в шоколаде | 633a2eeb-16f4-4508-a9f9-29f57e6482aa (from af96b0a7-a736-483d-ae35-d7150cf941b8) |
| Порционные: Фрамбини | with a snowflake a4bbaee6-8b98-4c1e-9599-2b8efbe94ee8; before the holidays 1176ed32-a5bc-457e-888e-f493fdc00478 |
| — Норвежский | aa06ca98-5961-4efc-9d20-55a927427293 |
| — Банан в шоколаде | e2b2e306-79eb-4d0d-b6f8-500265339bd9 |
| — Три шоколада (graded) | 6a54b369-2166-433b-aa97-28b5f72beaaa |
| — Карамельный медовик | bf8823c9-4b3a-4ca5-9b4d-7e69ffd2a9bf |
| — Сливочный медовик | 8dd0e990-f46f-4c89-85d6-d931ebc3ceaf |
| Королевский торт | f13f2078-4d2d-4516-864f-664327b820c2 (from ea09ce01-4d86-4540-b0e6-82bc11f76723) |
| Меренговый рулет | a137a3e8-78ee-4768-a93c-440fd176d1bc (from 7a5f82fe-23a3-473c-aeb9-684e60579874) |
| Круассан «Жаңа жыл» | fe445ff9-2aaf-45c4-adf4-7a9b7d723240 |
| Слойка с бананом | 14923f83-0cbc-43e0-a196-056ae12bf31f |
| Сочники | 4470b453-3365-4adb-8e3f-8ac894442b8c |
| Десерт «Фисташка» (nano_banana_3, laid out on the tiramisu picture) | 2c0c9573-172b-4c2a-8958-244fbc314204, graded |
| Десерт «Сан-Себастьян» (nano_banana_3, laid out on the tiramisu picture) | ff125de7-db28-44fd-a8c9-7197085264c8 (from 7a8d649e-f785-44db-8eed-9e760686c9af) |
| Орешки | 4505d688-5ba4-4da2-8a2f-f8f5c7ae37c9 |
| Тирамису | 2f154742-40fe-41e9-8c11-2a01afd31449 |
| Булочки ассорти | 5cc271db-8401-4a9f-99e9-39548c73c98e |
| Хлеб Грехэма | a1b6c6f7-c6e4-4097-98f2-a1dcb3074a14 |
| Хлеб «Хмельной» | 06c6e788-3d86-44ab-a031-6eb27c2b5f1b |
| Хлеб с изюмом | 2da3be70-0639-4cac-ad6b-9d1972e816e3 |
