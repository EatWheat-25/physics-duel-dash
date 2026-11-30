import Link from "next/link";
import { getCategories } from "@/lib/data";
import { Logo } from "./site-header";
import { FromFriendsChemicals, PARENT_COMPANY } from "./friends-chemicals";

const linkClass = "text-white/65 hover:text-white";

export async function SiteFooter() {
  const categories = (await getCategories()).map((c) => c.name);
  return (
    <footer className="bg-hero mt-auto border-t border-line text-white">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 text-sm sm:grid-cols-[1.5fr_1fr_1fr]">
        <div>
          <Logo light />
          <p className="mt-4 max-w-xs text-white/65">
            A marketplace for chemical manufacturers, importers and buyers in
            Pakistan, run by {PARENT_COMPANY}. Buyers and sellers deal
            directly; Tradene takes no commission.
          </p>
        </div>
        <div>
          <p className="font-semibold">Categories</p>
          <ul className="mt-3 space-y-2">
            {categories.slice(0, 5).map((c) => (
              <li key={c}>
                <Link href={`/search?category=${encodeURIComponent(c)}`} className={linkClass}>
                  {c}
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <p className="font-semibold">Tradene</p>
          <FromFriendsChemicals className="mt-1.5" />
          <ul className="mt-3 space-y-2">
            <li>
              <Link href="/search" className={linkClass}>
                Browse all chemicals
              </Link>
            </li>
            <li>
              <Link href="/demands" className={linkClass}>
                Buyer demands
              </Link>
            </li>
            <li>
              <Link href="/demands/new" className={linkClass}>
                Post a demand
              </Link>
            </li>
            <li>
              <Link href="/market" className={linkClass}>
                Market prices
              </Link>
            </li>
            <li>
              <Link href="/sign-in" className={linkClass}>
                List a product
              </Link>
            </li>
            <li>
              <Link href="/sign-in" className={linkClass}>
                Sign in
              </Link>
            </li>
            <li>
              <Link href="/settings" className={linkClass}>
                Settings
              </Link>
            </li>
          </ul>
        </div>
      </div>
      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-5 text-xs text-white/50">
          <p>© 2026 Tradene, from {PARENT_COMPANY} · Chemical marketplace for Pakistan</p>
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            <Link href="/about" className="text-white/65 hover:text-white">
              About
            </Link>
            <Link href="/contact" className="text-white/65 hover:text-white">
              Contact
            </Link>
            <Link href="/faq" className="text-white/65 hover:text-white">
              FAQ
            </Link>
            <Link href="/terms" className="text-white/65 hover:text-white">
              Terms of Use
            </Link>
            <Link href="/privacy" className="text-white/65 hover:text-white">
              Privacy Policy
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
