"use client";

import type { ReactNode } from "react";
import { spriteOf } from "./catalog";
import { GOOD_NAMES, KIND_NAMES, RULE_NAMES } from "./names";
import { GoodPic } from "./pics";
import { newsAt } from "./catalog";
import { ArtPic, CounterPic, Icon } from "./ui";
import { W } from "./words";

/** What a new level brings to the town, in pictures with their names: three at most, the strongest first. */
export function Coming({ level }: { level: number }) {
  const n = newsAt(level), list: [string, ReactNode, string][] = [], S = 92, big = 168;
  for (const id of n.goods) list.push([id, <GoodPic key="p" id={id} size={n.goods[0] === id ? big : S} />, GOOD_NAMES[id as keyof typeof GOOD_NAMES]]);
  for (const id of n.ready) list.push([id, <ArtPic key="p" n={spriteOf({ kind: id })} size={S} />, KIND_NAMES[id as keyof typeof KIND_NAMES]]);
  if (n.building) list.push([n.building, <ArtPic key="p" n={spriteOf({ kind: n.building })} size={S} />, KIND_NAMES[n.building as keyof typeof KIND_NAMES]]);
  if (n.places) list.push(["van", <ArtPic key="p" n={`v-map-${n.places <= 4 ? 2 : n.places <= 6 ? 3 : 4}`} size={S} />, W.places(n.places)]);
  if (n.rule) list.push(["rule", <CounterPic key="p" n={n.rule === "birthday" ? "candle" : n.rule === "dairy" ? "can" : n.rule === "cat" ? "cat" : "heart"} size={S - 14} />, RULE_NAMES[n.rule]]);
  if (n.decor) list.push([n.decor, <ArtPic key="p" n={spriteOf({ kind: n.decor })} size={S} />, KIND_NAMES[n.decor as keyof typeof KIND_NAMES]]);
  if (n.home && list.length < 3) list.push(["home", <Icon key="p" n="cases" size={S - 16} />, W.family]);
  // the newest stands large in the middle, the rest beside it on small cards
  const [first, ...rest] = list.slice(0, 3);
  return first ? <div className="tn-f-news"><div className="top"><i className="glow" /><i className="pic" style={{ ["--k" as string]: big / S }}>{first[1]}</i><b>{first[2]}</b></div>{rest.length > 0 && <div className="more">{rest.map(([k, pic, name]) => <span key={k}><i>{pic}</i><b>{name}</b></span>)}</div>}</div> : null;
}
