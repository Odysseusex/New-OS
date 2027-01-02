"use client";

import dynamic from "next/dynamic";
import { forwardRef, type Ref } from "react";
import type { TownMapHandle, TownMapProps } from "./map";

// The map is a canvas and a finger: nothing of it can be made on the server.
const Inner = dynamic(async () => { const { TownMap } = await import("./map"); return function Mounted({ to, ...p }: TownMapProps & { to: Ref<TownMapHandle> }) { return <TownMap {...p} ref={to} />; }; }, { ssr: false });
export const LazyTownMap = forwardRef<TownMapHandle, TownMapProps>(function LazyTownMap(p, ref) { return <Inner {...p} to={ref} />; });
