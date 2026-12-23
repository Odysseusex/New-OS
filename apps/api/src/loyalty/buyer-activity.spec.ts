import { BuyerActivity, foldMerged, mergeResolver } from "./buyer-activity";

const at = (day: number) => new Date(Date.UTC(2026, 11, day, 10));
const a = (days: number[], spend: number, recent = true): BuyerActivity => ({
  days,
  lastAt: at(days[days.length - 1]),
  spend,
  recent: recent ? { visits: days.length, spend, lastAt: at(days[days.length - 1]) } : null,
  tierSpend: spend,
});

describe("buyer activity", () => {
  it("a merged duplicate's purchases are added to the record it leads to", () => {
    const finalId = mergeResolver(new Map([["old", { mergedIntoId: "mid" }], ["mid", { mergedIntoId: "main" }], ["main", { mergedIntoId: null }]]));
    const out = foldMerged(new Map([["old", a([1, 3], 100, false)], ["main", a([3, 5], 50)], ["other", a([2], 7)]]), finalId);
    expect([...out.keys()]).toEqual(["main", "other"]);
    // The same day at two numbers is one purchase day.
    expect(out.get("main")).toEqual({ days: [1, 3, 5], lastAt: at(5), spend: 150, recent: { visits: 2, spend: 50, lastAt: at(5) }, tierSpend: 150 });
  });
});
