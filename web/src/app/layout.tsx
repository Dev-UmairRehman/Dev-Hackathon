import type { Metadata } from "next";
import "./globals.css";
import { Sidebar } from "@/components/Sidebar";

export const metadata: Metadata = {
  title: "ApplyOS — Universal Personal Application Agent",
  description:
    "AI-powered Personal Application Agent that transforms your Google Drive & documents into a verified identity, checks eligibility, fills dynamic forms, and waits for your approval.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <head>
        <meta name="applyos-app" content="1" />
      </head>
      <body className="min-h-screen bg-[#090d16] text-slate-100 antialiased">
        <div className="min-h-screen flex flex-col lg:flex-row">
          <Sidebar />
          <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full">
            {children}
          </main>
        </div>
      </body>
    </html>
  );
}
