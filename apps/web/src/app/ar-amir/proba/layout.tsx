import type { Metadata } from "next";
import "./proba.css";

// Design trials for a new site. Not linked from anywhere and not indexed; the live
// site at the root is untouched.
export const metadata: Metadata = {
  title: "Ар Амир — пробы нового сайта",
  robots: { index: false, follow: false },
};

export default function ProbaLayout({ children }: { children: React.ReactNode }) {
  return <div className="pr">{children}</div>;
}
