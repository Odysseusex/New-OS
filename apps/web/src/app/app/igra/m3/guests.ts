import { almatyDayKey } from "@bakery-os/shared";
import { GUEST_LEVELS } from "./levels";
import type { Progress } from "./progress";

// The guest of the day: the reason to look in tomorrow. Every day one guest comes and wants their favourite; serve them (a
// level of its own, as many tries as it takes) and they are in the album. Tomorrow's guest is already seen as a shadow.
// Nothing is lost by a missed day, nothing real is given: it costs the bakery nothing.
// Pictures: public/site/app/igra/guests/<id>.webp and <id>-joy.webp (tools/bake-art/guests.py).
export interface Guest { id: string; name: string; /** «Угостить …» */ whom: string; good: string; joy: boolean }
const G = (id: string, name: string, whom: string, good: string, joy = true): Guest => ({ id, name, whom, good, joy });
/** In the order they first come. The level of a guest is GUEST_LEVELS at the same place. */
export const GUESTS: Guest[] = [
  G("hedgehog", "Ёжик", "ёжика", "strawberry"),
  G("kitten", "Котёнок", "котёнка", "cheesecake"),
  G("camel", "Верблюжонок", "верблюжонка", "oreshek"),
  G("hare", "Зайчик", "зайчика", "cinnabon"),
  G("bear", "Медвежонок", "медвежонка", "banana"),
  G("panda", "Панда", "панду", "roll"),
  G("lamb", "Барашек", "барашка", "vatrushka"),
  G("irbis", "Ирбис", "ирбиса", "tiramisu"),
  G("foal", "Жеребёнок", "жеребёнка", "croissant"),
  G("tortoise", "Черепашка", "черепашку", "norwegian"),
  G("fawn", "Сайгачонок", "сайгачонка", "pistachio", false),
  G("eaglet", "Орлёнок", "орлёнка", "napoleon"),
];
export const HEARTS = 3;
export const guestPic = (g: Guest, joy = false) => `/site/app/igra/guests/${g.id}${joy && g.joy ? "-joy" : ""}.webp`;
export const guestLevel = (g: Guest) => GUEST_LEVELS[GUESTS.indexOf(g)];
const DAY = 864e5;
/** Who is here today (`ahead` = 1: who comes tomorrow): the least seen so far, never the same one two days running. */
export function guestOf(p: Progress, ahead = 0): { guest: Guest; day: string; done: boolean } {
  const day = almatyDayKey(Date.now() + ((p.shift ?? 0) + ahead) * DAY);
  const known = p.guest?.day === day ? GUESTS.find((g) => g.id === p.guest!.id) : null;
  if (known) return { guest: known, day, done: true };
  const seen = (g: Guest) => p.friends?.[g.id] ?? 0;
  const free = GUESTS.filter((g) => g.id !== p.guest?.id);
  return { guest: free.reduce((a, g) => (seen(g) < seen(a) ? g : a)), day, done: false };
}
/** A newcomer first learns the game itself; the first guest comes after the first level won. */
export const guestsOpen = (p: Progress) => p.stars.length > 0 || !!p.guest;
/** The order is done: once a day, better stars on a second report of the same win replace the first. */
export function serve(p: Progress, g: Guest, day: string, stars: number): Progress {
  const again = p.guest?.day === day;
  const got = again ? Math.max(p.guest!.stars, stars) : stars;
  return {
    ...p, lostGuest: 0,
    guest: { day, id: g.id, stars: got },
    extra: (p.extra ?? 0) - (again ? p.guest!.stars : 0) + got,
    friends: again ? p.friends : { ...p.friends, [g.id]: (p.friends?.[g.id] ?? 0) + 1 },
  };
}
