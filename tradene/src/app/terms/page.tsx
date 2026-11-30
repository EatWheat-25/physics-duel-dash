import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/legal-page";
import { ContactUs } from "@/components/contact-us";
import { LEGAL } from "@/lib/legal";

export const metadata: Metadata = {
  title: "Terms of Use",
  description:
    "The rules for using Tradene: who can use it, what may be listed, how deals between buyers and sellers work, and Tradene's responsibilities.",
};

export default function TermsPage() {
  const { operator, city, courts } = LEGAL;

  return (
    <LegalPage
      title="Terms of Use"
      updated={LEGAL.termsUpdated}
      intro={
        <>
          <p>
            These terms are the agreement between you and Tradene when you use the
            Tradene website. Please read them: by signing in or using Tradene you agree to
            them. If you do not agree, please do not use Tradene.
          </p>
          <p>
            In short: Tradene is a meeting place. Buyers and sellers find each other here
            and make their deals directly. Everyone must give honest information and
            follow Pakistan&rsquo;s laws on chemicals, and we may remove anyone who
            doesn&rsquo;t.
          </p>
        </>
      }
      sections={[
        {
          id: "about",
          title: "About Tradene",
          body: (
            <p>
              Tradene is run by <strong>{operator}</strong>, {city} (&ldquo;Tradene&rdquo;,
              &ldquo;we&rdquo;, &ldquo;us&rdquo;). It lets chemical manufacturers,
              importers and traders list their products, and lets buyers find them and
              contact them. How we handle your information is explained in our{" "}
              <Link href="/privacy">Privacy Policy</Link>, which is part of these terms.
            </p>
          ),
        },
        {
          id: "who-can-use",
          title: "Who can use Tradene",
          body: (
            <ul>
              <li>You must be at least 18 years old.</li>
              <li>Tradene is for business use: buying and selling chemicals for trade or industry.</li>
              <li>
                If you use Tradene for a company, you confirm that you are allowed to act for
                it, and the company is bound by these terms.
              </li>
              <li>The information you give us, about you and your company, must be true and kept up to date.</li>
            </ul>
          ),
        },
        {
          id: "account",
          title: "Your account",
          body: (
            <p>
              You are responsible for everything done through your account, so keep access
              to your email, Google or Facebook account secure. Do not let anyone else use
              your account, and do not create accounts for someone else without their
              permission. If you think someone else has used your account, tell us straight
              away.
            </p>
          ),
        },
        {
          id: "our-role",
          title: "Tradene's role",
          body: (
            <>
              <p>
                <strong>Tradene is not a buyer or seller,</strong> and is not part of any
                deal made between users. We do not own, check, store, carry or deliver any
                product, and we do not handle payments.
              </p>
              <p>This means we do not guarantee:</p>
              <ul>
                <li>that products are as described, or of the stated purity, grade or quantity;</li>
                <li>that a seller will deliver, or that a buyer will pay;</li>
                <li>that a user is who they say they are, or is allowed to trade a product.</li>
              </ul>
              <p>
                A <strong>verified</strong> badge means we have seen papers showing the
                company is registered. It is not a recommendation, and it does not mean we
                have checked its products or how it does business.
              </p>
            </>
          ),
        },
        {
          id: "listings",
          title: "Listing products",
          body: (
            <>
              <p>If you list a product, you confirm that:</p>
              <ul>
                <li>you have the product, or can supply it, and are allowed to sell it;</li>
                <li>
                  its name, CAS number, specifications, photos and documents are accurate and
                  are of the product you will actually supply;
                </li>
                <li>prices you show are genuine, and you keep the listing up to date;</li>
                <li>you hold every licence the law requires to sell it.</li>
              </ul>
              <p>
                We may correct a listing&rsquo;s category or chemical details, and we may
                hide or remove any listing that breaks these terms or that we reasonably
                think is unsafe, misleading or unlawful.
              </p>
            </>
          ),
        },
        {
          id: "restricted-chemicals",
          title: "Controlled and restricted chemicals",
          body: (
            <>
              <p>
                Many chemicals are controlled in Pakistan, for example precursor chemicals
                under the Control of Narcotic Substances Act 1997, and substances covered by
                the laws on explosives, hazardous substances and medicines. You must follow
                all of these laws when you list, buy, sell, store or move chemicals.
              </p>
              <ul>
                <li>
                  Only list or buy a controlled chemical if you hold the licence or
                  permission the law requires, and give it to us if we ask.
                </li>
                <li>
                  Tradene marks some chemicals as restricted. We may limit who can see or ask
                  about them to companies whose licences we have checked.
                </li>
                <li>
                  We record who views, messages about or asks for samples of restricted
                  chemicals, and we may share these records with the authorities when the
                  law requires it.
                </li>
                <li>
                  Sellers are responsible for checking that a buyer is allowed to receive a
                  controlled chemical before supplying it.
                </li>
              </ul>
            </>
          ),
        },
        {
          id: "not-allowed",
          title: "What is not allowed",
          body: (
            <>
              <p>You must not use Tradene to:</p>
              <ul>
                <li>list or ask for anything that is illegal to sell or buy in Pakistan;</li>
                <li>
                  trade chemicals for making drugs, explosives or weapons, or help anyone
                  get around the controls on them;
                </li>
                <li>give false information about yourself, your company or a product;</li>
                <li>pretend to be another person or company;</li>
                <li>scam, mislead or pressure other users, or ask for payment for goods you will not supply;</li>
                <li>send spam, abuse or threats, or harass anyone;</li>
                <li>
                  copy large parts of Tradene with automated tools, or try to get into parts
                  of Tradene or other accounts you are not allowed to;
                </li>
                <li>upload viruses or anything else that could harm Tradene or its users.</li>
              </ul>
            </>
          ),
        },
        {
          id: "dealing",
          title: "Dealing with other users",
          body: (
            <>
              <p>
                Deals are made directly between buyers and sellers, on terms they agree
                between themselves. Before you buy or sell:
              </p>
              <ul>
                <li>check the other company yourself, and ask for samples, test reports and safety data sheets where needed;</li>
                <li>agree the price, quantity, quality, delivery and payment in writing;</li>
                <li>be careful about paying in full in advance to a company you do not know;</li>
                <li>follow the rules on packing, labelling, storing and transporting chemicals.</li>
              </ul>
              <p>
                Any disagreement about a deal is between the buyer and the seller. If you
                think a user is acting dishonestly or unlawfully, please tell us; we may
                look into it, but we do not have to settle disputes.
              </p>
            </>
          ),
        },
        {
          id: "messages",
          title: "Messages and WhatsApp",
          body: (
            <p>
              Use messages only for genuine business about the products on Tradene. Be
              polite, and do not share other people&rsquo;s private information. When you
              press &ldquo;Chat on WhatsApp&rdquo;, the conversation moves to WhatsApp and
              WhatsApp&rsquo;s own terms apply to it.
            </p>
          ),
        },
        {
          id: "your-content",
          title: "What you post",
          body: (
            <p>
              You keep ownership of the listings, photos, logos, documents and messages you
              add to Tradene, and you are responsible for them. You give us permission to
              store them and to show them on Tradene (and in links to Tradene shared
              elsewhere) for as long as they are on Tradene. You confirm that you have the
              right to post them, including any photos or documents made by someone else.
            </p>
          ),
        },
        {
          id: "prices",
          title: "Market prices",
          body: (
            <p>
              The market prices on Tradene are worked out from listings and from other
              sources we name. They are a guide only. They are not an offer to buy or sell,
              and you should not rely on them alone when making a deal.
            </p>
          ),
        },
        {
          id: "fees",
          title: "Fees",
          body: (
            <p>
              Tradene is free to use at the moment, and we take no commission on deals. If
              we introduce paid plans or fees, we will tell you on Tradene before they
              apply, and you will not be charged for anything you have not agreed to.
            </p>
          ),
        },
        {
          id: "suspension",
          title: "Suspending or closing accounts",
          body: (
            <>
              <p>
                We may hide your listings, limit what you can do, or suspend or close your
                account if you break these terms or the law, if we reasonably believe you
                are a risk to other users, or if the authorities require it. Where we can,
                we will tell you why.
              </p>
              <p>
                You can stop using Tradene at any time and ask us to delete your account, as
                explained in the{" "}
                <Link href="/privacy#delete-your-data">Privacy Policy</Link>.
              </p>
            </>
          ),
        },
        {
          id: "availability",
          title: "Keeping Tradene running",
          body: (
            <p>
              We work to keep Tradene available and correct, but it is provided &ldquo;as
              is&rdquo;. It may sometimes be unavailable or contain mistakes, and we may
              change, add or remove features. We will try to give notice of big changes.
            </p>
          ),
        },
        {
          id: "liability",
          title: "Limits on our responsibility",
          body: (
            <>
              <p>As far as the law allows:</p>
              <ul>
                <li>
                  we are not responsible for deals between users, for the products they
                  supply, or for anything users say or do;
                </li>
                <li>
                  we are not responsible for loss of profit, business or data, or for any
                  indirect loss, caused by using Tradene or not being able to use it;
                </li>
                <li>
                  our total responsibility to you for anything related to Tradene is limited
                  to the fees you paid us in the 12 months before the claim.
                </li>
              </ul>
              <p>
                Nothing in these terms limits responsibility that cannot be limited by law,
                such as for fraud.
              </p>
            </>
          ),
        },
        {
          id: "indemnity",
          title: "Claims caused by you",
          body: (
            <p>
              If someone makes a claim against Tradene because of your listings, your
              deals, what you posted, or your breaking these terms or the law, you agree to
              cover the reasonable costs this causes us, including legal costs.
            </p>
          ),
        },
        {
          id: "changes",
          title: "Changes to these terms",
          body: (
            <p>
              We may update these terms, for example when we add features or the law
              changes. We will change the date at the top and, for important changes, tell
              you on Tradene before they take effect. If you keep using Tradene after that,
              the new terms apply.
            </p>
          ),
        },
        {
          id: "law",
          title: "Law and disputes",
          body: (
            <p>
              These terms are governed by the laws of Pakistan. If a dispute with us cannot
              be settled by talking, the courts at {courts} will decide it.
            </p>
          ),
        },
        {
          id: "contact",
          title: "Contact us",
          body: (
            <p>
              For questions about these terms, or to report a user or listing,{" "}
              <ContactUs />. {operator}, {city}.
            </p>
          ),
        },
      ]}
    />
  );
}
