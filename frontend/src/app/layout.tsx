import type { Metadata } from "next";
import { Cairo } from "next/font/google";
import "./globals.css";

const cairo = Cairo({
  subsets: ["arabic", "latin"],
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "MikroTik RADIUS Manager | إدارة شاملة لشبكات MikroTik",
  description: "لوحة تحكم شاملة لإدارة الكروت ومشتركي الهوتسبوت و PPPoE على جميع إصدارات المايكروتيك",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ar" dir="rtl" className={cairo.className}>
      <body className="min-h-screen bg-[#eef2f7] text-slate-800 antialiased">
        {children}
      </body>
    </html>
  );
}
