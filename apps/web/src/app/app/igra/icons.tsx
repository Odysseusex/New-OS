// The game's own icons, drawn to sit beside the painted pieces: thick, glossy, lit from the top left.
const id = (n: string) => `gi-${n}`;

/** Gradients shared by every icon; put once on the page. */
export function IconDefs() {
  const g = (name: string, a: string, b: string, c: string) => (
    <linearGradient id={id(name)} x1="0.2" y1="0" x2="0.7" y2="1"><stop offset="0" stopColor={a} /><stop offset="0.5" stopColor={b} /><stop offset="1" stopColor={c} /></linearGradient>
  );
  return (
    <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true">
      <defs>
        {g("gold", "#fff3a6", "#ffc928", "#f08a00")}
        {g("bolt", "#d9f6ff", "#39c0ff", "#1573e0")}
        {g("red", "#ff9b86", "#f0412f", "#b81a1a")}
        {g("green", "#c9f58a", "#5fc92a", "#2f8f12")}
        {g("violet", "#d9b3ff", "#9a55ea", "#6528b8")}
        {g("paper", "#ffffff", "#fff1d8", "#eccb97")}
        {g("fire", "#ffd257", "#ff8a1f", "#ef3a1c")}
      </defs>
    </svg>
  );
}
type P = { size?: number };
const S = ({ size = 28, children }: P & { children: React.ReactNode }) => <svg className="hx-ic" width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">{children}</svg>;
const u = (n: string) => `url(#${id(n)})`;

export const Bolt = ({ size }: P) => (
  <S size={size}>
    <path d="M37 3 12 36c-1.500 2-.4 4 2 4h13l-5 19c-.7 2.700 2.200 4 4 2l27-33c1.500-2 .4-4-2-4H38l5-18c.7-2.800-4-5-6-3z" fill={u("bolt")} stroke="#0d4fa8" strokeWidth="3" strokeLinejoin="round" />
    <path d="M35.500 9 17 34" fill="none" stroke="#fff" strokeOpacity=".75" strokeWidth="3.500" strokeLinecap="round" />
  </S>
);
export const Trophy = ({ size }: P) => (
  <S size={size}>
    <path d="M16 13H6c-1 11 4 19 14 20M48 13h10c1 11-4 19-14 20" fill="none" stroke="#b86a00" strokeWidth="8" strokeLinecap="round" />
    <path d="M16 13H6c-1 11 4 19 14 20M48 13h10c1 11-4 19-14 20" fill="none" stroke="#ffc928" strokeWidth="4" strokeLinecap="round" />
    <path d="M14 7h36c1 20-4 33-18 33S13 27 14 7z" fill={u("gold")} stroke="#b86a00" strokeWidth="3" strokeLinejoin="round" />
    <path d="M28 40h8l2 9H26z" fill="#e89200" stroke="#b86a00" strokeWidth="3" strokeLinejoin="round" />
    <rect x="17" y="49" width="30" height="10" rx="4" fill={u("red")} stroke="#8a1010" strokeWidth="3" />
    <path d="M21 13c0 9 1 15 5 20" fill="none" stroke="#fff" strokeOpacity=".85" strokeWidth="4" strokeLinecap="round" />
  </S>
);
export const Album = ({ size }: P) => (
  <S size={size}>
    <rect x="11" y="7" width="44" height="51" rx="7" fill={u("violet")} stroke="#4a1a8c" strokeWidth="3" />
    <path d="M20 8v49" stroke="#4a1a8c" strokeWidth="3" />
    <rect x="26" y="16" width="22" height="26" rx="4" fill={u("paper")} stroke="#4a1a8c" strokeWidth="2.500" />
    <circle cx="37" cy="28" r="7" fill={u("gold")} stroke="#b86a00" strokeWidth="2" />
    <path d="M15.500 13v36" stroke="#fff" strokeOpacity=".6" strokeWidth="3" strokeLinecap="round" />
  </S>
);
export const GiftBox = ({ size }: P) => (
  <S size={size}>
    <path d="M32 17c-9-1-16-6-13-11 3-4 11 1 13 11zM32 17c9-1 16-6 13-11-3-4-11 1-13 11z" fill={u("gold")} stroke="#b86a00" strokeWidth="3" strokeLinejoin="round" />
    <rect x="10" y="28" width="44" height="30" rx="5" fill={u("red")} stroke="#8a1010" strokeWidth="3" />
    <rect x="6" y="17" width="52" height="14" rx="5" fill={u("red")} stroke="#8a1010" strokeWidth="3" />
    <path d="M27 18h10v39H27z" fill={u("gold")} stroke="#b86a00" strokeWidth="2.500" />
    <path d="M12 21.500h11" stroke="#fff" strokeOpacity=".7" strokeWidth="3" strokeLinecap="round" />
  </S>
);
export const Fire = ({ size }: P) => (
  <S size={size}>
    <path d="M33 3c3 13 20 19 20 37a21 21 0 0 1-42 0c0-9 5-15 9-20 2 6 4 9 7 10C24 20 27 10 33 3z" fill={u("fire")} stroke="#b3260f" strokeWidth="3" strokeLinejoin="round" />
    <path d="M33 32c3 6 9 9 9 16a10 10 0 0 1-20 0c0-6 6-9 11-16z" fill="#ffe679" />
  </S>
);
export const Coin = ({ size }: P) => (
  <S size={size}>
    <circle cx="32" cy="32" r="27" fill={u("gold")} stroke="#b86a00" strokeWidth="3" />
    <circle cx="32" cy="32" r="18.500" fill="none" stroke="#c97a00" strokeOpacity=".55" strokeWidth="3" />
    <path d="M22 24h20M22 30.500h20M32 30.500V46" fill="none" stroke="#9a5a00" strokeWidth="4.500" strokeLinecap="round" />
    <path d="M14 24c3-7 8-10 14-11" fill="none" stroke="#fff" strokeOpacity=".9" strokeWidth="4" strokeLinecap="round" />
  </S>
);
export const CakeIcon = ({ size }: P) => (
  <S size={size}>
    <rect x="9" y="40" width="46" height="18" rx="5" fill={u("fire")} stroke="#a8480c" strokeWidth="3" />
    <rect x="15" y="25" width="34" height="17" rx="5" fill={u("paper")} stroke="#a8480c" strokeWidth="3" />
    <path d="M16 31c4 6 7 0 11 4s7 0 10-1 7 2 11-3v-3c0-3-2-5-5-5H21c-3 0-5 2-5 5z" fill="#ff7aa8" stroke="#c23f70" strokeWidth="2.500" strokeLinejoin="round" />
    <circle cx="32" cy="15" r="7.500" fill={u("red")} stroke="#8a1010" strokeWidth="3" />
  </S>
);
