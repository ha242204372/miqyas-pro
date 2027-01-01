import type { Metadata } from "next";
import {
  IBM_Plex_Sans_Arabic,
  Noto_Naskh_Arabic,
  Noto_Nastaliq_Urdu,
  Plus_Jakarta_Sans,
  Readex_Pro,
} from "next/font/google";
import "./globals.css";
import "./gap-screens.css";

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-jakarta",
});

const ibmArabic = IBM_Plex_Sans_Arabic({
  subsets: ["arabic"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-ibm-arabic",
});

const naskh = Noto_Naskh_Arabic({
  subsets: ["arabic"],
  weight: ["400", "600", "700"],
  variable: "--font-naskh",
});

const nastaliq = Noto_Nastaliq_Urdu({
  subsets: ["arabic"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-nastaliq",
});

const readex = Readex_Pro({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
  variable: "--font-readex",
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"),
  title: "Miqyas Pro — Exam papers, mocks, and academic tools for schools",
  description:
    "Exam and academic platform for Pakistani and GCC schools, coaching academies, and teachers: board-pattern papers, ready papers, timed mocks, and academic planners.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body
        className={`${jakarta.variable} ${ibmArabic.variable} ${naskh.variable} ${nastaliq.variable} ${readex.variable} antialiased`}
      >
        {children}
      </body>
    </html>
  );
}
