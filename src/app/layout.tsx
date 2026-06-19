import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";
import { LanguageProvider } from "@/contexts/LanguageContext";
import { SessionProvider } from "@/components/providers/SessionProvider";
import { ResumeProvider } from "@/contexts/ResumeContext";
import { Navbar } from "@/components/navigation/Navbar";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "HydraHunt - Career Warfare AI Platform",
  description: "Transform your career with AI-powered resume building, job hunting automation, and career intelligence. Hunt smarter with Hydra.",
  keywords: ["HydraHunt", "Resume Builder", "Job Hunt", "AI Career", "Resume Analysis", "Job Application Automation"],
  authors: [{ name: "HydraHunt Team" }],
  icons: {
    icon: "/logo.svg",
  },
  openGraph: {
    title: "HydraHunt - Career Warfare AI Platform",
    description: "AI-powered career warfare platform for precision resume building and job hunting",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:wght,FILL@100..700,0..1&amp;display=swap" rel="stylesheet"/>
        <link href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@300;400;500;600;700&amp;display=swap" rel="stylesheet"/>
      </head>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased bg-background text-foreground font-display`}
      >
        <SessionProvider>
          <ResumeProvider>
            <LanguageProvider>
              <Navbar />
              {children}
              <Toaster />
            </LanguageProvider>
          </ResumeProvider>
        </SessionProvider>
      </body>
    </html>
  );
}
