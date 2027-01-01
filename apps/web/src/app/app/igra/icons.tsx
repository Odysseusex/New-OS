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
        {g("red", "#ff9b86", "#f0412f", "#b81a1a")}
        {g("steel", "#f4f8fc", "#b9c7d6", "#7d8fa3")}
        {g("paper", "#ffffff", "#fff1d8", "#eccb97")}
        {g("fire", "#ffd257", "#ff8a1f", "#ef3a1c")}
      </defs>
    </svg>
  );
}
type P = { size?: number };
const S = ({ size = 28, children }: P & { children: React.ReactNode }) => <svg className="hx-ic" width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">{children}</svg>;
const u = (n: string) => `url(#${id(n)})`;

export const House = ({ size }: P) => (
  <S size={size}>
    <path d="M11 29h42v25c0 2-1 3-3 3H14c-2 0-3-1-3-3z" fill={u("paper")} stroke="#8a4a14" strokeWidth="3" strokeLinejoin="round" />
    <path d="M26 57V43a6 6 0 0 1 12 0v14z" fill={u("fire")} stroke="#a8480c" strokeWidth="2.500" strokeLinejoin="round" />
    <path d="M9 11h46l5 14c0 9-11 9-14 2-3 7-11 7-14 0-3 7-11 7-14 0-3 7-14 7-14-2z" fill={u("red")} stroke="#8a1010" strokeWidth="3" strokeLinejoin="round" />
    <path d="M22 12l-4 15M32 12v15M42 12l4 15" stroke="#fff1d8" strokeWidth="4" strokeLinecap="round" />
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
export const Path = ({ size }: P) => (
  <S size={size}>
    <path d="M14 58c0-14 34-10 34-23 0-11-26-8-26-19" fill="none" stroke="#8a4a14" strokeWidth="11" strokeLinecap="round" />
    <path d="M14 58c0-14 34-10 34-23 0-11-26-8-26-19" fill="none" stroke="#ffe3a8" strokeWidth="5.500" strokeLinecap="round" strokeDasharray="1 10" />
    <rect x="12" y="8" width="22" height="16" rx="4" fill={u("red")} stroke="#8a1010" strokeWidth="2.500" />
    <path d="M23 8v16M12 14h22" stroke="#ffd257" strokeWidth="4" />
    <circle cx="14" cy="56" r="6" fill={u("gold")} stroke="#b86a00" strokeWidth="2.500" />
  </S>
);
export const Globe = ({ size }: P) => (
  <S size={size}>
    <circle cx="32" cy="32" r="26" fill="#58b8f0" stroke="#1d5f8f" strokeWidth="3" />
    <path d="M14 20c6-8 14-8 18-5s-1 8-6 9-4 7-9 7-8-5-3-11zM38 30c6-3 14-1 16 4s-4 14-10 16-6-6-9-9-3-9 3-11z" fill="#7fd04a" stroke="#3c8a1e" strokeWidth="2.500" strokeLinejoin="round" />
    <path d="M13 24c2-6 6-10 11-12" fill="none" stroke="#fff" strokeOpacity=".8" strokeWidth="4" strokeLinecap="round" />
  </S>
);
export const Crown = ({ size }: P) => (
  <S size={size}>
    <path d="M8 20l12 11L32 11l12 20 12-11-5 31H13z" fill={u("gold")} stroke="#b86a00" strokeWidth="3" strokeLinejoin="round" />
    <circle cx="32" cy="41" r="5" fill={u("red")} stroke="#8a1010" strokeWidth="2" />
    <path d="M15 51h34" stroke="#b86a00" strokeWidth="3" strokeLinecap="round" />
  </S>
);
export const List = ({ size }: P) => (
  <S size={size}>
    <rect x="11" y="9" width="42" height="49" rx="7" fill={u("paper")} stroke="#8a4a14" strokeWidth="3" />
    <rect x="22" y="4" width="20" height="11" rx="4" fill={u("fire")} stroke="#a8480c" strokeWidth="2.500" />
    <path d="M18 27l4 4 6-7M18 43l4 4 6-7" fill="none" stroke="#4fae1c" strokeWidth="4.500" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M34 28h12M34 44h12" stroke="#cf9a5c" strokeWidth="4" strokeLinecap="round" />
  </S>
);
