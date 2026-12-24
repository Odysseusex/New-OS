# Product pictures for the customer app

Owner, 24.12.2026: pictures of every product for the app's showcase («Витрина», still only the demo `/app/demo`).
He sent phone photos of the real shelf; the pictures are made FROM those photos, not from names (the first ten,
drawn from recipes alone, did not match). Waiting for his word on the 32 below; nothing is in the app or the ERP yet.

- Model: Higgsfield `gpt_image_2_5`, `quality: medium`, 1k, 1:1 (0.5 credit). Two `image_references`: the cropped phone
  photo of the product, then the EMPTY set (white plate, cream ground) `1ecfc1dc-926c-4b48-ad78-27ba1b769684`. Never
  use a picture with food as the set: its shape leaks into the new one (a half-moon samsa came out triangular).
- Rules: same plate, angle and light for all; whole round cakes with one wedge removed; fillings and cake layers as in
  the техкарта; say «irregular, no round beads» for nuts and crumble, else they look generated.

| Product | Job id |
|---|---|
| Фрамбини | e8b81fee-6ccf-4471-8289-ca9845449260 |
| Воздушный наполеон | 1c580cfd-4192-479a-995e-7050c0aee310 |
| Три шоколада | 53f6a409-83bf-4a6f-a974-8caa959f0f91 |
| Норвежский торт | 321e7da6-1a81-4524-957f-8748e89b6bfb |
| Творожно малиновый | 9939f479-db0f-4982-ab15-2774fcd21df9 |
| Круассаны Nutella | b6738012-c61e-488f-85a2-4344733bf7b5 |
| Круассан Баноффи Пай | c5bf0981-c972-47c7-9e05-848f02af0bdc |
| Круассан Фисташковый | a972db38-ac8b-4185-8575-bc08487d7f4e |
| Круассан с заварным кремом | 99683422-7fd3-4e57-9e37-2adb04825cdd |
| Трайфл «Воздушный наполеон» | 6a6b9f88-7e45-4d40-9489-3863be4a476c |
| Cloud cake (облако десерт) | 0ca3bf03-02a3-4c53-ad77-7c5f372365c5 |
| Картошка с глазурью | cf7873ed-6cbd-417f-98c4-91b353c72cb0 |
| Клубника в шоколаде | 4098d44d-8ca6-4944-8583-fc16ee49f833 |
| Булочка с посыпкой | 5e3400fb-4852-46ec-ad09-6b9a959e2e1f |
| Булочка со сгущенкой | 3c7e50e7-427e-4d6c-b85f-1a5d97e6a1aa |
| Ватрушка с вишней | 294b55da-7077-43c4-9d54-cf0e55837392 |
| Булочка с орехами | a8637942-6ebf-4044-a12f-ec00fff0ed66 |
| Булочка с маком | 3dacae1a-a7eb-453b-b06c-915bbb6c211a |
| Самса говяжья | ea0bbc9a-2f50-4aa3-a4aa-1f0188a848bc |
| Самса куриная | 69743557-ad97-43d0-92a0-95049d73e188 |
| Пирожки с капустой | 9800714f-e600-4669-abc0-1f8d72ff324f |
| Пирожки с картошкой | fce80926-6d5b-4915-afe3-536a855eee79 |
| Пирожки с ливером | 8ca4ee9f-05cf-442a-9b80-384792b4d013 |
| Хлеб «Деревенский» | 3cad1740-5662-46d3-9f5f-65658099c951 |
| Хлеб «Багет» | 17f2d063-4e25-4f94-9991-c843d7acd90c |
| Хлеб «Бородинский» | 695fe716-5b32-409e-a2a8-9b8a216f626f |
| Хлеб «Фитнес» | 630aeff7-5194-4ae7-b940-596cd69b3dc0 |
| Хлеб «Баланс» | 349999b5-c2ad-47e6-bc38-35d4c1adbd3c |
| Дала наны | 9b474c12-3521-4108-8114-2bda168c0320 |
| Хлеб «Гречневый» | 7240ef90-6f2a-419e-9f6f-125fe136fdc1 |
| Керемет | 6bbde2bb-8c1f-43e0-92eb-ce61cafd4f83 |
| Хлеб Патыр «Юбилейный» | e465269b-ffe8-4c06-92f6-5eb78494277c |
