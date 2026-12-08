import type { CategoryName } from '@pil/domain'

/** Plain-word category labels for the people who bring matters. Names the kind of matter, never the person. */
export const CATEGORY_LABELS: Record<string, string> = {
  HOUSING: 'Home, eviction or demolition',
  LABOR: 'Work or wages',
  CRIMINAL_BAIL: 'Arrest, bail or detention',
  LAND: 'Land',
  FAMILY: 'Family',
  CONSUMER: 'Something I paid for',
  HEALTH: 'Health',
  EDUCATION: 'School or college',
  DISABILITY: 'Disability',
  DISCRIMINATION: 'Unfair treatment',
  ENVIRONMENT: 'Pollution or environment',
  SOCIAL_SECURITY: 'Pension, ration or benefits',
  DEBT_MONEY: 'Debt or money',
  CIVIL_LIBERTIES: 'Speech, protest or rights',
  OTHER: 'Something else or not sure',
}

/** Display order: most common first, "something else" last. */
export const PLAIN_CATEGORY_ORDER: CategoryName[] = [
  'HOUSING',
  'LABOR',
  'CRIMINAL_BAIL',
  'LAND',
  'FAMILY',
  'CONSUMER',
  'HEALTH',
  'EDUCATION',
  'DISABILITY',
  'DISCRIMINATION',
  'ENVIRONMENT',
  'SOCIAL_SECURITY',
  'DEBT_MONEY',
  'CIVIL_LIBERTIES',
  'OTHER',
]
