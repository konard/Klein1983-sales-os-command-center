import type { Metadata } from "next";
import { Source_Serif_4, Inter } from "next/font/google";
import "./globals.css";

// Editorial Growth OS: serif-дисплей (заголовки) + sans (UI/body). Кириллица обязательна.
const serif = Source_Serif_4({
  variable: "--ff-display",
  subsets: ["latin", "cyrillic"],
  display: "swap",
});

const sans = Inter({
  variable: "--ff-body",
  subsets: ["latin", "cyrillic"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Sales OS Command Center",
  description: "Внутренний Deal OS — технический фундамент (Sprint 0).",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ru" className={`${serif.variable} ${sans.variable} h-full`}>
      <body className="min-h-full antialiased">{children}</body>
    </html>
  );
}
