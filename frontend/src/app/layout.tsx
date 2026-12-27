import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "نظام راديوس مانجر | MikroTik RADIUS Manager",
  description: "لوحة تحكم شاملة لإدارة الكروت ومشتركي الهوتسبوت و PPPoE على جميع إصدارات المايكروتيك",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ar" dir="rtl">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
