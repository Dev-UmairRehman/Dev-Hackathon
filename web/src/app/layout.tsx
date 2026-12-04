import type { Metadata } from "next";
import "./globals.css";
import { Sidebar } from "@/components/Sidebar";

export const metadata: Metadata = {
  title: "AutoApply AI — Universal Personal Application Agent",
  description:
    "AI-powered Personal Application Agent that connects your Google Drive, analyzes job & scholarship links, tailors applications, and fills forms dynamically.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <meta name="applyos-app" content="1" />
      </head>
      <body className="min-h-screen bg-white text-slate-900 antialiased">
        <div className="min-h-screen flex flex-col lg:flex-row">
          <Sidebar />
          <main className="flex-1 min-w-0 bg-gradient-to-b from-slate-50/70 via-white to-white p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full">
            {children}
          </main>
        </div>
      </body>
    </html>
  );
}
