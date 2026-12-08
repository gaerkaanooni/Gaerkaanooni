'use client'

import { useState } from 'react'
import Link from 'next/link'
import Term from '@/components/Term'

/**
 * FAQ: objection handling for a civic legal-funding platform. Each item
 * pre-empts the questions a donor or a person who needs help will have. Dignity-
 * first throughout: a person needing help is always "a person who needs a fair
 * hearing", never a label.
 */
const FAQS: { q: string; a: React.ReactNode }[] = [
  {
    q: 'When am I charged?',
    a: 'When you pledge. If the matter does not reach its goal by the deadline, your full pledge is returned to the original payment method, usually within 5 to 7 working days.',
  },
  {
    q: 'How do I know a matter is genuine?',
    a: 'Nothing is listed until a volunteer lawyer on record has confirmed there is a real legal claim worth a hearing. Every screening decision is logged and visible.',
  },
  {
    q: 'What does my money pay for?',
    a: (
      <>
        Court fees, lawyer fees and expert evidence, listed line by line on a public <Term k="Ledger">ledger</Term> for
        each matter. 5% covers the platform and payment processing. It comes out of your pledge, never on top of it.
      </>
    ),
  },
  {
    q: 'What if a matter raises more than its goal?',
    a: 'Three quarters of the extra stays with the matter. One quarter goes to the response fund. Both movements appear on the ledger.',
  },
  {
    q: 'Can I refer someone who has not asked for help?',
    a: 'Yes. You can put a matter forward and stay anonymous. Their contact is stored only if they agree to be reached. No one is labelled by their circumstances.',
  },
  {
    q: 'Do I need a lawyer to submit a matter?',
    a: 'No. You describe what happened in your own words. Volunteer lawyers review it and guide it from there.',
  },
  {
    q: 'I cannot afford a lawyer. Is there anything free?',
    a: (
      <>
        Yes. The government provides free legal aid to many people, including all women and children, and anyone under
        their state&rsquo;s income limit. Call the NALSA helpline on 15100, or read our{' '}
        <Link
          href="/learn/free-legal-aid"
          aria-label="short guide: you may be entitled to a free lawyer"
        >
          short guide
        </Link>
        .
      </>
    ),
  },
  {
    q: 'What is a PIL?',
    a: 'Public interest litigation: a matter brought to court for the benefit of many people, not only the person who files it. Many matters on our docket are PILs. Some affect one person or one family, and those matter just as much.',
  },
  {
    q: 'Where does the response fund come from?',
    a: 'It is a standing pool for urgent, same-day threats. It is funded by direct contributions and by a quarter of any surplus, and nothing else. Every draw is public.',
  },
  {
    q: 'Is my donation tax deductible?',
    a: 'Not yet. We do not have 80G approval, so a pledge cannot be claimed as a deduction today. We will say so here, clearly, when that changes.',
  },
]

const COMING_SOON_FAQ: { q: string; a: React.ReactNode } = {
  q: 'Can I pledge today?',
  a: 'Not yet. Online payments are being set up and pledging opens soon. Until then you can follow a matter, and the rules below are the ones that will apply when it opens.',
}

export default function FAQ({ comingSoon = false }: { comingSoon?: boolean }) {
  const [open, setOpen] = useState<number | null>(0)
  const items = comingSoon ? [COMING_SOON_FAQ, ...FAQS] : FAQS
  return (
    <>
      <div className="section-head reveal">
        <span className="no">§ VI</span>
        <h2>Questions</h2>
        <span className="line" />
      </div>
      <div className="faq-list reveal">
        {items.map((item, i) => {
          const isOpen = open === i
          return (
            <div className={`faq-item ${isOpen ? 'open' : ''}`} key={i}>
              <button type="button" className="faq-q" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : i)}>
                <span>{item.q}</span>
                <span className="faq-icon" aria-hidden="true">
                  {isOpen ? '−' : '+'}
                </span>
              </button>
              {isOpen && <div className="faq-a">{item.a}</div>}
            </div>
          )
        })}
      </div>
    </>
  )
}
