import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "FinWise — Your money. Your insights. Your control.",
  description: "A personal finance companion to track spending, plan budgets and build savings habits."
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
