// The demo's shelf: 30 products photographed for the app (docs/PRODUCT-PHOTOS.md), names shortened for the customer,
// prices of the shop on Тәуелсіздік as they stood on 26.12.2026.

export type Section = "cakes" | "croissants" | "desserts" | "buns" | "bread" | "savoury";
export interface Product {
  id: string;
  name: string;
  price: number;
  section: Section;
  text: string;
  hit?: boolean;
  sizes?: { label: string; price: number }[];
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
export const SHOWCASE = ["frambini", "cr-pistachio", "cloud", "three-choc", "bun-nut", "strawberry", "cr-custard", "raspberry-pie", "patyr"];

export const PRODUCTS: Product[] = [
  { id: "frambini", name: "Фрамбини", price: 9800, section: "cakes", hit: true, sizes: [{ label: "Целый", price: 9800 }, { label: "Половина", price: 5000 }, { label: "Порционный", price: 1800 }], text: "Шоколадный бисквит, нежный крем и малина под молочным шоколадом." },
  { id: "three-choc", name: "Три шоколада", price: 7990, section: "cakes", sizes: [{ label: "Целый", price: 7990 }, { label: "Половина", price: 3930 }, { label: "Порционный", price: 1500 }], text: "Тёмный, молочный и белый — слой за слоем." },
  { id: "raspberry-pie", name: "Творожно-малиновый", price: 5590, section: "cakes", sizes: [{ label: "Целый", price: 5590 }, { label: "Половина", price: 2990 }], text: "Песочная корзинка, нежный творог и малина." },
  { id: "cr-pistachio", name: "Круассан «Фисташка»", price: 1100, section: "croissants", hit: true, text: "Хрустящий круассан с фисташковым кремом." },
  { id: "cr-nutella", name: "Круассан Nutella", price: 1190, section: "croissants", hit: true, text: "Хрустящий круассан, шоколад и орех." },
  { id: "cr-banoffee", name: "Круассан «Баноффи»", price: 900, section: "croissants", text: "Банан и карамель в хрустящем круассане." },
  { id: "cr-custard", name: "Круассан с заварным кремом", price: 850, section: "croissants", text: "Заварной крем и клубника." },
  { id: "cloud", name: "Десерт «Облако»", price: 1200, section: "desserts", hit: true, text: "Влажный шоколадный бисквит под воздушным кремом." },
  { id: "trifle-napoleon", name: "Трайфл «Воздушный наполеон»", price: 1300, section: "desserts", text: "Хрустящие слои и заварной крем — ложкой прямо из стаканчика." },
  { id: "strawberry", name: "Клубника в шоколаде", price: 9000, section: "desserts", text: "Подарочный набор: свежая клубника в шоколаде с орехами." },
  { id: "kartoshka", name: "Картошка с глазурью", price: 1400, section: "desserts", text: "То самое пирожное — в шоколадной глазури." },
  { id: "vatrushka", name: "Ватрушка с вишней", price: 350, section: "buns", hit: true, text: "Мягкое тесто, творог и вишня." },
  { id: "bun-nut", name: "Булочка с орехами", price: 350, section: "buns", text: "Сдобное сердечко с грецким орехом." },
  { id: "bun-poppy", name: "Булочка с маком", price: 350, section: "buns", text: "Мягкие витки, щедро прослоенные маком." },
  { id: "bun-condensed", name: "Булочка со сгущёнкой", price: 350, section: "buns", text: "Румяная снаружи, варёная сгущёнка внутри." },
  { id: "bun-crumb", name: "Булочка с посыпкой", price: 350, section: "buns", text: "Мягкая сдоба под сладкой крошкой." },
  { id: "patyr", name: "Патыр «Юбилейный»", price: 290, section: "bread", hit: true, text: "Румяный пышный борт, кунжут и мягкая середина." },
  { id: "village", name: "Хлеб «Деревенский»", price: 460, section: "bread", text: "Плотная корочка и ноздреватый мякиш." },
  { id: "baguette", name: "Багет", price: 350, section: "bread", text: "Тонкая хрустящая корочка, воздушный мякиш." },
  { id: "keremet", name: "Хлеб «Керемет»", price: 460, section: "bread", text: "Румяная корочка, мягкий внутри." },
  { id: "borodinsky", name: "Хлеб «Бородинский»", price: 400, section: "bread", text: "Тёмный, плотный и ароматный." },
  { id: "dala", name: "Хлеб «Дала наны»", price: 520, section: "bread", text: "Тёмный хлеб с зёрнами и узором на корочке." },
  { id: "balance", name: "Хлеб «Баланс»", price: 520, section: "bread", text: "Хлеб с семенами и хрустящей корочкой." },
  { id: "buckwheat", name: "Хлеб «Гречневый»", price: 520, section: "bread", text: "Гречневый вкус и ароматная корочка." },
  { id: "fitness", name: "Хлеб «Фитнес»", price: 460, section: "bread", text: "Лёгкий хлеб на каждый день." },
  { id: "samsa-beef", name: "Самса говяжья", price: 350, section: "savoury", hit: true, text: "Слоёное тесто и сочная говядина." },
  { id: "samsa-chicken", name: "Самса куриная", price: 300, section: "savoury", text: "Слоёное тесто и сочная курица." },
  { id: "pie-potato", name: "Пирожок с картошкой", price: 200, section: "savoury", text: "Мягкое тесто, картофельная начинка." },
  { id: "pie-cabbage", name: "Пирожок с капустой", price: 200, section: "savoury", text: "Мягкое тесто, капустная начинка." },
  { id: "pie-liver", name: "Пирожок с ливером", price: 250, section: "savoury", text: "Мягкое тесто, сытная начинка." },
];
