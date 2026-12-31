// What a cake here can be made of. Every flavour is a REAL one of the bakery's (read off the техкарты, 31.12.2026): a layer of
// «Вишня» is the meringue and cherry of the Norwegian cake, «Мак и курага» is the Королевский. A flavour opens when the person
// has bought one of the goods in `from`.

export type Bit = "raspberry" | "cherry" | "strawberry" | "currant" | "banana" | "nut" | "pistachio" | "chocolate" | "crumb" | "poppy" | "grain" | "bean" | "apricot" | "meringue";
export interface Flavour {
  id: string;
  name: string;
  /** Two colours of the screen while this layer is the newest one. */
  bg: [string, string];
  sponge: string;
  /** How the baked part looks from the side. */
  look: "crumb" | "honey" | "flaky" | "smooth";
  cream: string;
  bit?: Bit;
  /** Goods of the demo's shelf that open it. */
  from: string[];
  /** The one named on the closed tile. */
  hint: string;
}

export const FLAVOURS: Flavour[] = [
  { id: "vanilla", name: "Ваниль", bg: ["#ffd98f", "#f7a94a"], sponge: "#f3cf83", look: "crumb", cream: "#fff6e3", from: [], hint: "" },
  { id: "chocolate", name: "Шоколад", bg: ["#efbf9f", "#bd7550"], sponge: "#4d2716", look: "crumb", cream: "#8a5236", bit: "chocolate", from: ["three-choc", "cloud", "kartoshka", "cr-nutella"], hint: "«Облако»" },
  { id: "raspberry", name: "Малина", bg: ["#ffaebb", "#ee5c7d"], sponge: "#55291a", look: "crumb", cream: "#ffd9df", bit: "raspberry", from: ["frambini", "raspberry-pie", "meringue-roll"], hint: "«Фрамбини»" },
  { id: "pistachio", name: "Фисташка", bg: ["#d6e59a", "#8fb04a"], sponge: "#a9ba55", look: "crumb", cream: "#e9efc4", bit: "pistachio", from: ["cr-pistachio", "pistachio-dessert"], hint: "круассан «Фисташка»" },
  { id: "honey", name: "Медовый", bg: ["#ffcf7a", "#e58a24"], sponge: "#c57a2c", look: "honey", cream: "#fff1d6", bit: "crumb", from: ["honey-cream", "honey-caramel"], hint: "медовик" },
  { id: "strawberry", name: "Клубника", bg: ["#ffb3a6", "#f0584a"], sponge: "#f4d59a", look: "crumb", cream: "#fffaf3", bit: "strawberry", from: ["strawberry", "whoopie", "cr-custard", "napoleon-air"], hint: "«Вупи пай»" },
  { id: "cherry", name: "Вишня и меренга", bg: ["#ffd0d5", "#dd4b66"], sponge: "#f7ead2", look: "crumb", cream: "#fffdf8", bit: "cherry", from: ["norwegian", "vatrushka"], hint: "ватрушку с вишней" },
  { id: "banana", name: "Банан и карамель", bg: ["#ffe58a", "#e9ac2b"], sponge: "#6a3a20", look: "crumb", cream: "#fff0c4", bit: "banana", from: ["banana", "cr-banoffee", "puff-banana"], hint: "«Банан в шоколаде»" },
  { id: "napoleon", name: "Наполеон", bg: ["#ffe3b0", "#e2a154"], sponge: "#e2aa58", look: "flaky", cream: "#fff5dc", from: ["napoleon-air", "trifle-napoleon"], hint: "«Воздушный наполеон»" },
  { id: "cheesecake", name: "Чизкейк", bg: ["#ffe9b8", "#d9914a"], sponge: "#fbe7b4", look: "smooth", cream: "#b9672c", bit: "crumb", from: ["san-sebastian", "sochniki"], hint: "«Сан-Себастьян»" },
  { id: "coffee", name: "Кофе", bg: ["#ecd0b2", "#b5835c"], sponge: "#b98553", look: "crumb", cream: "#f6e6cf", bit: "bean", from: ["tiramisu"], hint: "тирамису" },
  { id: "nut", name: "Орех и сгущёнка", bg: ["#f8d3a4", "#cc8a4b"], sponge: "#c98d4b", look: "crumb", cream: "#d9974f", bit: "nut", from: ["oreshki", "bun-nut", "bun-condensed"], hint: "орешки" },
  { id: "royal", name: "Мак и курага", bg: ["#ffc98d", "#d8642c"], sponge: "#e9dcc2", look: "crumb", cream: "#fff8ea", bit: "apricot", from: ["royal", "bun-poppy"], hint: "«Королевский»" },
  { id: "tary", name: "Тары", bg: ["#ffe08c", "#c8962e"], sponge: "#f6dd9d", look: "smooth", cream: "#e3b352", bit: "grain", from: ["dala", "balance"], hint: "«Дала наны»" },
];
export const FL: Record<string, Flavour> = Object.fromEntries(FLAVOURS.map((f) => [f.id, f]));
/** Open for everybody from the first minute. */
export const OPEN = ["vanilla", "chocolate", "raspberry", "honey"];
export const flavourOf = (product: string) => FLAVOURS.find((f) => f.from.includes(product))?.id ?? "vanilla";

export type Top = "rosette" | "raspberry" | "strawberry" | "cherry" | "currant" | "meringue" | "shard" | "walnut" | "banana" | "pistachio" | "bean" | "gold";
/** A decoration comes with its flavour. */
export const TOPS: { id: Top; name: string; needs?: string }[] = [
  { id: "rosette", name: "Крем" },
  { id: "raspberry", name: "Малина", needs: "raspberry" },
  { id: "shard", name: "Шоколад", needs: "chocolate" },
  { id: "gold", name: "Золото" },
  { id: "strawberry", name: "Клубника", needs: "strawberry" },
  { id: "cherry", name: "Вишня", needs: "cherry" },
  { id: "meringue", name: "Меренга", needs: "cherry" },
  { id: "pistachio", name: "Фисташка", needs: "pistachio" },
  { id: "walnut", name: "Орех", needs: "nut" },
  { id: "banana", name: "Банан", needs: "banana" },
  { id: "bean", name: "Кофе", needs: "coffee" },
  { id: "currant", name: "Смородина", needs: "royal" },
];
export const GLAZES: { id: string; name: string; color: string; needs?: string }[] = [
  { id: "dark", name: "Шоколад", color: "#3a1a0e" },
  { id: "milk", name: "Молочный", color: "#8a5030" },
  { id: "white", name: "Белый", color: "#fff3df" },
  { id: "berry", name: "Малина", color: "#c51f45", needs: "raspberry" },
  { id: "caramel", name: "Карамель", color: "#c9781f", needs: "honey" },
  { id: "pistachio", name: "Фисташка", color: "#a4b84a", needs: "pistachio" },
];
export const GLAZE: Record<string, string> = Object.fromEntries(GLAZES.map((g) => [g.id, g.color]));
