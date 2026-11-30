import type { Metadata } from "next";
import Link from "next/link";
import { InfoHero, InfoPage } from "@/components/info-page";
import { SHOW_FACEBOOK_SIGN_IN, SHOW_VERIFICATION } from "@/lib/features";

export const metadata: Metadata = {
  title: "Frequently asked questions",
  description:
    "Answers about buying and selling chemicals on Tradene: costs, contacting sellers, samples, payment, demands, listing products and controlled chemicals.",
};

type Question = {
  q: string;
  /** Plain text, also used for Google's FAQ results. */
  a: string;
  link?: { href: string; label: string };
};

const verificationAnswer: Question = SHOW_VERIFICATION
  ? {
      q: "What does the verified badge mean?",
      a: "It means our team has seen papers showing the company is registered. It is not a recommendation, and we have not checked its products or how it does business, so always ask for a sample and check documents before a large order.",
    }
  : {
      q: "How do I know a seller is genuine?",
      a: "Look at the company page: what it sells, where it is based and how long it has been in business. Ask for a sample and the certificate of analysis before a large order, and start with a small first deal. If something feels wrong, use the red Report button.",
    };

const groups: { title: string; questions: Question[] }[] = [
  {
    title: "Buying",
    questions: [
      {
        q: "Is Tradene free to use?",
        a: "Yes. Searching, messaging sellers, posting demands and listing products are all free, and Tradene takes no commission on any deal.",
      },
      {
        q: "Does Tradene sell chemicals itself?",
        a: "No. Tradene is a marketplace. The products are listed by manufacturers, importers and traders, and you deal with them directly.",
      },
      {
        q: "How do I contact a seller?",
        a: `Open the product and choose Contact seller to message them on Tradene, or Chat on WhatsApp if the seller has added a number. You need to sign in first, which takes a few seconds with ${SHOW_FACEBOOK_SIGN_IN ? "Google, Facebook" : "Google"} or your email.`,
        link: { href: "/sign-in", label: "Sign in" },
      },
      {
        q: "Why do some products say Request quote instead of a price?",
        a: "Some sellers prefer to share prices privately, because they depend on quantity, packaging or delivery. Message the seller with the quantity you need and they will send you a quote.",
      },
      {
        q: "Can I get a sample?",
        a: "Many sellers offer samples. Products that do are marked Sample available, and you can ask for one with the Request a sample button. Any cost and delivery of the sample is agreed with the seller.",
      },
      {
        q: "How do payment and delivery work?",
        a: "You agree payment and delivery directly with the seller. Tradene does not handle money or goods. For a new seller, consider a sample or a small first order before paying for a large one.",
      },
      {
        q: "I can't find what I need. What can I do?",
        a: "Post a demand: say what chemical, grade and quantity you need, and sellers who have it can send you offers.",
        link: { href: "/demands/new", label: "Post a demand" },
      },
      {
        q: "Where do the market prices come from?",
        a: "They are worked out from the prices sellers show on Tradene, converted to rupees per kilogram, plus international reference prices entered by our team with their source. They are a guide, not an offer.",
        link: { href: "/market", label: "See market prices" },
      },
    ],
  },
  {
    title: "Selling",
    questions: [
      {
        q: "How do I list my products?",
        a: "Sign in, choose Sell, set up your company profile once, and then add products. You need the chemical, grade, purity, packaging, minimum order and a price, or you can hide the price and receive quote requests instead.",
        link: { href: "/account", label: "Start selling" },
      },
      {
        q: "What does it cost to list?",
        a: "Nothing at the moment. If we ever introduce paid plans we will tell you on Tradene first, and you will never be charged for something you have not agreed to.",
      },
      {
        q: "Do I need to upload documents like a COA or SDS?",
        a: "Not for ordinary chemicals. Adding them is optional, but buyers trust listings with documents and photos more, so they usually get more enquiries.",
      },
      {
        q: "Why can't I find a chemical when adding a product?",
        a: "Products are listed against our list of chemicals. If yours is missing, message us and we will add it. Some controlled chemicals can only be listed by companies whose licence we have checked.",
        link: { href: "/contact", label: "Contact us" },
      },
      {
        q: "How do I change or remove a listing?",
        a: "Go to your account, find the product under your products, and edit it, hide it or delete it. Changes show on Tradene within a few minutes.",
      },
    ],
  },
  {
    title: "Trust and safety",
    questions: [
      verificationAnswer,
      {
        q: "What about controlled chemicals?",
        a: "Some chemicals are controlled by law in Pakistan. On Tradene these can be limited so that only companies with a licence we have checked can see, list or ask about them, and enquiries about them are recorded.",
        link: { href: "/terms#restricted-chemicals", label: "Read the rules" },
      },
      {
        q: "How do I report a problem?",
        a: "Use the red Report button on the product, company, demand or chat. Reports go to our team, and the person you report is not told who reported them. You can also block someone from messaging you.",
      },
      {
        q: "What do you do with my information?",
        a: "We use it to run your account and show your listings and messages. We do not sell it. Our Privacy Policy explains what we keep and how to ask us to delete it.",
        link: { href: "/privacy", label: "Privacy Policy" },
      },
    ],
  },
];

export default function FaqPage() {
  // Lets Google show these answers directly in search results.
  const structuredData = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: groups.flatMap((group) =>
      group.questions.map((item) => ({
        "@type": "Question",
        name: item.q,
        acceptedAnswer: { "@type": "Answer", text: item.a },
      })),
    ),
  };

  return (
    <InfoPage>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replace(/</g, "\\u003c") }}
      />
      <InfoHero eyebrow="Help" title="Frequently asked questions">
        <p>
          Quick answers about buying and selling on Tradene. Can&rsquo;t find yours?{" "}
          <Link href="/contact" className="font-medium text-ink underline underline-offset-2">
            Contact us
          </Link>
          .
        </p>
      </InfoHero>

      <div className="mx-auto max-w-4xl px-4 py-12">
        <nav aria-label="Topics" className="flex flex-wrap gap-2">
          {groups.map((group) => (
            <a
              key={group.title}
              href={`#${group.title.toLowerCase().replace(/\s+/g, "-")}`}
              className="rounded-full border border-line-strong px-4 py-2 text-sm font-medium text-body hover:border-ink hover:text-ink"
            >
              {group.title}
            </a>
          ))}
        </nav>

        {groups.map((group) => (
          <section
            key={group.title}
            id={group.title.toLowerCase().replace(/\s+/g, "-")}
            className="mt-10 scroll-mt-28"
          >
            <h2 className="text-2xl font-bold tracking-tight text-ink">{group.title}</h2>
            <div className="mt-4 overflow-hidden rounded-2xl border border-line">
              {group.questions.map((item) => (
                <details key={item.q} className="group border-b border-line last:border-b-0">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 font-medium text-ink hover:bg-surface [&::-webkit-details-marker]:hidden">
                    {item.q}
                    <span
                      aria-hidden="true"
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-line-strong text-lg leading-none text-muted transition-transform duration-200 group-open:rotate-45"
                    >
                      +
                    </span>
                  </summary>
                  <div className="px-5 pb-5 text-body">
                    <p>{item.a}</p>
                    {item.link && (
                      <Link
                        href={item.link.href}
                        className="mt-3 inline-block text-sm font-semibold text-ink underline underline-offset-2"
                      >
                        {item.link.label}
                      </Link>
                    )}
                  </div>
                </details>
              ))}
            </div>
          </section>
        ))}
      </div>
    </InfoPage>
  );
}
