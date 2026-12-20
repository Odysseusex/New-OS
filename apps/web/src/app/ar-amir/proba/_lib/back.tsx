import Link from "next/link";

// The trials' own small bar: brand + back to the list of variants.
export function TrialBar({ dark = false, label }: { dark?: boolean; label: string }) {
  return (
    <header className={`pr-bar ${dark ? "pr-bar--dark" : ""}`}>
      <Link href="/ar-amir/proba" className="pr-bar-back">
        ← Все варианты
      </Link>
      <span className="pr-bar-label">{label}</span>
    </header>
  );
}
