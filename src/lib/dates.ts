import { add, endOfWeek, isValid, parse, startOfMonth } from "date-fns";

/** The first day the heatmap shows: the Monday 53 weeks before this week ends. */
export const heatmapStart = (today: Date) =>
  add(endOfWeek(today), { days: 1, weeks: -53 });

/** The month a `yyyy-MM` param names, or this month. */
export const monthOf = (param: string | null) => {
  const parsed =
    param === null ? new Date() : parse(param, "yyyy-MM", new Date());
  return startOfMonth(isValid(parsed) ? parsed : new Date());
};
