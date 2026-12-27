import type { Metadata } from "next";
import { Fira_Code, Plus_Jakarta_Sans, Poppins } from "next/font/google";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

const plusJakartaSans = Plus_Jakarta_Sans({
  variable: "--font-plus-jakarta",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
});

const poppins = Poppins({
  variable: "--font-poppins",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const firaCode = Fira_Code({
  variable: "--font-fira-code",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  title: "Centrion — AI Project Knowledge Management",
  description:
    "Single source of truth for Functional Design (FD) and Technical Design (TD) documentation, business rules, API payloads, and version diffs.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${plusJakartaSans.variable} ${poppins.variable} ${firaCode.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-centrion-canvas text-foreground flex flex-col">
        <TooltipProvider delayDuration={180}>
          {children}
          <Toaster theme="light" position="bottom-right" />
        </TooltipProvider>
      </body>
    </html>
  );
}
