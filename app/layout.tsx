import type { ReactNode } from "react";
import "./globals.css";

export const metadata = { title: "Jewel City, 1915", description: "Walk the 1915 Panama-Pacific Exposition where the Marina stands today." };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
