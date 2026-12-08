export interface GlossaryEntry {
  term: string
  plain: string
}

/** Plain-language legal words. Looked up by <Term k="..."> and listed on /learn#words. */
export const GLOSSARY: GlossaryEntry[] = [
  { term: 'Matter', plain: 'A legal problem we have been asked to take to court. Other places call it a case.' },
  { term: 'The docket', plain: 'Our public list of matters, with what each one has raised and where it stands.' },
  { term: 'Petition', plain: 'The written request that asks a court to act. Filing it starts the matter in court.' },
  {
    term: 'Writ petition',
    plain:
      'A petition that asks a High Court or the Supreme Court to order the government or an official to do, or stop doing, something.',
  },
  {
    term: 'Public interest litigation (PIL)',
    plain: 'A matter brought for the benefit of many people, not only the person who files it.',
  },
  { term: 'Filing', plain: 'Handing the petition to the court. The court gives it a number.' },
  { term: 'Hearing', plain: 'A day on which the judge takes up the matter and both sides speak.' },
  { term: 'Order', plain: 'A decision by the judge. An order can come during the matter or at the end of it.' },
  {
    term: 'Stay',
    plain: 'An order that stops something from happening for now, such as an eviction, until the court decides.',
  },
  { term: 'Respondent', plain: 'The person or authority the petition is against.' },
  { term: 'Pro bono', plain: 'Legal work a lawyer does without charging a fee.' },
  { term: 'Legal aid', plain: 'A free lawyer provided by the government to people who qualify.' },
  {
    term: 'Pledge',
    plain:
      'Money you give to one matter. You are charged when you pledge and refunded in full if the matter misses its goal.',
  },
  {
    term: 'Response fund',
    plain: 'A standing pool of money that lets a lawyer act the same day on urgent matters.',
  },
  { term: 'Ledger', plain: 'The record of money in and money out. Every matter has a public one.' },
]

export function findTerm(k: string): GlossaryEntry | undefined {
  const key = k.toLowerCase()
  return GLOSSARY.find((g) => g.term.toLowerCase() === key || g.term.toLowerCase().startsWith(key + ' ('))
}
