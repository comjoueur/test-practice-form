import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Practice Form",
  description: "Practice form: a simplified illegal dumping report (demo only)",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
