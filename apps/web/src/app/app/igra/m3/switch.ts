/** The bakers' town is the game's first screen. False = the home of before, with nothing of the town (also `/app/igra?old`). */
export const TOWN = true;
/** Asked in the browser only. */
export const townOn = () => TOWN && !new URLSearchParams(window.location.search).has("old");
