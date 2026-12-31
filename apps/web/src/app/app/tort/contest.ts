import type { CakeSpec } from "./stage";
/** Examples for the demo: names, titles and votes are invented. The pictures are drawn by the app's own stage (tools/tort-art.js). */
export const CONTEST: { id: string; title: string; by: string; votes: number; bg: string; cake: CakeSpec; rings: [number, string][] }[] = [
  { id: "1", title: "Лесная ночь", by: "Айгерим", votes: 128, bg: "raspberry", cake: { layers: ["chocolate", "raspberry", "chocolate", "raspberry"].map((f) => ({ f })), glaze: "dark", tops: [], name: "" }, rings: [[0.8, "raspberry"], [0.5, "rosette"], [0, "gold"]] },
  { id: "2", title: "Алтын бал", by: "Данияр", votes: 97, bg: "honey", cake: { layers: ["honey", "honey", "nut", "honey", "honey"].map((f) => ({ f })), glaze: "caramel", tops: [] }, rings: [[0.78, "walnut"], [0.42, "rosette"]] },
  { id: "3", title: "Көктем", by: "Мадина", votes: 84, bg: "pistachio", cake: { layers: ["pistachio", "strawberry", "pistachio"].map((f) => ({ f })), glaze: "white", tops: [] }, rings: [[0.74, "strawberry"], [0.4, "pistachio"]] },
  { id: "4", title: "Доброе утро", by: "Руслан", votes: 61, bg: "coffee", cake: { layers: ["coffee", "cheesecake", "coffee", "cheesecake"].map((f) => ({ f })), glaze: "milk", tops: [] }, rings: [[0.8, "rosette"], [0.5, "bean"]] },
  { id: "5", title: "Белая вишня", by: "Салтанат", votes: 55, bg: "cherry", cake: { layers: ["cherry", "vanilla", "cherry", "vanilla", "cherry"].map((f) => ({ f })), glaze: "white", tops: [] }, rings: [[0.8, "meringue"], [0.48, "cherry"]] },
  { id: "6", title: "Банановый рай", by: "Тимур", votes: 39, bg: "banana", cake: { layers: ["banana", "chocolate", "banana"].map((f) => ({ f })), glaze: "dark", tops: [] }, rings: [[0.76, "banana"], [0.3, "shard"]] },
];
