import { ReportForm } from "./components/ReportForm";

const TIPS = [
  ["Have the address ready", "You will verify the location before the detailed questions appear."],
  ["Describe the items", "Pick each kind of item, where it is sitting, and how many there are."],
  ["Contact details are optional", "You can make the request anonymously."],
];

export default function Home() {
  return (
    <main id="main">
      <section className="border-b border-sand-200 bg-white">
        <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
          <p className="text-sm font-semibold uppercase tracking-wider text-civic-700">Refuse &amp; collection</p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-navy-900 sm:text-4xl">
            Report illegal dumping
          </h1>
          <p className="mt-3 max-w-2xl text-lg leading-7 text-ink-soft">
            Tell us where the items are and what was left. It takes about three minutes.
          </p>
        </div>
      </section>

      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-8 sm:px-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <ReportForm />

        <aside className="flex flex-col gap-4 lg:sticky lg:top-6 lg:self-start">
          <section className="rounded-lg border border-sand-200 bg-white p-5">
            <h2 className="text-base font-bold text-navy-900">Before you start</h2>
            <ul className="mt-3 flex flex-col gap-3 text-sm">
              {TIPS.map(([title, body]) => (
                <li key={title} className="border-l-4 border-flag-gold pl-3">
                  <span className="block font-semibold">{title}</span>
                  <span className="text-ink-soft">{body}</span>
                </li>
              ))}
            </ul>
          </section>
          <section className="rounded-lg border border-civic-100 bg-civic-50 p-5 text-sm">
            <h2 className="text-base font-bold text-navy-900">This is a demo</h2>
            <p className="mt-2 text-ink-soft">
              Reports made here are not sent to the City. For a real request, use the official MyLA311 site or call
              311.
            </p>
          </section>
        </aside>
      </div>
    </main>
  );
}
