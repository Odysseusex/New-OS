// What one scene of the day hands to the next, so that the eye never loses it: the van's window, the finished good. Screen px.
export interface Box { x: number; y: number; w: number; h: number }
export const given: { /** The van's window at the counter and the van in it. */ window?: Box; van?: Box; /** The finished good in the kitchen: its middle and its width. */ good?: { id: string; x: number; y: number; size: number } } = {};
export const boxOf = (el: Element | null | undefined): Box | undefined => { const r = el?.getBoundingClientRect(); return r && { x: r.left, y: r.top, w: r.width, h: r.height }; };
