import "./globals.css";
import type { ReactNode } from "react";
import { Nav } from "../components/Nav";

export const metadata = {
  title: "Mergeyard",
  description: "Communities decide what to merge, port or revive. Developers build it, supporters fund it, Premium supporters play the beta in a sandbox.",
};

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Nav />
        <main>{children}</main>
        <footer className="mx-auto mt-16 max-w-6xl border-t border-line px-6 py-6 text-sm text-muted">
          Hackathon prototype. Seed content is demo data.
        </footer>
      </body>
    </html>
  );
}
