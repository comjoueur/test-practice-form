import { ReportForm } from "./components/ReportForm";

export default function Home() {
  return (
    <main className="min-h-screen bg-slate-50 px-6 py-10 text-slate-950">
      <div className="mx-auto flex max-w-2xl flex-col gap-6">
        <header className="flex flex-col gap-2">
          <p className="text-sm font-semibold uppercase tracking-wide text-orange-600">Practice form</p>
          <h1 className="text-3xl font-semibold leading-tight">Report an issue</h1>
          <p className="text-slate-700">
            A simplified practice version of a city service request form. This is an unofficial demo: reports are
            saved only in this demo&apos;s database and are not sent to any city agency.
          </p>
        </header>
        <ReportForm />
      </div>
    </main>
  );
}
