import type { ReactNode } from "react";
import "./globals.css";

export const metadata = { title: "daily ship", description: "built by @nithinaru" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
