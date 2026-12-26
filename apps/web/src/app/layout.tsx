import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";

/** La police des affiches, servie par l'app elle-même (27 Ko, licence OFL dans src/fonts). */
const font = localFont({ src: "../fonts/plus-jakarta-sans.woff2", weight: "200 800", variable: "--font", display: "swap" });

export const metadata: Metadata = {
  title: "Mchango",
  description: "Tontine digitale : chaque cotisation, vérifiable.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#ffffff" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="fr" className={font.variable}>
      <body>
        <main>{children}</main>
      </body>
    </html>
  );
}
