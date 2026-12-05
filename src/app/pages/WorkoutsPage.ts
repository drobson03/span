import { format } from "date-fns";
import { Effect, Queue, Schema, Stream } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Head, Mount, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { X } from "lucide";
import type { WorkoutWithExercises } from "~/domain";
import { cn, formatDuration } from "~/lib/utils";
import { GetWorkoutTags, ListWorkouts } from "~/queries";
import { AppRoute } from "~/routes";
import { badge, button, Icon, pageGrid, Spinner } from "~/ui";
import { WorkoutMenu } from "../components/WorkoutMenu";

const SHOWN_TAGS = 6;
const COLUMNS = 5;

const kg = Intl.NumberFormat(undefined, { minimumFractionDigits: 1 });

/** Reports each time the element scrolls into view. */
const WhenVisible = Mount.makeStream("WhenVisible", {}, (node: HTMLElement) =>
  Stream.callback<void>(
    Effect.fnUntraced(function* (queue) {
      yield* Effect.acquireRelease(
        Effect.sync(() => {
          const observer = new IntersectionObserver((entries) => {
            if (entries.some((entry) => entry.isIntersecting)) {
              Queue.offerUnsafe(queue, undefined);
            }
          });
          observer.observe(node);
          return observer;
        }),
        (observer) => Effect.sync(() => observer.disconnect()),
      );
    }),
  ),
);

const Message = UiSchema.TaggedEnum({
  ToggledTag: { tag: Schema.String },
  ClearedTags: {},
  ToggledShowAllTags: {},
  RequestedMore: {},
});

const Model = Schema.Struct({
  tags: Schema.Array(Schema.String),
  showAllTags: Schema.Boolean,
});

const Def = Html.component({
  name: "WorkoutsPage",
  model: Model,
  message: Message,
  queries: {
    workouts: { query: ListWorkouts, args: ({ model }) => ({ tags: model.tags }) },
    availableTags: { query: GetWorkoutTags, args: () => ({}) },
  },
});

const Filter = Def.fragment(
  (h, model: typeof Model.Type, available: ReadonlyArray<string>) => {
  const { tags, showAllTags } = model;
  if (available.length === 0) return null;
  const selected = new Set(tags);
  const shown = showAllTags ? available : available.slice(0, SHOWN_TAGS);
  const linkButton = cn(
    button({ variant: "ghost", size: "sm" }),
    "h-auto p-1 text-xs",
  );

  return h.div.class("space-y-2").children(
    h.div.class("flex items-center justify-between").children(
      h.h3.class("text-sm font-medium").children("Filter by tags"),
      tags.length > 0 &&
        h.button
          .attr("type", "button")
          .class(linkButton)
          .on("click", Message.ClearedTags())
          .children("Clear all"),
    ),
    h.div.class("flex flex-wrap gap-1").children(
      shown.map((tag) =>
        h.button
          .key(tag)
          .attrs({ type: "button", "aria-pressed": selected.has(tag) ? "true" : "false" })
          .class(
            badge({ variant: selected.has(tag) ? "default" : "outline" }),
            "hover:bg-accent cursor-pointer text-xs capitalize",
          )
          .on("click", Message.ToggledTag({ tag }))
          .children(tag, selected.has(tag) && Icon(h, X, "ml-1 size-3")),
      ),
      available.length > SHOWN_TAGS &&
        h.button
          .attr("type", "button")
          .class(linkButton)
          .on("click", Message.ToggledShowAllTags())
          .children(
            showAllTags
              ? "Show less"
              : `+${available.length - SHOWN_TAGS} more`,
          ),
    ),
    tags.length > 0 &&
      h.div.class("text-muted-foreground text-xs").children(
        "Showing workouts with: ",
        h.span.class("capitalize").children(tags.join(" or ")),
      ),
  );
});

const Entry = Def.fragment((h, workout: WorkoutWithExercises) =>
  h.div.class("bg-background p-4 transition-colors md:px-6").children(
    h.div.class("flex flex-row items-center justify-between").children(
      h.h2
        .class("text-lg font-medium")
        .children(format(workout.date, "dd/MM/yyyy, h:mm aaa")),
      WorkoutMenu(h, { key: `menu-${workout.id}`, props: { id: workout.id } }),
    ),
    workout.notes && h.p.class("text-muted-foreground").children(workout.notes),
    workout.tags &&
      workout.tags.length > 0 &&
      h.div.class("mt-2 flex flex-wrap gap-1").children(
        workout.tags.map((tag) =>
          h.span
            .key(tag)
            .class(badge({ variant: "secondary" }), "text-xs capitalize")
            .children(tag),
        ),
      ),
    h.ul.class("mt-2 space-y-2").children(
      workout.exercises.map((exercise) => {
        const timed = exercise.exerciseType.measurement === "time";
        return h.li.key(exercise.id).children(
          h.h3.class("text-xl font-semibold").children(exercise.exerciseType.name),
          // Timed exercises are often bodyweight, so only show added weight
          (!timed || exercise.weight > 0) &&
            h.p
              .class("text-muted-foreground")
              .children(`${kg.format(exercise.weight)} kg`),
          exercise.notes &&
            h.p.class("text-muted-foreground").children(exercise.notes),
          h.ul.class("mt-2 flex flex-row flex-wrap gap-2").children(
            exercise.sets.map((set, i) =>
              h.li
                .key(`set-${i}`)
                .class(
                  button({ variant: "outline", size: "icon" }),
                  "hover:bg-background cursor-default",
                  timed && "w-auto min-w-9 px-2",
                )
                .children(
                  "seconds" in set ? formatDuration(set.seconds) : String(set.reps),
                ),
            ),
          ),
        );
      }),
    ),
  ),
);

export const WorkoutsPage = Def.make({
  init: () => ({ tags: [], showAllTags: false }),

  update: {
    // Sorted, so the same selection is always the same query
    ToggledTag: ($, { tag }) =>
      $.evolve({
        tags: (tags) =>
          tags.includes(tag)
            ? tags.filter((t) => t !== tag)
            : [...tags, tag].sort(),
      }),
    ClearedTags: ($) => $.evolve({ tags: [] }),
    ToggledShowAllTags: ($) => $.evolve({ showAllTags: (shown) => !shown }),
    RequestedMore: ($) => $.loadMore("workouts"),
  },

  head: () => [Head.title("Workouts")],

  view: (h, model) => {
    const result = h.queries.workouts;
    const list = AsyncResult.isSuccess(result) ? result.value : undefined;
    const workouts = list?.items ?? [];
    const more = list?.more._tag ?? "End";
    const remainder = COLUMNS - (workouts.length % COLUMNS);
    const available = AsyncResult.isSuccess(h.queries.availableTags)
      ? h.queries.availableTags.value
      : [];

    return h.div
      .class(pageGrid, "md:grid md:grid-cols-5 md:place-items-stretch")
      .children(
        h.div
          .key("header")
          .class("bg-background flex flex-col gap-4 p-4 md:col-span-5 md:px-6")
          .children(
            h.div.class("flex flex-row items-center justify-between").children(
              h.h1.class("text-xl font-semibold").children("Workouts"),
              h.a
                .attr("href", AppRoute.print(AppRoute.NewWorkout()))
                .class(button())
                .children("New"),
            ),
            Filter(h, model, available),
          ),
        AsyncResult.isFailure(result) &&
          h.p
            .key("error")
            .class("bg-background text-destructive p-4 md:col-span-5 md:px-6")
            .children("Couldn't load your workouts."),
        workouts.map((workout) =>
          h.div.key(workout.id).class("contents").children(Entry(h, workout)),
        ),
        remainder > 0 &&
          h.div
            .key("filler")
            .class("bg-background")
            .attr("style", `grid-column: span ${remainder} / span ${remainder}`),
        more !== "End" &&
          h.div
            .key("more")
            .class("bg-background flex justify-center p-4 md:col-span-5")
            .children(
              more === "Available"
                ? h.button
                    // Remounted after each page, so it reports again while
                    // it's still in view
                    .key(`load-${list?.pages.length ?? 0}`)
                    .attr("type", "button")
                    .class(button({ variant: "outline" }))
                    .onMount(WhenVisible().pipe(Mount.map(() => Message.RequestedMore())))
                    .on("click", Message.RequestedMore())
                    .children("Load more")
                : more === "Loading"
                  ? h.button
                      .key("loading")
                      .attr("type", "button")
                      .class(button({ variant: "outline" }))
                      .disabled(true)
                      .children(Spinner(h))
                  : h.button
                      .key("retry")
                      .attr("type", "button")
                      .class(button({ variant: "outline" }))
                      .on("click", Message.RequestedMore())
                      .children("Couldn't load more. Retry"),
            ),
      );
  },
});
