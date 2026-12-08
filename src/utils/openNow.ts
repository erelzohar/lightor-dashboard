/**
 * LT-758 (round 6): the "open now" badge beside the business name on the site
 * (lightor-front OpenNowPill) reads the weekly opening hours, so it shows only
 * on a site that has some: a day with a range the site can read.
 */
const RANGE = /^\s*\d{1,2}:\d{2}\s*-\s*\d{1,2}:\d{2}\s*$/;

export const hasOpeningHours = (workingDays: unknown): boolean =>
  Array.isArray(workingDays) &&
  workingDays.slice(0, 7).some((day) => typeof day === 'string' && day.split(',').some((range) => RANGE.test(range)));
