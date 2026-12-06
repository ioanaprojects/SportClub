import Link from "next/link";

export function SiteHeader() {
  return (
    <header className="bg-card border-border border-b">
      <div className="mx-auto flex max-w-[1200px] items-center justify-between px-6 py-3.5">
        <Link href="/" className="text-lg leading-[26px] font-medium">
          CourtBook
        </Link>
        <nav className="flex items-center gap-6 text-sm">
          <Link href="/clubs" className="hover:text-muted-foreground">
            Clubs
          </Link>
          <Link href="/booking" className="hover:text-muted-foreground">
            Book a court
          </Link>
        </nav>
      </div>
    </header>
  );
}
