import { MATTER_ROAD, stageGuide } from '@pil/domain'

export interface LearnSection {
  heading: string
  paragraphs?: string[]
  list?: string[]
  /** Paragraphs shown after the list. */
  after?: string[]
  /** Render with the same weight as the section above it, never as fine print. */
  emphasis?: boolean
}

export interface Guide {
  slug: string
  title: string
  summary: string
  minutes: number
  /** True once a practising lawyer has signed off the content. */
  reviewed: boolean
  intro?: string
  sections: LearnSection[]
  sources: { label: string; url: string }[]
  actions: { label: string; href: string }[]
}

/** The practising lawyer who reviews the guides. Named on a guide only once it is marked reviewed. */
export const REVIEWER = 'Ananya Mukherjee'
export const LAST_CHECKED = '8 December 2026'
export const NOT_LEGAL_ADVICE =
  'This is general information, not legal advice. Laws and their exceptions vary. Speak to a lawyer about your own situation.'

// One section per road step, using the last stage of the step (the point a matter
// has reached when it leaves that step) for the plain meaning and next step.
const roadSections: LearnSection[] = MATTER_ROAD.map((step) => {
  const g = stageGuide('FUNDED', step.stages.at(-1) ?? '')
  return {
    heading: step.label,
    paragraphs: g.next ? [g.meaning, `Next: ${g.next}`] : [g.meaning],
  }
})

export const GUIDES: Guide[] = [
  {
    slug: 'how-a-matter-reaches-court',
    title: 'How a matter reaches court',
    summary: "The steps from telling us what happened to a court's order, and what each one means.",
    minutes: 3,
    reviewed: false,
    intro:
      'Going to court is slow and has its own language. Here is the road a matter travels on this platform, in order.',
    sections: [
      ...roadSections,
      {
        heading: 'How long does it take?',
        paragraphs: [
          'It varies. Urgent orders can come in days. A full hearing can take months or years. We report each step on the matter’s page so you never have to guess.',
        ],
      },
    ],
    sources: [],
    actions: [
      { label: 'See open matters', href: '/#docket' },
      { label: 'Bring a matter', href: '/submit' },
    ],
  },
  {
    slug: 'free-legal-aid',
    title: 'You may be entitled to a free lawyer',
    summary: 'The government provides free legal aid to many people. Here is who qualifies and how to ask.',
    minutes: 3,
    reviewed: false,
    sections: [
      {
        heading: 'Who can get it',
        paragraphs: ['Under the Legal Services Authorities Act, 1987, free legal services are available to:'],
        list: [
          'Women and children',
          'Members of Scheduled Castes and Scheduled Tribes',
          'Persons with disabilities',
          'People in custody',
          'Industrial workmen',
          'Victims of trafficking or forced labour',
          'Victims of a mass disaster, ethnic violence, caste atrocity, flood, drought, earthquake or industrial disaster',
          'Anyone whose yearly income is below the limit set by their state. In most states this is ₹3,00,000. Some states set a lower limit.',
        ],
        after: ['A woman qualifies whatever her income. The authority must also be satisfied that you have a genuine case.'],
      },
      {
        heading: 'What it covers',
        paragraphs: [
          'A lawyer to represent you, court and process fees, and the cost of preparing and copying documents. It applies to civil and criminal matters, from the first court up to the Supreme Court. You pay nothing.',
        ],
      },
      {
        heading: 'How to ask',
        list: [
          'Call the NALSA helpline on 15100.',
          'Go to the Legal Services Authority at your district court. Staff or a paralegal volunteer can help you apply, even if you cannot write.',
          'Write your request on plain paper and hand it in or post it.',
          'Apply online on the NALSA website.',
        ],
        after: ['There is no fee to apply.'],
      },
      {
        heading: 'How this platform fits',
        paragraphs: [
          'Legal aid is your right and it is free. Start there if you qualify. We fund matters that legal aid does not reach, and matters that affect many people at once.',
        ],
      },
    ],
    sources: [
      { label: 'National Legal Services Authority: Legal aid', url: 'https://nalsa.gov.in/legal-aid/' },
      { label: 'NALSA: Frequently asked questions', url: 'https://nalsa.gov.in/faqs/' },
    ],
    actions: [
      { label: 'Call 15100', href: 'tel:15100' },
      { label: 'Bring a matter', href: '/submit' },
    ],
  },
  {
    slug: 'if-your-home-faces-demolition',
    title: 'If your home or shop faces demolition',
    summary: 'What the Supreme Court said authorities must do before they demolish, and what you can do.',
    minutes: 3,
    reviewed: false,
    sections: [
      {
        heading: 'What the Supreme Court ordered',
        paragraphs: [
          'On 13 November 2024 the Supreme Court set rules that authorities across India must follow before demolishing a structure they say is unauthorised.',
        ],
        list: [
          'You must get a written notice. It must give you at least 15 days to respond, or the period in your local municipal law, whichever is longer. The time runs from the day you receive it.',
          'The notice must be sent by registered post and also fixed to the outside of the building.',
          'It must say what the violation is and on what grounds, and give the date of a personal hearing and who will hear you.',
          'You must be given a personal hearing.',
          'The final order must give reasons, including why demolition is the only option.',
          'After the final order, nothing can be demolished for 15 days, so that you can appeal or remove the structure yourself.',
          'The demolition must be recorded on video.',
          'Officials who break these rules can be held in contempt of court and made to pay personally.',
        ],
      },
      {
        heading: 'When these rules do not apply',
        emphasis: true,
        paragraphs: [
          'These rules do not apply to an unauthorised structure on public land such as a road, street, footpath, land next to a railway line, or a river or water body. They also do not apply where a court has ordered the demolition.',
          'If you are told one of these exceptions applies to you, ask for it in writing and speak to a lawyer the same day.',
        ],
      },
      {
        heading: 'What to do now',
        list: [
          'Keep the notice and photograph it, front and back.',
          'Note the date you received it.',
          'Reply in writing before the date given, and keep a copy.',
          'Go to the hearing.',
          'If demolition is days away, use urgent help on this site, and call the legal aid helpline on 15100.',
        ],
      },
    ],
    sources: [
      {
        label: 'Supreme Court Observer: report on the 13 November 2024 judgment',
        url: 'https://www.scobserver.in/journal/bulldozer-demolitions-remind-of-a-lawless-ruthless-state-of-affairs-declares-supreme-court-as-it-issues-pan-india-guidelines/',
      },
    ],
    actions: [
      { label: 'Get urgent help', href: '/response' },
      { label: 'Call 15100', href: 'tel:15100' },
    ],
  },
  {
    slug: 'if-someone-is-arrested',
    title: 'If someone is arrested',
    summary: 'Three protections the Constitution gives every person who is arrested.',
    minutes: 2,
    reviewed: false,
    sections: [
      {
        heading: 'What Article 22 says',
        list: [
          'The person must be told the reason for the arrest as soon as possible.',
          'The person has the right to consult a lawyer of their choice, and to be defended by one.',
          'The person must be brought before the nearest magistrate within 24 hours of the arrest. Travel time to the court is not counted. Custody beyond that needs a magistrate’s order.',
        ],
      },
      {
        heading: 'When these protections do not apply',
        emphasis: true,
        paragraphs: [
          'Article 22 says these protections do not cover a person held under a preventive detention law, or an enemy alien. If you are told a preventive detention law has been used, speak to a lawyer at once.',
        ],
      },
      {
        heading: 'What you can do',
        list: [
          'Ask which police station is holding the person and under which law.',
          'A person in custody is entitled to free legal aid. Call the legal aid helpline on 15100.',
          'Write down times, names and what you were told.',
          'If 24 hours have passed without the person being produced before a magistrate, use urgent help on this site.',
        ],
      },
    ],
    sources: [
      {
        label: 'Constitution of India, Article 22',
        url: 'https://www.constitutionofindia.net/articles/article-22-protection-against-arrest-and-detention-in-certain-cases/',
      },
      { label: 'National Legal Services Authority: Legal aid', url: 'https://nalsa.gov.in/legal-aid/' },
    ],
    actions: [
      { label: 'Get urgent help', href: '/response' },
      { label: 'Call 15100', href: 'tel:15100' },
    ],
  },
]

/** Guides that describe only how this platform works. They make no legal claim, so they need no lawyer's sign-off. */
const PROCESS_GUIDES = new Set(['how-a-matter-reaches-court'])

/**
 * Whether a guide may be shown to the public. Legal content stays hidden in
 * production until a practising lawyer has signed it off (`reviewed: true`).
 * Outside production every guide shows, with a draft banner, so it can be read
 * and reviewed. SHOW_DRAFT_GUIDES=1 shows drafts in production (preview deploys).
 */
export function isGuidePublished(guide: Guide): boolean {
  if (guide.reviewed || PROCESS_GUIDES.has(guide.slug)) return true
  return process.env.NODE_ENV !== 'production' || process.env.SHOW_DRAFT_GUIDES === '1'
}

export function publishedGuides(): Guide[] {
  return GUIDES.filter(isGuidePublished)
}

export function needsLegalReview(guide: Guide): boolean {
  return !guide.reviewed && !PROCESS_GUIDES.has(guide.slug)
}

export function getGuide(slug: string): Guide | undefined {
  return GUIDES.find((g) => g.slug === slug)
}
