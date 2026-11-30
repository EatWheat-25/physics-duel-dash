import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/legal-page";
import { LEGAL } from "@/lib/legal";
import { ContactUs } from "@/components/contact-us";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description:
    "What information Tradene collects, how it is used and shared, and how to see, change or delete it.",
};

export default function PrivacyPage() {
  const { operator, city } = LEGAL;

  return (
    <LegalPage
      title="Privacy Policy"
      updated={LEGAL.privacyUpdated}
      intro={
        <>
          <p>
            Tradene is a marketplace where chemical manufacturers, importers and traders in
            Pakistan list their products and buyers contact them directly. This policy
            explains what information we collect when you use Tradene, why we need it, who
            can see it, and how you can see, change or delete it.
          </p>
          <p>
            In short: we only collect what the marketplace needs to work, we never sell
            your information, and we do not use advertising or tracking tools.
          </p>
        </>
      }
      sections={[
        {
          id: "who-we-are",
          title: "Who we are",
          body: (
            <p>
              Tradene is run by <strong>{operator}</strong>, {city}. In this policy
              &ldquo;Tradene&rdquo;, &ldquo;we&rdquo; and &ldquo;us&rdquo; mean{" "}
              {operator} as the operator of Tradene. We decide how the information
              described here is used.
            </p>
          ),
        },
        {
          id: "what-we-collect",
          title: "What we collect",
          body: (
            <>
              <p>
                <strong>Your account.</strong> When you sign in we receive your email
                address. If you sign in with Google or Facebook, they also send us your name
                (and we do not receive your password). If you add a phone number, we keep
                that too.
              </p>
              <p>
                <strong>Your company.</strong> If you sell on Tradene: your company&rsquo;s
                name, city and area, business type, the year it was established, a
                description, your logo, your NTN if you give it, and a WhatsApp number if
                you add one.
              </p>
              <p>
                <strong>Verification papers and licences.</strong> To verify a company or
                allow it to deal in restricted chemicals, we ask for scans of registration
                papers and licences, with their numbers and expiry dates. These are kept
                private: only your company and Tradene staff can open them.
              </p>
              <p>
                <strong>Your listings.</strong> Product names, specifications, prices,
                photos and any documents you attach, such as data sheets.
              </p>
              <p>
                <strong>Messages.</strong> The messages you send and receive on Tradene,
                when they were sent and when you last read each conversation.
              </p>
              <p>
                <strong>Demands and offers.</strong> What you post that you want to buy,
                and the offers sellers send, with their prices and photos.
              </p>
              <p>
                <strong>Reports and blocks.</strong> If you report something or block a
                chat, we keep what you reported, the reason you gave and when.
              </p>
              <p>
                <strong>Restricted chemicals.</strong> Some chemicals can only be traded
                with a licence. When someone views, messages about or asks for a sample of
                one of these, we record who did it and when.
              </p>
              <p>
                <strong>Technical information.</strong> Like all websites, the services
                that host Tradene record basic details of each visit, such as your IP
                address, browser and the pages requested, to keep the site running and
                secure.
              </p>
            </>
          ),
        },
        {
          id: "how-we-use-it",
          title: "How we use it",
          body: (
            <ul>
              <li>To sign you in and keep your account secure.</li>
              <li>To show your company and listings to buyers.</li>
              <li>
                To deliver your messages and tell you when new ones arrive, including by
                email. You can turn these emails off in Settings.
              </li>
              <li>To check that the person signing in is a person, not a robot.</li>
              <li>
                To find and fix problems: when a page breaks, we record the error, the page
                and your browser type, and if you are signed in, your account.
              </li>
              <li>
                To count visits and measure how fast pages load, without cookies and without
                identifying you.
              </li>
              <li>
                To check that companies are genuine and that only licensed companies deal in
                restricted chemicals.
              </li>
              <li>
                To investigate reports of fraud, abuse or unlawful trade, and to keep
                Tradene safe.
              </li>
              <li>To work out the market prices shown on Tradene from listings.</li>
              <li>To meet our legal obligations.</li>
            </ul>
          ),
        },
        {
          id: "what-others-see",
          title: "What other people can see",
          body: (
            <>
              <p>
                <strong>Anyone, without signing in,</strong> can see a seller&rsquo;s
                company profile (name, city, area, business type, description, logo,
                verification status and WhatsApp number if one was added) and its listings
                with their photos.
              </p>
              <p>
                <strong>When you message a seller,</strong> they see your name, or your
                company&rsquo;s name if you have one, and what you write. If you have no
                name on your account, they see the first part of your email address.
              </p>
              <p>
                <strong>Private to you and Tradene staff:</strong> your email address, phone
                number, NTN, verification papers and licences.
              </p>
            </>
          ),
        },
        {
          id: "who-we-share-with",
          title: "Who we share it with",
          body: (
            <>
              <p>We do not sell your information, and we do not share it with advertisers.</p>
              <p>We share it only with:</p>
              <ul>
                <li>
                  <strong>Companies that run Tradene for us:</strong>
                  <ul>
                    <li>Supabase, which stores our database and files and handles sign-in;</li>
                    <li>
                      Vercel, which hosts the website and counts visits and page speed for us
                      (Vercel Web Analytics and Speed Insights). These use no cookies and do
                      not track you across sites;
                    </li>
                    <li>
                      Resend, which sends our emails: sign-in links, and message alerts with
                      the sender&rsquo;s name and the start of their message;
                    </li>
                    <li>
                      Cloudflare, which runs the check on the sign-in page that stops robots.
                      It looks at technical details of your browser and device, not at what
                      you do on Tradene.
                    </li>
                  </ul>
                  They may store information on servers outside Pakistan, and may use it
                  only to provide their service to us.
                </li>
                <li>
                  <strong>Google or Facebook,</strong> if you choose to sign in with them.
                  Their own privacy policies apply to what they collect.
                </li>
                <li>
                  <strong>WhatsApp,</strong> if you press &ldquo;Chat on WhatsApp&rdquo;. The
                  chat then happens on WhatsApp, under WhatsApp&rsquo;s own terms, not on
                  Tradene.
                </li>
                <li>
                  <strong>Authorities,</strong> when the law requires it, for example
                  regulators of controlled chemicals or the police with a lawful request,
                  or to protect people from harm.
                </li>
              </ul>
            </>
          ),
        },
        {
          id: "messages-privacy",
          title: "Your messages",
          body: (
            <p>
              Only the two sides of a conversation can read it. Tradene staff can access
              messages, but only to investigate a report, fraud or unlawful trade, or when
              the law requires it. We do not read messages for any other reason.
            </p>
          ),
        },
        {
          id: "cookies",
          title: "Cookies and storage on your device",
          body: (
            <>
              <p>Tradene keeps a small amount of information in your browser:</p>
              <ul>
                <li>
                  <strong>Sign-in:</strong> to keep you signed in between pages and visits.
                  Tradene cannot work without this.
                </li>
                <li>
                  <strong>Your appearance setting:</strong> whether you chose light or dark
                  mode.
                </li>
                <li>
                  <strong>Robot check:</strong> on the sign-in page, Cloudflare&rsquo;s check
                  runs in your browser to tell people from robots. It is not used for
                  advertising or to follow you to other sites.
                </li>
              </ul>
              <p>
                We do not use advertising cookies or tools that follow you to other sites.
                Visits are counted without cookies (see &ldquo;Who we share it with&rdquo;).
              </p>
            </>
          ),
        },
        {
          id: "how-long",
          title: "How long we keep it",
          body: (
            <>
              <p>
                We keep your information while you have an account. When you delete your
                account we delete your information as described below, except:
              </p>
              <ul>
                <li>
                  records of activity on restricted chemicals, which we keep for as long as
                  the law requires;
                </li>
                <li>information we must keep to deal with a legal claim or investigation;</li>
                <li>
                  backups, which are overwritten on a rolling basis and are not used for
                  anything else.
                </li>
              </ul>
            </>
          ),
        },
        {
          id: "security",
          title: "How we protect it",
          body: (
            <p>
              Information travels to and from Tradene encrypted. Access to every part of
              the database is limited by rules that let each person see only what they are
              allowed to, verification papers and licences are kept in private storage, and
              we do not store passwords. No system is perfectly secure, but if we learn of
              a breach that affects you, we will tell you.
            </p>
          ),
        },
        {
          id: "your-choices",
          title: "Seeing and changing your information",
          body: (
            <>
              <p>
                You can see and change most of your information yourself in{" "}
                <Link href="/account">My account</Link>: your company details, logo,
                WhatsApp number and listings. Removing a listing or your WhatsApp number
                takes it off Tradene straight away.
              </p>
              <p>
                You can also ask us for a copy of the information we hold about you, or ask
                us to correct it. To do this, <ContactUs />.
              </p>
            </>
          ),
        },
        {
          id: "delete-your-data",
          title: "Deleting your account and data",
          body: (
            <>
              <p>
                You can ask us to delete your Tradene account and your information at any
                time, including if you signed in with Google or Facebook. To do this,{" "}
                <ContactUs /> and say you want your account deleted. Write from the account
                you want deleted, so we know the request comes from you.
              </p>
              <p>Within 30 days we will delete:</p>
              <ul>
                <li>your account, name, email address and phone number;</li>
                <li>
                  your company profile, logo and WhatsApp number, your listings, photos and
                  documents;
                </li>
                <li>your verification papers and licences;</li>
                <li>your messages.</li>
              </ul>
              <p>
                We keep only what is listed under{" "}
                <a href="#how-long">How long we keep it</a>, and we will confirm when the
                deletion is done.
              </p>
              <p>
                If you signed in with Facebook or Google, you can also remove Tradene from
                your Facebook or Google account settings. This stops them sending us your
                information; to delete what we already hold, follow the steps above.
              </p>
            </>
          ),
        },
        {
          id: "children",
          title: "Children",
          body: (
            <p>
              Tradene is for businesses and is not meant for anyone under 18. We do not
              knowingly collect information about children.
            </p>
          ),
        },
        {
          id: "changes",
          title: "Changes to this policy",
          body: (
            <p>
              If we change this policy we will update the date at the top. If a change
              affects how we use information you have already given us, we will tell you on
              Tradene before it takes effect.
            </p>
          ),
        },
        {
          id: "contact",
          title: "Contact us",
          body: (
            <p>
              For any question about this policy or your information, <ContactUs />.{" "}
              {operator}, {city}.
            </p>
          ),
        },
      ]}
    />
  );
}
