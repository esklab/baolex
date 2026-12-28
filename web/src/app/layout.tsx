import type { Metadata, Viewport } from "next";
import { Playfair_Display, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-baolex-sans",
  display: "swap",
});

const playfair = Playfair_Display({
  subsets: ["latin"],
  weight: ["600", "700"],
  variable: "--font-baolex-serif",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Baolex — IA Juridique OHADA & Droit Togolais",
  description:
    "Plateforme d'aide à la recherche juridique sourcée exclusivement en droit OHADA et droit togolais, avec registre des sources et citations exactes.",
  applicationName: "Baolex",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#FCF9F4" },
    { media: "(prefers-color-scheme: dark)", color: "#140C07" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="fr"
      className={`${plusJakarta.variable} ${playfair.variable}`}
      suppressHydrationWarning
    >
      <body className="min-h-screen bg-[#FCF9F4] font-sans text-[#261409] antialiased selection:bg-[#E6B852]/35 selection:text-[#261409]">
        {children}
      </body>
    </html>
  );
}
