import type { Metadata, Viewport } from "next";
import Script from "next/script";
import "./globals.css";

export const metadata: Metadata = {
  title: "ERP · Gestão",
  description: "Gestão de clientes e operações",
  icons: { apple: "/icone/192" },
};
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#0b0c10" },
    { media: "(prefers-color-scheme: light)", color: "#f8fafc" },
  ],
};
export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR" data-theme="dark" suppressHydrationWarning>
      <body>
        <Script id="erp-preferencias" strategy="beforeInteractive">
          {`try {
            const tema = localStorage.getItem("erp-tema");
            if (tema === "light") document.documentElement.dataset.theme = tema;
            const menu = localStorage.getItem("erp-sidebar");
            if (menu === "mini") document.documentElement.dataset.sidebar = menu;
          } catch {}`}
        </Script>
        {children}
      </body>
    </html>
  );
}
