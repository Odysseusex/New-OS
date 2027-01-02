"use client";

import { useState } from "react";
import { goodPhoto } from "@/components/game/demo-state";
import { Badge } from "../bits";
import { Panel } from "../panels";
import { GOODS, RELEASE, recipeOf, standOf } from "./goods";
import { CratePic, GoodPic, type CrateName } from "./pics";
import { sfx } from "./sfx";
import { CounterPic } from "./ui";
import type { Id, Town } from "./types";
import { W } from "./words";

// The recipes, in the order they open. A page: the good on the stand one's hands have earned, what goes into it, and the same thing as it lies
// in our shop: here, on the coupon and with the gift are the only photographs of the whole game.

const KITCHEN = "/site/app/igra/town/kitchen/";
const Ingredient = ({ id, size }: { id: string; size: number }) => (id === "sesame" ? <CounterPic n="sesame" size={size} /> : <CratePic crate={(id === "starter" ? "jar" : id) as CrateName} size={size} />);

export function Book({ town, level, onClose }: { town: Town; level: number; onClose: () => void }) {
  const [page, setPage] = useState<Id | null>(null), list = GOODS.filter((g) => g.lvl <= RELEASE.level), g = list.find((x) => x.id === page);
  const turn = (id: Id | null) => { sfx("leaf", id ? 2 : 0); setPage(id); };
  return (
    <Panel key={page ?? "all"} title={g ? g.name : W.book} onClose={() => (g ? turn(null) : onClose())}>
      {g ? (
        <div className="tn-f-page">
          <div className="dish">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="stand" src={`${KITCHEN}stand-${standOf(town.goods[g.id]?.clean ?? 0) + 1}.webp`} alt="" draggable={false} />
            <GoodPic id={g.id} size={196} />
          </div>
          <div className="recipe">{recipeOf(g.id).map((r) => <span key={r.id}><i><Ingredient id={r.id} size={52} />{r.n > 0 && <em>{r.n}</em>}</i>{r.name}</span>)}</div>
          <Shelf id={g.id} />
        </div>
      ) : (
        <div className="tn-f-book">
          {list.map((x) => {
            const open = x.lvl <= level;
            return (
              <button key={x.id} type="button" className={open ? "" : "off"} disabled={!open} onClick={() => turn(x.id)}>
                <GoodPic id={x.id} size={84} />{!open && <Badge level={x.lvl} size={46} />}<b>{x.name}</b>
              </button>
            );
          })}
        </div>
      )}
    </Panel>
  );
}
function Shelf({ id }: { id: Id }) {
  const src = goodPhoto({ id, name: "", cost: 0 });
  const [there, setThere] = useState(!!src);
  // no photograph of it yet: the line is left out
  // eslint-disable-next-line @next/next/no-img-element
  return there ? <div className="shop"><img src={src!} alt="" onError={() => setThere(false)} /><b>{W.inShop}</b></div> : null;
}
