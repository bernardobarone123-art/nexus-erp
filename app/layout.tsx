import type { Metadata, Viewport } from "next";
import { Inter, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { PwaRegister } from "@/components/PwaRegister";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const jakarta = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-jakarta" });

export const metadata: Metadata = {
  title: { default: "Nexus One", template: "%s · Nexus One" },
  description: "Tecnologia que conecta. Gestão e operação da Nexus Connect.",
  applicationName: "Nexus One",
  appleWebApp: { capable: true, title: "Nexus One", statusBarStyle: "default" },
  icons: { icon: "/brand/icon-192.png", apple: "/brand/icon-192.png" },
};
export const viewport: Viewport = { themeColor: "#2165A5", width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className={`${inter.variable} ${jakarta.variable}`}>
      <body className="font-sans">{children}<PwaRegister /></body>
    </html>
  );
}
