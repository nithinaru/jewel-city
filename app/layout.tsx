import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

const description = "The lost 1915 world's fair, rebuilt from the records. Walk it in your browser, where the Marina stands today.";

export const metadata: Metadata = {
  metadataBase: new URL("https://jewelcity.nithinaruswamy.com"),
  title: "Jewel City, 1915",
  description,
  openGraph: { title: "Jewel City, 1915", description, url: "/", siteName: "Jewel City", type: "website" },
  twitter: { card: "summary_large_image", title: "Jewel City, 1915", description },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
