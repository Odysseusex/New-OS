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

export const Book = ({ size }: P) => (
  <S size={size}>
    <path d="M32 14C25 8 15 7 6 9v42c9-2 19-1 26 5 7-6 17-7 26-5V9c-9-2-19-1-26 5z" fill={u("paper")} stroke="#8a4a14" strokeWidth="3" strokeLinejoin="round" />
    <path d="M32 14v42" stroke="#8a4a14" strokeWidth="3" />
    <path d="M13 19c5-.500 9 0 13 2M13 28c5-.500 9 0 13 2" fill="none" stroke="#cf9a5c" strokeWidth="3" strokeLinecap="round" />
    <path d="M39 38c-1-9 3-15 11-17 2 9-2 15-11 17z" fill={u("fire")} stroke="#a8480c" strokeWidth="2.500" strokeLinejoin="round" />
    <path d="M13 38c5-.500 9 0 13 2" fill="none" stroke="#cf9a5c" strokeWidth="3" strokeLinecap="round" />
  </S>
);
export const Hammer = ({ size }: P) => (
  <S size={size}>
    <path d="M33 27 12 50c-2 2-2 5 0 7s5 2 7 0l22-22z" fill={u("fire")} stroke="#8a3a0c" strokeWidth="3" strokeLinejoin="round" />
    <path d="M24 17 36 5c8 0 13 3 17 8l6 6c1 1 1 3 0 4l-9 9c-1 1-3 1-4 0l-5-5c-4 0-6-1-8-3s-3-5-9-7z" fill={u("steel")} stroke="#44546a" strokeWidth="3" strokeLinejoin="round" />
    <path d="M34 11c5 0 9 2 13 6" fill="none" stroke="#fff" strokeOpacity=".9" strokeWidth="3.500" strokeLinecap="round" />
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
export const Cakes = ({ size }: P) => (
  <S size={size}>
    <path d="M7 56h50" stroke="#8a4a1c" strokeWidth="5" strokeLinecap="round" />
    <rect x="11" y="40" width="42" height="14" rx="4" fill="#7a4022" stroke="#5a2c14" strokeWidth="3" />
    <path d="M13 45h38" stroke="#ffe9c9" strokeWidth="3.500" />
    <rect x="16" y="26" width="34" height="14" rx="4" fill="#ffe3b0" stroke="#b9782f" strokeWidth="3" />
    <path d="M18 32h30" stroke="#e23a5e" strokeWidth="3.500" />
    <rect x="21" y="13" width="26" height="13" rx="4" fill="#f0567c" stroke="#a81f44" strokeWidth="3" />
    <path d="M23 18.500h22" stroke="#fff" strokeOpacity=".85" strokeWidth="3" />
    <circle cx="34" cy="8" r="5.500" fill={u("red")} stroke="#8a1010" strokeWidth="2.500" />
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
