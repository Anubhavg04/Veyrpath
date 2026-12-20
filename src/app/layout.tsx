import { BetaMetrics } from "@/components/beta-metrics";
import { analyticsEnabled } from "@/lib/beta";
import type { Metadata } from "next";
import "./globals.css";
import "./design.css";
import "./refinement.css";
import { Shell } from "@/components/layout/sidebar";
import { ThemeProvider } from "@/components/theme-provider";
import { Toaster } from "@/components/ui/sonner";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.JOBPILOT_ORIGIN || "http://127.0.0.1:3000"),
  title: "Veyrpath | Your career workspace",
  description:
    "Compare resumes, understand job fit, draft outreach and track applications in one free workspace.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html data-scroll-behavior="smooth" lang="en" suppressHydrationWarning>
      <body className="min-h-screen bg-background font-sans">
        <ThemeProvider
          attribute="class"
          defaultTheme="light"
          enableSystem
          disableTransitionOnChange
        >
          <Shell>{children}</Shell>
          {analyticsEnabled() && <BetaMetrics />}
          <Toaster />
        </ThemeProvider>
      </body>
    </html>
  );
}
