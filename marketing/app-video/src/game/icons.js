// Drawn pictures for the «Своя пекарня» idea film: flat pastry icons in the poster's palette.
// No photographs and no emoji (the owner's rules); everything is a small SVG on a 100 × 100 grid.
(function () {
  const V = (window.V = window.V || {});
  const C = "#d9a05b"; // crust
  const D = "#a8682c"; // crust shadow / cuts
  const K = "#f6e6c6"; // cream
  const T = "#ad5a3e"; // terracotta
  const B = "#6f3d2c"; // chocolate
  const P = "#8a4458"; // berry
  const G = "#a8823f"; // gold
  const cut = (d) => `<path d="${d}" fill="none" stroke="${D}" stroke-width="4" stroke-linecap="round"/>`;
  const ART = {
    croissant: `<path d="M10 64c3-27 21-45 40-45s37 18 40 45c-8-7-17-9-23-6 2-11-6-19-17-19s-19 8-17 19c-6-3-15-1-23 6z" fill="${C}"/>${cut("M34 29l5 14M50 23v14M66 29l-5 14M20 45l11 8M80 45l-11 8")}`,
    puffBerry: `<rect x="18" y="18" width="64" height="64" rx="11" fill="${C}"/>${cut("M28 28l14 14M72 28L58 42M28 72l14-14M72 72L58 58")}<circle cx="50" cy="50" r="13" fill="${P}"/><circle cx="46" cy="46" r="3.500" fill="#b9788a"/>`,
    puffCheese: `<rect x="18" y="18" width="64" height="64" rx="11" fill="${C}"/><rect x="30" y="30" width="40" height="40" rx="7" fill="${K}"/>${cut("M38 42h24M38 50h24M38 58h24")}`,
    baguette: `<g transform="rotate(-35 50 50)"><rect x="6" y="37" width="88" height="26" rx="13" fill="${C}"/>${cut("M24 42l8 16M40 42l8 16M56 42l8 16M72 42l8 16")}</g>`,
    bread: `<path d="M14 80V50c0-18 16-30 36-30s36 12 36 30v30z" fill="${C}"/>${cut("M33 40l6 13M50 35v15M67 40l-6 13")}`,
    bun: `<path d="M12 68c0-24 17-40 38-40s38 16 38 40z" fill="${C}"/><rect x="12" y="68" width="76" height="11" rx="5.500" fill="${D}"/><ellipse cx="38" cy="46" rx="4" ry="2.500" fill="${K}"/><ellipse cx="54" cy="40" rx="4" ry="2.500" fill="${K}"/><ellipse cx="64" cy="52" rx="4" ry="2.500" fill="${K}"/><ellipse cx="46" cy="56" rx="4" ry="2.500" fill="${K}"/>`,
    samsa: `<path d="M50 14l39 66H11z" fill="${C}" stroke="${C}" stroke-width="8" stroke-linejoin="round"/>${cut("M50 34v24M39 60h22")}<ellipse cx="34" cy="70" rx="3.500" ry="2.200" fill="${K}"/><ellipse cx="66" cy="70" rx="3.500" ry="2.200" fill="${K}"/>`,
    pie: `<circle cx="50" cy="50" r="36" fill="${D}"/><circle cx="50" cy="50" r="29" fill="${C}"/>${cut("M30 38l40 24M30 62l40-24M50 24v52")}`,
    muffin: `<path d="M27 54h46l-7 30H34z" fill="${T}"/><path d="M20 55c0-19 13-31 30-31s30 12 30 31z" fill="${C}"/><circle cx="40" cy="42" r="3.500" fill="${B}"/><circle cx="56" cy="36" r="3.500" fill="${B}"/><circle cx="62" cy="47" r="3.500" fill="${B}"/>`,
    cookie: `<circle cx="50" cy="50" r="35" fill="${C}"/><circle cx="38" cy="38" r="5" fill="${B}"/><circle cx="60" cy="34" r="4" fill="${B}"/><circle cx="64" cy="56" r="5.500" fill="${B}"/><circle cx="42" cy="62" r="4.500" fill="${B}"/><circle cx="50" cy="48" r="3" fill="${B}"/>`,
    donut: `<circle cx="50" cy="50" r="36" fill="${C}"/><circle cx="50" cy="50" r="29" fill="${K}"/><circle cx="50" cy="50" r="11" fill="#fbf7ef"/><rect x="30" y="34" width="9" height="3.500" rx="1.700" fill="${T}" transform="rotate(-30 34 36)"/><rect x="60" y="32" width="9" height="3.500" rx="1.700" fill="${G}" transform="rotate(40 64 34)"/><rect x="66" y="56" width="9" height="3.500" rx="1.700" fill="${T}" transform="rotate(-50 70 58)"/><rect x="28" y="60" width="9" height="3.500" rx="1.700" fill="${G}" transform="rotate(20 32 62)"/>`,
    cake: `<rect x="14" y="82" width="72" height="5" rx="2.500" fill="${G}"/><rect x="20" y="48" width="60" height="34" rx="6" fill="${K}"/><rect x="20" y="62" width="60" height="6" fill="${T}"/><path d="M20 54c0-7 4-11 10-11h40c6 0 10 4 10 11v3c-5 6-10 6-15 0-5 6-10 6-15 0-5 6-10 6-15 0-5 6-10 6-15 0z" fill="${B}"/><circle cx="50" cy="33" r="8" fill="${P}"/><path d="M50 25c1-6 5-9 10-10" fill="none" stroke="${D}" stroke-width="3" stroke-linecap="round"/>`,
    flame: `<path d="M50 6c6 19 27 27 27 52a27 27 0 0 1-54 0c0-12 6-19 12-27 2 8 6 13 10 13-4-13-2-25 5-38z" fill="${T}"/><path d="M50 50c4 8 13 12 13 23a13 13 0 0 1-26 0c0-9 7-13 13-23z" fill="#f0c56b"/>`,
    hat: `<path d="M27 62V49a17 17 0 1 1 11-30 14 14 0 0 1 24 0 17 17 0 1 1 11 30v13z" fill="#fff" stroke="${G}" stroke-width="4" stroke-linejoin="round"/><rect x="27" y="67" width="46" height="13" rx="4" fill="#fff" stroke="${G}" stroke-width="4"/>`,
    gift: `<rect x="16" y="42" width="68" height="42" rx="7" fill="${T}"/><rect x="11" y="28" width="78" height="18" rx="6" fill="#c46f50"/><rect x="44" y="28" width="12" height="56" fill="#f0c56b"/><path d="M50 28c-14-2-22-9-18-15s14-1 18 15zM50 28c14-2 22-9 18-15s-14-1-18 15z" fill="none" stroke="#f0c56b" stroke-width="5" stroke-linejoin="round"/>`,
    crown: `<path d="M14 74l-6-40 22 16 20-30 20 30 22-16-6 40z" fill="#f0c56b" stroke="${G}" stroke-width="4" stroke-linejoin="round"/><rect x="14" y="78" width="72" height="8" rx="4" fill="${G}"/>`,
    cart: `<path d="M12 22h12l10 40h40l8-28H30" fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><circle cx="40" cy="78" r="6" fill="currentColor"/><circle cx="68" cy="78" r="6" fill="currentColor"/>`,
    phone: `<rect x="28" y="8" width="44" height="84" rx="10" fill="none" stroke="currentColor" stroke-width="6"/><circle cx="50" cy="78" r="4" fill="currentColor"/><path d="M40 34l8 8 14-16" fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>`,
    door: `<path d="M22 88V20a6 6 0 0 1 6-6h44a6 6 0 0 1 6 6v68" fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round"/><path d="M10 88h80" stroke="currentColor" stroke-width="6" stroke-linecap="round"/><circle cx="62" cy="54" r="4.500" fill="currentColor"/>`,
    lock: `<rect x="24" y="44" width="52" height="40" rx="9" fill="currentColor"/><path d="M34 44V34a16 16 0 0 1 32 0v10" fill="none" stroke="currentColor" stroke-width="7" stroke-linecap="round"/>`,
  };
  V.art = (name, size = 100, cls = "") => `<svg class="art ${cls}" width="${size}" height="${size}" viewBox="0 0 100 100">${ART[name]}</svg>`;
})();
