import type { Metadata } from "next";
import Link from "next/link";
import { InfoHero, InfoPage } from "@/components/info-page";
import { LEGAL } from "@/lib/legal";

export const metadata: Metadata = {
  title: "Contact Tradene",
  description:
    "How to reach the Tradene team at Friends Chemicals, Lahore: questions, account help, reporting a problem and privacy requests.",
};

function Card({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-line p-5 sm:p-6">
      <h2 className="font-semibold text-ink">{title}</h2>
      <div className="mt-2 space-y-3 text-sm text-body">{children}</div>
    </div>
  );
}

const linkClass = "font-medium text-ink underline underline-offset-2";

export default function ContactPage() {
  const email = LEGAL.contactEmail;

  return (
    <InfoPage>
      <InfoHero eyebrow="Contact" title="Get in touch">
        <p>
          Questions about Tradene, help with your account, or something to report? The
          Tradene team at {LEGAL.operator} will get back to you.
        </p>
      </InfoHero>

      <section className="mx-auto max-w-4xl px-4 py-12">
        <div className="grid gap-4 md:grid-cols-[1.3fr_1fr]">
          <div className="rounded-2xl border border-line bg-surface p-6 sm:p-8">
            <h2 className="text-xl font-bold tracking-tight text-ink">Message us on Tradene</h2>
            <p className="mt-2 text-body">
              The quickest way to reach us is to message {LEGAL.operator} from inside
              Tradene. Sign in, open our company page and choose Contact. Your message
              arrives in our inbox and you will see our reply under Messages.
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link
                href={LEGAL.operatorPage}
                className="inline-flex h-11 items-center rounded-full bg-brand px-5 font-medium text-white hover:bg-brand-dark"
              >
                Open {LEGAL.operator} on Tradene
              </Link>
              {email && (
                <a
                  href={`mailto:${email}`}
                  className="inline-flex h-11 items-center rounded-full border border-line-strong px-5 font-medium text-ink hover:bg-surface-hover"
                >
                  Email {email}
                </a>
              )}
            </div>
          </div>

          <Card title="Where we are">
            <p>
              <strong className="text-ink">{LEGAL.operator}</strong>
              <br />
              {LEGAL.city}
            </p>
          </Card>
        </div>

        <div className="mt-4 grid gap-4 md:grid-cols-3">
          <Card title="A problem with a product or seller">
            <p>
              Use the red <strong className="text-ink">Report</strong> button on the
              product, company, demand or chat. Reports go straight to our team, and the
              person you report is not told who reported them.
            </p>
          </Card>
          <Card title="Help with your account">
            <p>
              Most answers are in our <Link href="/faq" className={linkClass}>frequently asked questions</Link>.
              If yours is not there, message us and tell us the email you sign in with.
            </p>
          </Card>
          <Card title="Your personal information">
            <p>
              To see, correct or delete the information we hold about you, message us
              from your account. Our <Link href="/privacy" className={linkClass}>Privacy Policy</Link>{" "}
              explains your rights.
            </p>
          </Card>
        </div>
      </section>
    </InfoPage>
  );
}
