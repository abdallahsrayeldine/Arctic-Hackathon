"use client";
import Link from "next/link";
import { PersonaSwitcher } from "./PersonaSwitcher";

const links = [
  { href: "/", label: "Home" },
  { href: "/developer", label: "Developer" },
  { href: "/feed", label: "Feed" },
  { href: "/jams", label: "Merge Jams" },
];

export function Nav() {
  return (
    <nav className="sticky top-0 z-20 border-b border-line bg-bg/90 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center gap-6 px-6 py-3">
        <Link href="/" className="font-pixel text-xl text-amber">
          Merge<span className="text-ink">yard</span>
        </Link>
        <div className="flex flex-1 items-center gap-1">
          {links.map((l) => (
            <Link key={l.href} href={l.href} className="rounded-md px-3 py-1.5 text-muted hover:bg-surface-2 hover:text-ink">
              {l.label}
            </Link>
          ))}
        </div>
        <PersonaSwitcher />
      </div>
    </nav>
  );
}
