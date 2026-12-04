import type { Metadata } from "next";
import { Geist_Mono, Instrument_Sans } from "next/font/google";
import "./globals.css";
import { Sidebar } from "@/components/Sidebar";

const instrumentSans = Instrument_Sans({
  subsets: ["latin"],
  variable: "--font-instrument",
  axes: ["wdth"],
});

const geistMono = Geist_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-geist-mono",
});

export const metadata: Metadata = {
  title: "AutoApply AI — Universal Personal Application Agent",
  description:
    "AI-powered Personal Application Agent that turns your uploaded documents into a verified profile, analyzes job & scholarship links, tailors applications, and fills forms dynamically.",
};

import { AgentActivityProvider } from "@/components/AgentActivityContext";

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${instrumentSans.variable} ${geistMono.variable}`}>
      <head>
        <meta name="autoapply-app" content="1" />
      </head>
      <body className="min-h-screen bg-[#f7f5f0] text-[#171717] antialiased">
        <AgentActivityProvider>
          <div className="min-h-screen flex flex-col lg:flex-row">
            <Sidebar />
            <main className="flex-1 min-w-0 bg-[radial-gradient(60%_55%_at_78%_18%,rgba(200,169,107,0.12)_0%,transparent_62%),radial-gradient(52%_48%_at_8%_6%,rgba(49,92,76,0.07)_0%,transparent_60%)] p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full">
              {children}
            </main>
          </div>
        </AgentActivityProvider>
      </body>
    </html>
  );
}
