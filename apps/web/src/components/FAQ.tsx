'use client'

import { useState } from 'react'

/**
 * FAQ: objection handling for a civic legal-funding platform. Each item
 * pre-empts the questions a donor or a person who needs help will have. Dignity-
 * first throughout: a person needing help is always "a person who needs a fair
 * hearing", never a label.
 */
const FAQS: { q: string; a: string }[] = [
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
    a: 'Court fees, counsel fees and expert evidence, listed line by line on a public ledger for each matter. 5% covers the platform and payment processing. It comes out of your pledge, never on top of it.',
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
    q: 'Where does the response fund come from?',
    a: 'It is a standing pool for urgent, same-day threats. It is funded by direct contributions and by a quarter of any surplus, and nothing else. Every draw is public.',
  },
  {
    q: 'Is my donation tax deductible?',
    a: 'Not yet. We will say so here, clearly, when it is.',
  },
]

export default function FAQ() {
  const [open, setOpen] = useState<number | null>(0)
  return (
    <>
      <div className="section-head reveal">
        <span className="no">§ V</span>
        <h2>Questions</h2>
        <span className="line" />
      </div>
      <div className="faq-list reveal">
        {FAQS.map((item, i) => {
          const isOpen = open === i
          return (
            <div className={`faq-item ${isOpen ? 'open' : ''}`} key={i}>
              <button type="button" className="faq-q" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : i)}>
                <span>{item.q}</span>
                <span className="faq-icon" aria-hidden="true">
                  {isOpen ? '−' : '+'}
                </span>
              </button>
              {isOpen && <p className="faq-a">{item.a}</p>}
            </div>
          )
        })}
      </div>
    </>
  )
}
