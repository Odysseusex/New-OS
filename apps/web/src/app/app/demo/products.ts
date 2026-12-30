// The demo's shelf: 49 products photographed for the app (docs/PRODUCT-PHOTOS.md), names shortened for the customer,
// prices of the shop on Тәуелсіздік as they stood on 30.12.2026.

export type Section = "cakes" | "croissants" | "desserts" | "buns" | "bread" | "savoury";
export interface Product {
  id: string;
  name: string;
  price: number;
  section: Section;
  text: string;
  hit?: boolean;
  /** `photo`: this size has a picture of its own. */
  sizes?: { label: string; price: number; photo?: string }[];
}

export const SECTIONS: { key: Section; label: string; img: string }[] = [
  { key: "cakes", label: "Торты", img: "frambini" },
  { key: "croissants", label: "Круассаны", img: "cr-pistachio" },
  { key: "desserts", label: "Десерты", img: "cloud" },
  { key: "buns", label: "Булочки", img: "bun-nut" },
  { key: "bread", label: "Хлеб", img: "village" },
  { key: "savoury", label: "Самса и пирожки", img: "samsa-beef" },
];

/** The home screen's showcase, picked for beauty (in the real app: a mark «на главный экран» on the product). */
export const SHOWCASE = ["frambini", "norwegian", "whoopie", "cr-newyear", "banana", "cloud", "meringue-roll", "cr-pistachio", "napoleon-air", "strawberry", "royal"]; // cr-newyear: until the holidays end

export const PRODUCTS: Product[] = [
  { id: "frambini", name: "Фрамбини", price: 10300, section: "cakes", hit: true, sizes: [{ label: "Целый", price: 10300 }, { label: "Половина", price: 5300, photo: "frambini-half" }, { label: "Порционный", price: 1800, photo: "frambini-slice" }], text: "Шоколадный бисквит, нежный крем и малина под молочным шоколадом." },
  { id: "whoopie", name: "Вупи пай", price: 8000, section: "cakes", hit: true, sizes: [{ label: "Целый", price: 8000 }, { label: "Половина", price: 4200, photo: "whoopie-half" }], text: "Влажный шоколадный бисквит, воздушный крем, клубника и мандарин." },
  { id: "norwegian", name: "Норвежский торт", price: 6200, section: "cakes", hit: true, sizes: [{ label: "Целый", price: 6200 }, { label: "Половина", price: 3200, photo: "norwegian-half" }, { label: "Порционный", price: 1500, photo: "norwegian-slice" }], text: "Хрустящая меренга, мягкий бисквит, крем и вишня." },
  { id: "banana", name: "Банан в шоколаде", price: 8100, section: "cakes", hit: true, sizes: [{ label: "Целый", price: 8100 }, { label: "Половина", price: 4000, photo: "banana-half" }, { label: "Порционный", price: 1500, photo: "banana-slice" }], text: "Влажный шоколадный бисквит, целые бананы и крем." },
  { id: "three-choc", name: "Три шоколада", price: 8490, section: "cakes", sizes: [{ label: "Целый", price: 8490 }, { label: "Половина", price: 4290, photo: "three-choc-half" }, { label: "Порционный", price: 1500, photo: "three-choc-slice" }], text: "Тёмный, молочный и белый — слой за слоем." },
  { id: "honey-caramel", name: "Карамельный медовик", price: 4600, section: "cakes", sizes: [{ label: "Целый", price: 4600 }, { label: "Половина", price: 2500, photo: "honey-caramel-half" }, { label: "Порционный", price: 850, photo: "honey-caramel-slice" }], text: "Тонкие медовые коржи и карамельный крем." },
  { id: "honey-cream", name: "Сливочный медовик", price: 4600, section: "cakes", sizes: [{ label: "Целый", price: 4600 }, { label: "Половина", price: 2500, photo: "honey-cream-half" }, { label: "Порционный", price: 850, photo: "honey-cream-slice" }], text: "Тонкие медовые коржи и нежный сливочный крем." },
  { id: "raspberry-pie", name: "Творожно-малиновый", price: 5590, section: "cakes", sizes: [{ label: "Целый", price: 5590 }, { label: "Половина", price: 2990, photo: "raspberry-pie-half" }], text: "Песочная корзинка, нежный творог и малина." },
  { id: "napoleon-air", name: "Воздушный наполеон", price: 7000, section: "cakes", text: "Хрустящие коржи, воздушный крем и свежая клубника." },
  { id: "royal", name: "Королевский торт", price: 6500, section: "cakes", sizes: [{ label: "Целый", price: 6500 }, { label: "Половина", price: 3600, photo: "royal-half" }], text: "Три разных коржа, сметанный крем и свежие ягоды." },
  { id: "meringue-roll", name: "Меренговый рулет", price: 2990, section: "cakes", text: "Хрустящая меренга, нежный крем и клубника." },
  { id: "cr-pistachio", name: "Круассан «Фисташка»", price: 1100, section: "croissants", hit: true, text: "Хрустящий круассан с фисташковым кремом." },
  { id: "cr-nutella", name: "Круассан Nutella", price: 1190, section: "croissants", hit: true, text: "Хрустящий круассан, шоколад и орех." },
  { id: "cr-banoffee", name: "Круассан «Баноффи»", price: 900, section: "croissants", text: "Банан и карамель в хрустящем круассане." },
  { id: "cr-custard", name: "Круассан с заварным кремом", price: 850, section: "croissants", text: "Заварной крем и клубника." },
  { id: "cr-newyear", name: "Круассан «Жаңа жыл»", price: 990, section: "croissants", text: "Новогодний: красная глазурь и белый крем." },
  { id: "puff-banana", name: "Слойка с бананом", price: 900, section: "croissants", text: "Слоёное тесто, банан, крем и миндаль." },
  { id: "cloud", name: "Десерт «Облако»", price: 1200, section: "desserts", hit: true, text: "Влажный шоколадный бисквит под воздушным кремом." },
  { id: "tiramisu", name: "Тирамису", price: 1400, section: "desserts", text: "Кофейное печенье савоярди и нежный крем." },
  { id: "san-sebastian", name: "Десерт «Сан-Себастьян»", price: 1200, section: "desserts", text: "Кремовый чизкейк, шоколад и хрустящая крошка." },
  { id: "pistachio-dessert", name: "Десерт «Фисташка»", price: 1200, section: "desserts", text: "Фисташковый бисквит, крем и малина." },
  { id: "trifle-napoleon", name: "Трайфл «Воздушный наполеон»", price: 1300, section: "desserts", text: "Хрустящие слои и заварной крем — ложкой прямо из стаканчика." },
  { id: "strawberry", name: "Клубника в шоколаде", price: 9000, section: "desserts", text: "Подарочный набор: свежая клубника в шоколаде с орехами." },
  { id: "kartoshka", name: "Картошка с глазурью", price: 1400, section: "desserts", text: "То самое пирожное — в шоколадной глазури." },
  { id: "oreshki", name: "Орешки", price: 2900, section: "desserts", text: "Песочные орешки с варёной сгущёнкой." },
  { id: "sochniki", name: "Сочники", price: 1500, section: "desserts", text: "Рассыпчатое тесто и нежный творог." },
  { id: "vatrushka", name: "Ватрушка с вишней", price: 350, section: "buns", hit: true, text: "Мягкое тесто, творог и вишня." },
  { id: "bun-nut", name: "Булочка с орехами", price: 350, section: "buns", text: "Сдобное сердечко с грецким орехом." },
  { id: "bun-poppy", name: "Булочка с маком", price: 350, section: "buns", text: "Мягкие витки, щедро прослоенные маком." },
  { id: "bun-condensed", name: "Булочка со сгущёнкой", price: 350, section: "buns", text: "Румяная снаружи, варёная сгущёнка внутри." },
  { id: "bun-crumb", name: "Булочка с посыпкой", price: 350, section: "buns", text: "Мягкая сдоба под сладкой крошкой." },
  { id: "bun-mix", name: "Булочки ассорти", price: 720, section: "buns", text: "Набор маленьких булочек к чаю." },
  { id: "patyr", name: "Патыр «Юбилейный»", price: 290, section: "bread", hit: true, text: "Румяный пышный борт, кунжут и мягкая середина." },
  { id: "village", name: "Хлеб «Деревенский»", price: 460, section: "bread", text: "Плотная корочка и ноздреватый мякиш." },
  { id: "baguette", name: "Багет", price: 350, section: "bread", text: "Тонкая хрустящая корочка, воздушный мякиш." },
  { id: "keremet", name: "Хлеб «Керемет»", price: 460, section: "bread", text: "Румяная корочка, мягкий внутри." },
  { id: "borodinsky", name: "Хлеб «Бородинский»", price: 400, section: "bread", text: "Тёмный, плотный и ароматный." },
  { id: "dala", name: "Хлеб «Дала наны»", price: 520, section: "bread", text: "Тёмный хлеб с зёрнами и узором на корочке." },
  { id: "balance", name: "Хлеб «Баланс»", price: 520, section: "bread", text: "Хлеб с семенами и хрустящей корочкой." },
  { id: "buckwheat", name: "Хлеб «Гречневый»", price: 520, section: "bread", text: "Гречневый вкус и ароматная корочка." },
  { id: "fitness", name: "Хлеб «Фитнес»", price: 460, section: "bread", text: "Лёгкий хлеб на каждый день." },
  { id: "graham", name: "Хлеб «Грехэма»", price: 460, section: "bread", text: "Цельнозерновой, с хрустящей корочкой." },
  { id: "hop", name: "Хлеб «Хмельной»", price: 460, section: "bread", text: "На хмелевой закваске, ароматный." },
  { id: "raisin", name: "Хлеб с изюмом", price: 520, section: "bread", text: "Мягкий мякиш и сладкий изюм." },
  { id: "samsa-beef", name: "Самса говяжья", price: 350, section: "savoury", hit: true, text: "Слоёное тесто и сочная говядина." },
  { id: "samsa-chicken", name: "Самса куриная", price: 300, section: "savoury", text: "Слоёное тесто и сочная курица." },
  { id: "pie-potato", name: "Пирожок с картошкой", price: 200, section: "savoury", text: "Мягкое тесто, картофельная начинка." },
  { id: "pie-cabbage", name: "Пирожок с капустой", price: 200, section: "savoury", text: "Мягкое тесто, капустная начинка." },
  { id: "pie-liver", name: "Пирожок с ливером", price: 250, section: "savoury", text: "Мягкое тесто, сытная начинка." },
];
