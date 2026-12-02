import type { Metadata } from "next";
import { Bricolage_Grotesque, Instrument_Sans, Geist_Mono } from "next/font/google";
import "./globals.css";

const display = Bricolage_Grotesque({ variable: "--font-display-x", subsets: ["latin", "latin-ext"] });
const text = Instrument_Sans({ variable: "--font-text-x", subsets: ["latin", "latin-ext"] });
const mono = Geist_Mono({ variable: "--font-mono-x", subsets: ["latin", "latin-ext"] });

export const metadata: Metadata = {
  title: "SənayePulse AI",
  description: "İstehsal xəttinin OEE göstəricisinin niyə pisləşdiyini izah edən süni intellekt agenti",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="az" className={`${display.variable} ${text.variable} ${mono.variable}`}>
      <body>
        {children}
      </body>
    </html>
  );
}
