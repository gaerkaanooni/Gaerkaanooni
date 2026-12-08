import Link from 'next/link'
import Logo from '@/components/Logo'
import { publishedGuides } from '@/lib/learn'

/**
 * Site footer. Links the core paths and the trust/legal pages so visitors always
 * have a way to understand the platform, get help, and find the formal pages.
 */
export default function Footer() {
  return (
    <footer className="site-footer">
      <div className="footer-inner">
        <div className="footer-brand">
          <span className="wordmark">
            <Logo size={22} tone="ink" />
            <span>
              Gaer<em>kaanooni</em>
            </span>
          </span>
          <p>The citizen&rsquo;s court fund. A fair hearing should not depend on what you can afford.</p>
          <p className="footer-note">© {new Date().getFullYear()} Gaerkaanooni · Not legal advice.</p>
          <p className="footer-note">In immediate danger, call 112. For a free government lawyer, call 15100.</p>
        </div>

        <nav className="footer-nav" aria-label="Explore">
          <span className="footer-heading">Explore</span>
          <Link href="/">The docket</Link>
          <Link href="/submit">Get help with a matter</Link>
          <Link href="/refer">Refer someone</Link>
          <Link href="/refer/track">Check progress</Link>
          <Link href="/response">Urgent help</Link>
          <Link href="/about">About</Link>
        </nav>

        <nav className="footer-nav" aria-label="Learn">
          <span className="footer-heading">Learn</span>
          {publishedGuides().map((g) => (
            <Link key={g.slug} href={`/learn/${g.slug}`}>
              {g.title}
            </Link>
          ))}
          <Link href="/learn#words">Words you will see</Link>
        </nav>

        <nav className="footer-nav" aria-label="Join">
          <span className="footer-heading">Join</span>
          <Link href="/volunteer">Volunteer</Link>
          <Link href="/login">Sign in / create account</Link>
        </nav>

        <nav className="footer-nav" aria-label="Legal">
          <span className="footer-heading">Legal</span>
          <Link href="/legal/privacy">Privacy</Link>
          <Link href="/legal/terms">Terms</Link>
          <Link href="/about">How we handle money</Link>
          <a href="mailto:help@gaerkaanooni.in">Contact us</a>
        </nav>
      </div>
    </footer>
  )
}
