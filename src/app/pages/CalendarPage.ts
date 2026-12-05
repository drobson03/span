import { Head } from "@effect/ui";
import { Html } from "@effect/ui/html";
import {
  addDays,
  addMonths,
  addWeeks,
  format,
  isBefore,
  isSameDay,
  isSameMonth,
  isValid,
  parse,
  startOfISOWeek,
  startOfMonth,
  subMonths,
} from "date-fns";
import { Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { ChevronLeft, ChevronRight } from "lucide";
import { chunk } from "~/lib/utils";
import { GetWorkoutsForMonth } from "~/queries";
import { AppRoute } from "~/routes";
import { Icon } from "~/ui";

/** The month a `yyyy-MM` param names, or this month. */
const monthOf = (param: string | null) => {
  const parsed = param === null ? new Date() : parse(param, "yyyy-MM", new Date());
  return startOfMonth(isValid(parsed) ? parsed : new Date());
};

/** Six weeks from the Monday on or before the 1st. */
const datesFor = (month: Date) => {
  const dates: Date[] = [];
  const end = addWeeks(startOfISOWeek(month), 6);
  for (let day = startOfISOWeek(month); isBefore(day, end); day = addDays(day, 1)) {
    dates.push(day);
  }
  return chunk(dates, 7);
};

const monthLink = (month: Date) =>
  AppRoute.print(AppRoute.CalendarMonth({ params: { month: format(month, "yyyy-MM") } }));

const headerLink = "hover:bg-muted border transition-colors";

export const CalendarPage = Html.component({
  name: "CalendarPage",
  props: Schema.Struct({ month: Schema.NullOr(Schema.String) }),
  model: Schema.Null,
  message: Schema.Never,
  queries: {
    workouts: {
      query: GetWorkoutsForMonth,
      args: ({ props }) => ({ month: format(monthOf(props.month), "yyyy-MM") }),
    },
  },
}).make({
  init: () => null,
  update: ($) => $.model,
  head: ({ props }) => [Head.title(`${format(monthOf(props.month), "MMMM yyyy")} · Calendar`)],
  view: (h) => {
    const month = monthOf(h.props.month);
    const today = new Date();
    const workouts = AsyncResult.isSuccess(h.queries.workouts)
      ? h.queries.workouts.value
      : {};

    return h.div.class("flex flex-col gap-4").children(
      h.div
        .class(
          "bg-border flex flex-col gap-[0.0625rem] p-px md:grid md:grid-cols-7 md:place-items-stretch",
        )
        .children(
          datesFor(month).map((week) =>
            h.div
              .key(format(week[0]!, "yyyy-MM-dd"))
              .class(
                "gap-[0.0625rem] divide-y md:col-span-7 md:grid md:grid-cols-subgrid md:place-items-stretch md:divide-y-0",
              )
              .children(
                week.map((day) => {
                  const key = format(day, "yyyy-MM-dd");
                  const inMonth = isSameMonth(day, month);
                  return h.div
                    .key(key)
                    .class(
                      "group bg-background hover:bg-muted flex items-center justify-between p-4 transition-colors md:min-h-32 md:px-6",
                      isSameDay(day, today) &&
                        "bg-accent text-accent-foreground hover:bg-accent",
                      !inMonth && "text-muted-foreground hover:text-foreground",
                    )
                    .children(
                      h.h2.class("text-lg font-medium").children(format(day, "dd MMM")),
                      workouts[key] &&
                        h.span
                          .attr("aria-label", "Worked out")
                          .class(
                            "text-accent-foreground text-3xl transition-colors",
                            !inMonth && "group-hover:text-accent",
                          )
                          .children("✓"),
                    );
                }),
              ),
          ),
        ),
      h.div.class("flex flex-row items-center gap-2").children(
        h.a
          .attrs({ href: monthLink(subMonths(month, 1)), "aria-label": "Previous month" })
          .class(headerLink, "p-1")
          .children(Icon(h, ChevronLeft, "size-6")),
        h.a
          .attrs({
            href: AppRoute.print(AppRoute.Calendar()),
            title: "Return to current month",
          })
          .class(headerLink, "w-40 px-2 py-1 text-center")
          .children(format(month, "MMMM yyyy")),
        h.a
          .attrs({ href: monthLink(addMonths(month, 1)), "aria-label": "Next month" })
          .class(headerLink, "p-1")
          .children(Icon(h, ChevronRight, "size-6")),
      ),
    );
  },
});
