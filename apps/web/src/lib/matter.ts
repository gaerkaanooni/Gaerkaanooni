/** A LIVE matter whose deadline has passed is no longer funding; it is waiting to be settled. */
export const isClosing = (c: { stage: string; deadlineAt: Date | null }, now: Date = new Date()) =>
  c.stage === 'LIVE' && c.deadlineAt !== null && c.deadlineAt.getTime() <= now.getTime()
