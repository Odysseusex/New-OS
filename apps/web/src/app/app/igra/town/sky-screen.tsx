/* eslint-disable @next/next/no-img-element */
import ART from "./art.json";
import "./sky.css";

// What one sees before the town: clouds that drift from the very first moment (they come with the page itself, before any script), the
// griffin waving from one of them and a bar that fills. Rendered by the layout on the server; afterwards moved by `sky()` of early.ts only.

const ROOT = "/site/app/igra/town/", art = ART as unknown as Record<string, { file: string }>;
/** The town cannot be shown without these; they are asked for before the scripts arrive. */
const FIRST = [`${ROOT}ground-s.webp?v=1`, `${ROOT}bits.webp?v=5`, ROOT + art["b-bakery"].file];
const START = `if(!/[?&]old\\b/.test(location.search)&&/\\/igra\\/?$/.test(location.pathname)){document.documentElement.dataset.sky="on";self.__tnEarly={};${JSON.stringify(FIRST)}.forEach(function(u){self.__tnEarly[u]=fetch(u,{priority:"high"})})}`;

export function SkyScreen() {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: START }} />
      <div className="tn-sky" aria-hidden>
        {Array.from({ length: 9 }, (_, i) => <i key={i}><img src={`/site/app/igra/isle/cloud${(i % 2) + 1}.webp?v=1`} alt="" draggable={false} /></i>)}
        <b className="who"><img src="/site/app/igra/isle/cloud2.webp?v=1" alt="" draggable={false} /><img src={`${ROOT}sky/griffin.webp?v=1`} alt="" draggable={false} /></b>
        <s><u suppressHydrationWarning /></s>
      </div>
    </>
  );
}
