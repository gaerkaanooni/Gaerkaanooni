import Link from 'next/link'

export const metadata = { title: 'Not found' }

export default function NotFound() {
  return (
    <main className="narrow" style={{ textAlign: 'center', padding: '4rem 1rem' }}>
      <p className="kicker">Page not found</p>
      <h1>This page does not exist</h1>
      <p className="lede">The page you are looking for may have moved or never existed. These pages may help.</p>
      <div className="cta-row" style={{ justifyContent: 'center' }}>
        <Link href="/#docket" className="button">
          The docket
        </Link>
        <Link href="/submit" className="button ghost">
          Get help
        </Link>
        <Link href="/response" className="button ghost">
          Urgent help
        </Link>
        <Link href="/learn" className="button ghost">
          Learn
        </Link>
      </div>
    </main>
  )
}
