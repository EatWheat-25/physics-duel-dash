import { SiteHeader } from "./site-header";
import { SiteFooter } from "./site-footer";
import { FromFriendsChemicals } from "./friends-chemicals";

/** The layout shared by the Privacy Policy and other legal pages. */
export function LegalPage({
  title,
  updated,
  intro,
  sections,
}: {
  title: string;
  updated: string;
  intro: React.ReactNode;
  sections: { id: string; title: string; body: React.ReactNode }[];
}) {
  return (
    <>
      <SiteHeader />

      <main className="mx-auto w-full max-w-3xl px-4 py-10">
        <h1 className="text-3xl font-semibold tracking-tight text-ink">{title}</h1>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
          <span>Last updated {updated}</span>
          <FromFriendsChemicals />
        </div>

        <div className="legal mt-6 text-body">{intro}</div>

        <nav aria-label="On this page" className="mt-8 rounded-2xl border border-line p-5">
          <p className="text-sm font-semibold text-ink">On this page</p>
          <ol className="mt-3 grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
            {sections.map((s, i) => (
              <li key={s.id}>
                <a href={`#${s.id}`} className="text-body underline-offset-4 hover:text-ink hover:underline">
                  {i + 1}. {s.title}
                </a>
              </li>
            ))}
          </ol>
        </nav>

        {sections.map((s, i) => (
          <section key={s.id} id={s.id} className="mt-10 scroll-mt-24">
            <h2 className="text-xl font-semibold tracking-tight text-ink">
              {i + 1}. {s.title}
            </h2>
            <div className="legal mt-3 text-body">{s.body}</div>
          </section>
        ))}
      </main>

      <SiteFooter />
    </>
  );
}
