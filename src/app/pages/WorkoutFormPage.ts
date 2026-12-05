import { Command, Component, Head, Router, UiSchema, type View } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { ToastProvider } from "@effect/ui-kit";
import { format, isValid } from "date-fns";
import { Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, X } from "lucide";
import { CreateWorkout, UpdateWorkout } from "~/commands";
import {
  type ExerciseMeasurement,
  type WorkoutInput,
  WorkoutWithExercises,
} from "~/domain";
import { getSetValue } from "~/lib/utils";
import { GetExerciseTypes, GetWorkout } from "~/queries";
import { AppRoute } from "~/routes";
import { button, Icon, input, label, Spinner, textarea } from "~/ui";
import { Picker } from "../components/Picker";
import { SetEditor } from "../components/SetEditor";
import { TagsInput } from "../components/TagsInput";
import { toast } from "../toast";

const MAX_NOTES = 1000;

const defaultTargets: Record<ExerciseMeasurement, number> = { reps: 8, time: 30 };

const ExerciseDraft = Schema.Struct({
  key: Schema.String,
  exerciseTypeId: Schema.String,
  // Kept as typed, so a field can be empty while it's edited
  weight: Schema.String,
  target: Schema.String,
  notes: Schema.String,
  sets: Schema.Array(Schema.Number),
});
type ExerciseDraft = typeof ExerciseDraft.Type;

const Model = Schema.Struct({
  // An instant, shown in the browser's time zone; empty while invalid
  datetime: Schema.String,
  notes: Schema.String,
  tags: Schema.Array(Schema.String),
  exercises: Schema.Array(ExerciseDraft),
  nextKey: Schema.Number,
  submitted: Schema.Boolean,
  submitting: Schema.Boolean,
});
type Model = typeof Model.Type;

const Message = UiSchema.TaggedEnum({
  ChangedDatetime: { value: Schema.String },
  ChangedNotes: { value: Schema.String },
  ChangedTags: { tags: Schema.Array(Schema.String) },
  AddedExercise: {},
  RemovedExercise: { key: Schema.String },
  MovedExercise: { key: Schema.String, by: Schema.Number },
  PickedExercise: { key: Schema.String, exerciseTypeId: Schema.String },
  ChangedWeight: { key: Schema.String, value: Schema.String },
  ChangedTarget: { key: Schema.String, value: Schema.String },
  ChangedExerciseNotes: { key: Schema.String, value: Schema.String },
  AddedSet: { key: Schema.String },
  ChangedSet: { key: Schema.String, index: Schema.Number, value: Schema.Number },
  RemovedSet: { key: Schema.String, index: Schema.Number },
  Submitted: {},
  Saved: {},
  FailedSave: { message: Schema.String },
});

interface ExerciseErrors {
  exerciseTypeId?: string;
  weight?: string;
  target?: string;
  notes?: string;
}

const isNumber = (text: string) => text.trim() !== "" && Number.isFinite(Number(text));

/** The form's errors, and what it sends once there are none. */
const validate = (model: Model) => {
  const errors: {
    datetime?: string;
    notes?: string;
    exercises: Record<string, ExerciseErrors>;
  } = { exercises: {} };
  if (model.datetime === "") errors.datetime = "Please pick a date and time";
  if (model.notes.length > MAX_NOTES) errors.notes = `Must be at most ${MAX_NOTES} characters`;

  let valid = errors.datetime === undefined && errors.notes === undefined;
  for (const exercise of model.exercises) {
    const e: ExerciseErrors = {};
    if (exercise.exerciseTypeId === "") e.exerciseTypeId = "Please select an exercise";
    if (!isNumber(exercise.weight)) e.weight = "Please enter a valid number";
    if (!isNumber(exercise.target) || Number(exercise.target) < 0) {
      e.target = "Please enter a valid number";
    }
    if (exercise.notes.length > MAX_NOTES) e.notes = `Must be at most ${MAX_NOTES} characters`;
    if (Object.keys(e).length > 0) {
      errors.exercises[exercise.key] = e;
      valid = false;
    }
  }

  const value: WorkoutInput | undefined = valid
    ? {
        datetime: model.datetime,
        notes: model.notes,
        tags: model.tags,
        exercises: model.exercises.map((exercise) => ({
          exerciseTypeId: exercise.exerciseTypeId,
          weight: String(Number(exercise.weight)),
          target: Number(exercise.target),
          notes: exercise.notes,
          sets: exercise.sets.map((value) => ({ value })),
        })),
      }
    : undefined;
  return { errors, value };
};

const toLocalInput = (iso: string) => {
  const date = new Date(iso);
  return iso !== "" && isValid(date) ? format(date, "yyyy-MM-dd'T'HH:mm") : "";
};

const Def = Html.component({
  name: "WorkoutForm",
  props: Schema.Struct({ workout: Schema.NullOr(WorkoutWithExercises) }),
  model: Model,
  message: Message,
  queries: { exerciseTypes: { query: GetExerciseTypes, args: () => ({}) } },
});

/** A labelled control, with its error under it. */
const Field = <M, R>(
  h: Html.H<M>,
  options: {
    readonly id: string;
    readonly label: string;
    readonly error: string | undefined;
    readonly className?: string;
  },
  control: View.Content<M, R>,
) =>
  h.div.class("flex flex-col gap-2", options.className).children(
    h.label.attr("for", options.id).class(label).children(options.label),
    control,
    options.error &&
      h.p.attr("role", "alert").class("text-destructive text-sm").children(options.error),
  );

const ExerciseCard = Def.fragment(
  (
    h,
    model: Model,
    exercise: ExerciseDraft,
    position: number,
    errors: ExerciseErrors | undefined,
  ) => {
    const types = AsyncResult.isSuccess(h.queries.exerciseTypes)
      ? h.queries.exerciseTypes.value
      : [];
    const measurement =
      types.find((type) => type.id === exercise.exerciseTypeId)?.measurement ?? "reps";
    const timed = measurement === "time";
    const { key } = exercise;
    const id = (field: string) => `exercise-${key}-${field}`;

    return h.div.class("bg-background flex flex-col gap-2 p-4 md:px-6").children(
      Field(
        h,
        { id: id("type"), label: "Exercise", error: errors?.exerciseTypeId },
        Picker(h, {
          key: `type-${key}`,
          props: {
            items: types.map((type) => ({ value: type.id, label: type.name })),
            value: exercise.exerciseTypeId === "" ? null : exercise.exerciseTypeId,
            placeholder: "Select exercise...",
            label: "Exercise",
            className: "w-full",
            invalid: errors?.exerciseTypeId !== undefined,
          },
          onEmit: {
            Picked: ({ value }) => Message.PickedExercise({ key, exerciseTypeId: value }),
          },
        }),
      ),
      h.div.class("grid grid-cols-2 gap-4").children(
        Field(
          h,
          { id: id("weight"), label: timed ? "Added Weight" : "Weight", error: errors?.weight },
          h.input
            .id(id("weight"))
            .attrs({
              type: "number",
              step: "0.01",
              inputmode: "decimal",
              "aria-invalid": errors?.weight ? "true" : undefined,
            })
            .class(input)
            .value(exercise.weight)
            .on("input", ({ value }) => Message.ChangedWeight({ key, value })),
        ),
        Field(
          h,
          {
            id: id("target"),
            label: timed ? "Target Time (s)" : "Target Reps",
            error: errors?.target,
          },
          h.input
            .id(id("target"))
            .attrs({
              type: "number",
              step: "1",
              min: "0",
              inputmode: "numeric",
              "aria-invalid": errors?.target ? "true" : undefined,
            })
            .class(input)
            .value(exercise.target)
            .on("input", ({ value }) => Message.ChangedTarget({ key, value })),
        ),
      ),
      Field(
        h,
        { id: id("notes"), label: "Notes", error: errors?.notes },
        h.textarea
          .id(id("notes"))
          .attr("rows", "3")
          .class(textarea)
          .value(exercise.notes)
          .on("input", ({ value }) => Message.ChangedExerciseNotes({ key, value })),
      ),
      h.div.class("flex flex-col gap-1").children(
        h.span.class(label).children("Sets"),
        h.div
          .class(
            "grid gap-2",
            timed ? "grid-cols-5 lg:grid-cols-7" : "grid-cols-7 lg:grid-cols-10",
          )
          .children(
            exercise.sets.map((value, index) =>
              SetEditor(h, {
                key: `set-${key}-${index}`,
                props: { index, value, measurement },
                onEmit: {
                  Changed: ({ value }) => Message.ChangedSet({ key, index, value }),
                  Removed: () => Message.RemovedSet({ key, index }),
                },
              }),
            ),
            h.button
              .key("add-set")
              .attrs({ type: "button", "aria-label": "Add set" })
              .class(button({ variant: "outline", size: "icon" }), timed && "w-full")
              .on("click", Message.AddedSet({ key }))
              .children("+"),
          ),
      ),
      h.div.class("flex flex-row items-center gap-px").children(
        position > 0 &&
          h.button
            .attrs({ type: "button", "aria-label": "Move earlier" })
            .class(button({ variant: "ghost", size: "icon" }))
            .on("click", Message.MovedExercise({ key, by: -1 }))
            .children(
              Icon(h, ArrowLeft, "hidden size-4 md:block"),
              Icon(h, ArrowUp, "size-4 md:hidden"),
            ),
        position < model.exercises.length - 1 &&
          h.button
            .attrs({ type: "button", "aria-label": "Move later" })
            .class(button({ variant: "ghost", size: "icon" }))
            .on("click", Message.MovedExercise({ key, by: 1 }))
            .children(
              Icon(h, ArrowRight, "hidden size-4 md:block"),
              Icon(h, ArrowDown, "size-4 md:hidden"),
            ),
        h.button
          .attrs({ type: "button", "aria-label": "Remove exercise" })
          .class(button({ variant: "ghost", size: "icon" }))
          .on("click", Message.RemovedExercise({ key }))
          .children(Icon(h, X)),
      ),
    );
  },
);

const updateExercise = (
  model: Model,
  key: string,
  f: (exercise: ExerciseDraft) => ExerciseDraft,
): ReadonlyArray<ExerciseDraft> =>
  model.exercises.map((exercise) => (exercise.key === key ? f(exercise) : exercise));

const WorkoutForm = Def.make({
  init: ({ props: { workout } }) => {
    const exercises =
      workout?.exercises.map((exercise, i) => ({
        key: String(i),
        exerciseTypeId: exercise.exerciseTypeId,
        weight: String(exercise.weight),
        target: String(exercise.targetReps ?? exercise.targetSeconds ?? 0),
        notes: exercise.notes ?? "",
        sets: exercise.sets.map(getSetValue),
      })) ?? [];
    return {
      datetime: (workout?.date ?? new Date()).toISOString(),
      notes: workout?.notes ?? "",
      tags: workout?.tags ?? [],
      exercises,
      nextKey: exercises.length,
      submitted: false,
      submitting: false,
    };
  },

  update: {
    ChangedDatetime: ($, { value }) => {
      const date = new Date(value);
      return $.evolve({ datetime: value !== "" && isValid(date) ? date.toISOString() : "" });
    },
    ChangedNotes: ($, { value }) => $.evolve({ notes: value }),
    ChangedTags: ($, { tags }) => $.evolve({ tags }),
    AddedExercise: ($) =>
      $.evolve({
        nextKey: (n) => n + 1,
        exercises: (exercises) => [
          ...exercises,
          {
            key: String($.model.nextKey),
            exerciseTypeId: "",
            weight: "0",
            target: String(defaultTargets.reps),
            notes: "",
            sets: [],
          },
        ],
      }),
    RemovedExercise: ($, { key }) =>
      $.evolve({ exercises: (exercises) => exercises.filter((e) => e.key !== key) }),
    MovedExercise: ($, { key, by }) =>
      $.evolve({
        exercises: (exercises) => {
          const from = exercises.findIndex((e) => e.key === key);
          const to = from + by;
          if (from < 0 || to < 0 || to >= exercises.length) return exercises;
          const next = [...exercises];
          const [moved] = next.splice(from, 1);
          next.splice(to, 0, moved!);
          return next;
        },
      }),
    PickedExercise: ($, { key, exerciseTypeId }) => {
      const types = AsyncResult.isSuccess($.queries.exerciseTypes)
        ? $.queries.exerciseTypes.value
        : [];
      const measurement =
        types.find((type) => type.id === exerciseTypeId)?.measurement ?? "reps";
      return $.evolve({
        exercises: () =>
          updateExercise($.model, key, (exercise) => ({
            ...exercise,
            exerciseTypeId,
            // A new exercise starts from its measurement's usual target
            target:
              exercise.sets.length === 0
                ? String(defaultTargets[measurement])
                : exercise.target,
          })),
      });
    },
    ChangedWeight: ($, { key, value }) =>
      $.evolve({ exercises: () => updateExercise($.model, key, (e) => ({ ...e, weight: value })) }),
    ChangedTarget: ($, { key, value }) =>
      $.evolve({ exercises: () => updateExercise($.model, key, (e) => ({ ...e, target: value })) }),
    ChangedExerciseNotes: ($, { key, value }) =>
      $.evolve({ exercises: () => updateExercise($.model, key, (e) => ({ ...e, notes: value })) }),
    AddedSet: ($, { key }) =>
      $.evolve({
        exercises: () =>
          updateExercise($.model, key, (e) => ({
            ...e,
            sets: [...e.sets, Math.max(1, Math.round(Number(e.target)) || 1)],
          })),
      }),
    ChangedSet: ($, { key, index, value }) =>
      $.evolve({
        exercises: () =>
          updateExercise($.model, key, (e) => ({
            ...e,
            sets: e.sets.map((set, i) => (i === index ? value : set)),
          })),
      }),
    RemovedSet: ($, { key, index }) =>
      $.evolve({
        exercises: () =>
          updateExercise($.model, key, (e) => ({
            ...e,
            sets: e.sets.filter((_, i) => i !== index),
          })),
      }),
    Submitted: ($) => {
      if ($.model.submitting) return $.model;
      const { value } = validate($.model);
      if (value === undefined) return $.evolve({ submitted: true });
      const handle = Command.match({
        onSuccess: () => Message.Saved(),
        onFailure: ({ message }: { readonly message: string }) =>
          Message.FailedSave({ message }),
      });
      const workout = $.props.workout;
      return $.evolve({ submitted: true, submitting: true }).run(
        workout === null
          ? CreateWorkout.make(value).pipe(handle)
          : UpdateWorkout.make({ ...value, id: workout.id }).pipe(handle),
      );
    },
    Saved: ($) =>
      $.evolve({ submitting: false }).run(
        Router.push(AppRoute, AppRoute.Workouts()).pipe(Command.asNoop),
      ),
    FailedSave: ($, { message }) =>
      $.evolve({ submitting: false }).send(ToastProvider, toast(message, "error")),
  },

  view: (h, model) => {
    const { errors: all } = validate(model);
    // Errors show once a save was tried
    const errors = model.submitted ? all : { exercises: {} as Record<string, ExerciseErrors> };
    const span = 4 - (model.exercises.length % 4);

    return h.form
      .attr("novalidate", "")
      .class(
        "bg-border -m-4 flex grow flex-col gap-[0.0625rem] rounded-b-xl md:grid md:grid-cols-4 md:place-items-stretch md:content-start",
      )
      .on("submit", Message.Submitted())
      .children(
        h.div
          .key("details")
          .class(
            "bg-background col-span-4 flex flex-col place-items-stretch gap-4 p-4 md:grid md:grid-cols-3 md:px-6",
          )
          .children(
            Field(
              h,
              { id: "datetime", label: "Date & Time", error: errors.datetime },
              h.input
                .id("datetime")
                .attrs({
                  type: "datetime-local",
                  "aria-invalid": errors.datetime ? "true" : undefined,
                })
                .class(input)
                .value(toLocalInput(model.datetime))
                .on("input", ({ value }) => Message.ChangedDatetime({ value })),
            ),
            Field(
              h,
              { id: "notes", label: "Notes", error: errors.notes, className: "md:col-span-2" },
              h.textarea
                .id("notes")
                .attrs({ rows: "4", "aria-invalid": errors.notes ? "true" : undefined })
                .class(textarea)
                .value(model.notes)
                .on("input", ({ value }) => Message.ChangedNotes({ value })),
            ),
            Field(
              h,
              { id: "tags", label: "Tags", error: undefined, className: "md:col-span-3" },
              TagsInput(h, {
                key: "tags",
                props: { value: model.tags, id: "tags" },
                onEmit: { Changed: ({ tags }) => Message.ChangedTags({ tags }) },
              }),
            ),
            h.button
              .attr("type", "submit")
              .class(button({ variant: "outline" }), "ml-auto max-w-min md:col-span-3")
              .disabled(model.submitting)
              .children(model.submitting ? Spinner(h) : "Save"),
          ),
        model.exercises.map((exercise, position) =>
          h.div
            .key(`exercise-${exercise.key}`)
            .class("contents")
            .children(
              ExerciseCard(h, model, exercise, position, errors.exercises[exercise.key]),
            ),
        ),
        h.div
          .key("add")
          .class("bg-background p-4 md:px-6")
          .attr("style", `grid-column: span ${span} / span ${span}`)
          .children(
            h.button
              .attr("type", "button")
              .class(button({ variant: "outline" }))
              .on("click", Message.AddedExercise())
              .children("Add Exercise"),
          ),
      );
  },
}).pipe(
  Component.provide([CreateWorkout.layer, UpdateWorkout.layer]),
);

export const NewWorkoutPage = Html.component({
  name: "NewWorkoutPage",
  model: Schema.Null,
  message: Schema.Never,
}).make({
  init: () => null,
  update: ($) => $.model,
  head: () => [Head.title("New workout")],
  view: (h) => WorkoutForm(h, { key: "new", props: { workout: null } }),
});

export const EditWorkoutPage = Html.component({
  name: "EditWorkoutPage",
  props: Schema.Struct({ id: Schema.String }),
  model: Schema.Null,
  message: Schema.Never,
  queries: { workout: { query: GetWorkout, args: ({ props }) => ({ id: props.id }) } },
}).make({
  init: () => null,
  update: ($) => $.model,
  head: () => [Head.title("Edit workout")],
  view: (h) =>
    AsyncResult.match(h.queries.workout, {
      onInitial: () => h.div.class("flex justify-center p-6").children(Spinner(h, "size-6")),
      onFailure: () =>
        h.p.class("text-destructive").children("Couldn't load this workout."),
      onSuccess: ({ value: workout }) =>
        workout === null
          ? h.div.class("flex flex-col items-start gap-4").children(
              h.h1.class("text-xl font-semibold").children("Workout not found"),
              h.a
                .attr("href", AppRoute.print(AppRoute.Workouts()))
                .class(button({ variant: "outline" }))
                .children("Back to workouts"),
            )
          : // Keyed by its last save, so a refetch after one starts afresh
            WorkoutForm(h, {
              key: `${workout.id}-${workout.updatedAt.getTime()}`,
              props: { workout },
            }),
    }),
});
