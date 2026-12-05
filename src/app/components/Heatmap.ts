
import { Html } from "@effect/ui/html";
import { add, endOfWeek, format, isBefore, isSameDay } from "date-fns";
import { Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { GetWorkoutsSince } from "~/queries";
import { card, cardContent, cardHeader, cardTitle } from "~/ui";

const firstDay = (today: Date) => add(endOfWeek(today), { days: 1, weeks: -53 });

/** A year of days, filled in where a workout was logged. */
export const Heatmap = Html.component({
  name: "Heatmap",
  model: Schema.Null,
  message: Schema.Never,
  queries: {
    workouts: {
      query: GetWorkoutsSince,
      args: () => ({ since: format(firstDay(new Date()), "yyyy-MM-dd") }),
    },
  },
}).make({
  init: () => null,
  update: ($) => $.model,
  view: (h) => {
    const today = new Date();
    const dates: Date[] = [];
    for (let date = firstDay(today); isBefore(date, today); date = add(date, { days: 1 })) {
      dates.push(date);
    }
    dates.push(today);
    const workouts = AsyncResult.isSuccess(h.queries.workouts)
      ? h.queries.workouts.value
      : {};

    return h.div.class(card, "flex w-auto flex-col gap-2 border md:max-w-min").children(
      h.div.class(cardHeader).children(h.div.class(cardTitle).children("Heatmap")),
      h.div
        .class(
          cardContent,
          "grid grid-flow-col grid-rows-7 gap-1 overflow-x-scroll md:overflow-x-auto",
        )
        .children(
          dates.map((date) => {
            const day = format(date, "yyyy-MM-dd");
            return h.div
              .key(day)
              .attr("title", format(date, "d MMM yyyy"))
              .class(
                "size-3 border",
                (workouts[day]?.length ?? 0) > 0 && "bg-primary",
                isSameDay(today, date) && "border-primary",
              );
          }),
        ),
    );
  },
});
