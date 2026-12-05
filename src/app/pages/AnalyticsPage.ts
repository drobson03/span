import { format } from "date-fns";
import { Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Head, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import type { ExerciseMeasurement, ProgressionPoint } from "~/domain";
import { formatDuration } from "~/lib/utils";
import { GetExerciseProgression } from "~/queries";
import {
  button,
  card,
  cardContent,
  cardHeader,
  cardTitle,
  Spinner,
} from "~/ui";
import { Heatmap } from "../components/Heatmap";
import { LineChart } from "../components/LineChart";
import { Picker } from "../components/Picker";

const Metric = Schema.Literals([
  "maxWeight",
  "totalVolume",
  "totalReps",
  "longestSet",
  "totalSeconds",
]);
type Metric = typeof Metric.Type;

const metricLabels: Record<Metric, string> = {
  maxWeight: "Max Weight",
  totalVolume: "Total Volume",
  totalReps: "Total Reps",
  longestSet: "Longest Hold",
  totalSeconds: "Total Time",
};

const metricsByMeasurement: Record<ExerciseMeasurement, ReadonlyArray<Metric>> = {
  reps: ["maxWeight", "totalVolume", "totalReps"],
  time: ["maxWeight", "longestSet", "totalSeconds"],
};

const formatMetric = (metric: Metric, value: number) =>
  metric === "longestSet" || metric === "totalSeconds"
    ? formatDuration(Math.round(value))
    : metric === "maxWeight" || metric === "totalVolume"
      ? `${Number(value.toFixed(1))} kg`
      : String(value);

const Message = UiSchema.TaggedEnum({
  PickedMetric: { metric: Metric },
  PickedExercise: { id: Schema.String },
});

const emptyCard = <M>(h: Html.H<M>, text: string) =>
  h.div.class(card).children(
    h.div.class(cardHeader).children(h.div.class(cardTitle).children("Exercise Progress")),
    h.div.class(cardContent).children(h.p.class("text-muted-foreground text-sm").children(text)),
  );

export const AnalyticsPage = Html.component({
  name: "AnalyticsPage",
  model: Schema.Struct({ metric: Metric, exerciseId: Schema.NullOr(Schema.String) }),
  message: Message,
  queries: { progressions: { query: GetExerciseProgression, args: () => ({}) } },
}).make({
  init: () => ({ metric: "maxWeight", exerciseId: null }),
  update: {
    PickedMetric: ($, { metric }) => $.evolve({ metric }),
    PickedExercise: ($, { id }) => $.evolve({ exerciseId: id }),
  },
  head: () => [Head.title("Analytics")],
  view: (h, model) => {
    const result = h.queries.progressions;

    const charts = AsyncResult.match(result, {
      onInitial: () =>
        h.div.class("flex justify-center p-6").children(Spinner(h, "size-6")),
      onFailure: () => emptyCard(h, "Couldn't load your progress."),
      onSuccess: ({ value: progressions }) => {
        if (progressions.length === 0) {
          return emptyCard(
            h,
            "No exercise data available. Start logging workouts to see your progress.",
          );
        }
        const selected =
          progressions.find((p) => p.exerciseTypeId === model.exerciseId) ??
          progressions[0]!;
        const metrics = metricsByMeasurement[selected.measurement];
        // Fall back when the exercise doesn't track the metric
        const metric = metrics.includes(model.metric) ? model.metric : metrics[0]!;
        const value = (point: ProgressionPoint) => point[metric];
        const last = selected.data.at(-1);

        return h.div.class("space-y-4").children(
          h.div
            .class("flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between")
            .children(
              h.h2.class("text-lg font-semibold").children("Exercise Progress"),
              h.div.class("flex gap-1").children(
                metrics.map((m) =>
                  h.button
                    .key(m)
                    .attrs({ type: "button", "aria-pressed": m === metric ? "true" : "false" })
                    .class(
                      button({ size: "sm", variant: m === metric ? "default" : "outline" }),
                      m !== metric && "text-muted-foreground",
                    )
                    .on("click", Message.PickedMetric({ metric: m }))
                    .children(metricLabels[m]),
                ),
              ),
            ),
          h.div.class(card).children(
            h.div
              .class(cardHeader, "flex flex-row items-center justify-between pb-4")
              .children(
                h.div.class(cardTitle, "text-base").children(selected.exerciseTypeName),
                Picker(h, {
                  key: "exercise",
                  props: {
                    items: progressions.map((p) => ({
                      value: p.exerciseTypeId,
                      label: p.exerciseTypeName,
                    })),
                    value: selected.exerciseTypeId,
                    placeholder: "Select exercise...",
                    label: "Exercise",
                  },
                  onEmit: { Picked: ({ value: id }) => Message.PickedExercise({ id }) },
                }),
              ),
            h.div.class(cardContent).children(
              selected.data.length >= 2
                ? h.div.class("flex flex-col gap-2").children(
                    LineChart(h, {
                      label: `${metricLabels[metric]} for ${selected.exerciseTypeName}`,
                      formatY: (y) => formatMetric(metric, y),
                      points: selected.data.map((point) => ({
                        x: format(new Date(point.date), "MMM d"),
                        y: value(point),
                        label: `${format(new Date(point.date), "MMM d, yyyy")}: ${formatMetric(metric, value(point))}`,
                      })),
                    }),
                    last &&
                      h.p
                        .class("text-muted-foreground text-sm")
                        .children(
                          `Latest: ${formatMetric(metric, value(last))} on ${format(new Date(last.date), "MMM d, yyyy")}`,
                        ),
                  )
                : h.p
                    .class("text-muted-foreground text-sm")
                    .children("Not enough data points to show chart (need at least 2)"),
            ),
          ),
        );
      },
    });

    return h.div
      .class("flex flex-col gap-6")
      .children(Heatmap(h, { key: "heatmap" }), charts);
  },
});
