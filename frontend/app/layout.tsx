import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "LA Service Request — practice demo",
  description: "Unofficial practice demo of a city service request form. Not a City of Los Angeles website.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="flex min-h-screen flex-col">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded focus:bg-white focus:px-3 focus:py-2"
        >
          Skip to main content
        </a>

        <div className="bg-navy-950 px-4 py-2 text-center text-xs text-white sm:text-sm">
          <strong className="font-semibold">Unofficial practice demo.</strong> This is not a City of Los Angeles
          website, and nothing entered here is sent to the City.
        </div>

        <header className="bg-navy-900 text-white">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
            <a href="/" className="flex items-center gap-3 no-underline">
              <span
                aria-hidden="true"
                className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-lg font-extrabold tracking-tight text-navy-900"
              >
                LA
              </span>
              <span className="whitespace-nowrap leading-tight">
                <span className="block text-lg font-bold">Service Request</span>
                <span className="block text-xs text-civic-100">Practice demo</span>
              </span>
            </a>
            <a
              href="https://myla311.lacity.gov/"
              target="_blank"
              rel="noreferrer"
              className="whitespace-nowrap rounded-md border border-white/40 px-3 py-2 text-sm font-medium text-white hover:bg-white/10"
            >
              <span className="hidden sm:inline">Official </span>MyLA311 site ↗
            </a>
          </div>
          <div className="flag-stripe" />
        </header>

        <div className="flex-1">{children}</div>

        <footer className="mt-12 bg-navy-950 text-civic-100">
          <div className="flag-stripe" />
          <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-6 text-sm sm:px-6">
            <p>
              Practice project. Not affiliated with or endorsed by the City of Los Angeles. To report a real issue,
              use the City&apos;s official 311 service.
            </p>
            <p className="text-xs text-civic-100/70">
              Questions are loaded from the public request form this demo is modelled on; reports are stored only in
              this demo&apos;s own database.
            </p>
          </div>
        </footer>
      </body>
    </html>
  );
}
