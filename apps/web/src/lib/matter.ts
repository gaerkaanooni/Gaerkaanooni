/** One registry number scheme everywhere: first 8 characters of the case id, uppercased. */
export const matterNo = (id: string) => id.slice(0, 8).toUpperCase()

/** A LIVE matter whose deadline has passed is no longer funding; it is waiting to be settled. */
export const isClosing = (c: { stage: string; deadlineAt: Date | null }, now: Date = new Date()) =>
  c.stage === 'LIVE' && c.deadlineAt !== null && c.deadlineAt.getTime() <= now.getTime()
