import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "CYBER LINK — Connect without limits",
  description: "Private conversations, groups and sharing in one place."
};
export default function RootLayout({ children }: Readonly<{children: React.ReactNode}>) {
  return <html lang="en"><body>{children}</body></html>;
}