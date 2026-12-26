/** Longer than anybody will wait, and no more than Postgres can count back. */
const MOST_DAYS = 100_000
export const asDays = (days: number) => Math.min(days, MOST_DAYS)
