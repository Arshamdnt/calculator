import type { Metadata } from "next";
import { Vazirmatn } from "next/font/google";
import "./globals.css";

const font = Vazirmatn({ subsets: ["arabic", "latin"] });

export const metadata: Metadata = {
  title: "ماشین حساب",
  description: "ماشین حساب مدرن با Next.js و TypeScript",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fa" dir="rtl">
      <body className={font.className}>{children}</body>
    </html>
  );
}
