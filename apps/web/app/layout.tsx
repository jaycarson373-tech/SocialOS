import type { Metadata, Viewport } from "next";
import "@fontsource-variable/bricolage-grotesque/standard.css";
import "@fontsource-variable/instrument-sans/standard.css";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Social OS", template: "%s · Social OS" },
  description: "Operator console for managing client X accounts.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#1d1826", colorScheme: "dark" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
