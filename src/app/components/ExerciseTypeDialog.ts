import { Schema } from "effect";
import { Command, Component, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { Dialog, ToastProvider } from "effect/ui/kit";
import { CreateExerciseType, UpdateExerciseType } from "~/commands";
import {
  AdminExerciseType,
  ExerciseMeasurement,
} from "~/domain";
import {
  button,
  dialogBackdrop,
  dialogDescription,
  dialogFooter,
  dialogHeader,
  dialogPopup,
  dialogPortal,
  dialogTitle,
  dialogViewport,
  input,
  label,
  Spinner,
} from "~/ui";
import { toast } from "../toast";

const measurementLabels: Record<ExerciseMeasurement, string> = {
  reps: "Reps",
  time: "Timed",
};

const nameError = (name: string) => {
  const trimmed = name.trim();
  if (trimmed.length === 0) return "Please enter a name";
  if (trimmed.length > 100) return "Must be at most 100 characters";
  return null;
};

const FormMessage = UiSchema.TaggedEnum({
  ChangedName: { name: Schema.String },
  PickedMeasurement: { measurement: ExerciseMeasurement },
  Submitted: {},
  Saved: {},
  FailedSave: { message: Schema.String },
});

const FormEvents = UiSchema.TaggedEnum({ Saved: {} });

/** The dialog's fields, mounted while it shows so each opening starts afresh. */
const ExerciseTypeForm = Html.component({
  name: "ExerciseTypeForm",
  props: Schema.Struct({ exerciseType: Schema.NullOr(AdminExerciseType) }),
  model: Schema.Struct({
    name: Schema.String,
    measurement: ExerciseMeasurement,
    touched: Schema.Boolean,
    submitting: Schema.Boolean,
  }),
  message: FormMessage,
  events: FormEvents,
}).make({
  init: ({ props }) => ({
    name: props.exerciseType?.name ?? "",
    measurement: props.exerciseType?.measurement ?? "reps",
    touched: false,
    submitting: false,
  }),
  update: {
    ChangedName: ($, { name }) =>
      $.model.submitting ? $.model : $.evolve({ name, touched: true }),
    PickedMeasurement: ($, { measurement }) =>
      $.model.submitting ? $.model : $.evolve({ measurement }),
    Submitted: ($) => {
      const { name, measurement, submitting } = $.model;
      if (submitting) return $.model;
      if (nameError(name) !== null) return $.evolve({ touched: true });
      const existing = $.props.exerciseType;
      const handle = Command.match({
        onSuccess: () => FormMessage.Saved(),
        onFailure: ({ message }: { readonly message: string }) =>
          FormMessage.FailedSave({ message }),
      });
      return $.evolve({ submitting: true }).run(
        existing === null
          ? CreateExerciseType.make({ name, measurement }).pipe(handle)
          : UpdateExerciseType.make({ id: existing.id, name, measurement }).pipe(handle),
      );
    },
    Saved: ($) =>
      $.evolve({ submitting: false })
        .send(
          ToastProvider,
          toast($.props.exerciseType ? "Exercise updated" : "Exercise created"),
        )
        .emit(FormEvents.Saved()),
    FailedSave: ($, { message }) =>
      $.evolve({ submitting: false }).send(ToastProvider, toast(message, "error")),
  },
  view: (h, model) => {
    const error = model.touched ? nameError(model.name) : null;
    // Logged sets are stored as reps or seconds, so the server refuses a switch
    const locked = (h.props.exerciseType?.usage ?? 0) > 0;
    const id = h.id("name");

    return h.form
      .attr("novalidate", "")
      .class("flex flex-col gap-4")
      .on("submit", FormMessage.Submitted())
      .children(
        h.div.class("flex flex-col gap-2").children(
          h.label.attr("for", id).class(label).children("Name"),
          h.input
            .id(id)
            .attrs({
              autocomplete: "off",
              "aria-invalid": error ? "true" : undefined,
            })
            .class(input)
            .value(model.name)
            .disabled(model.submitting)
            .on("input", ({ value }) => FormMessage.ChangedName({ name: value })),
          error && h.p.class("text-destructive text-sm").children(error),
        ),
        h.div.class("flex flex-col gap-2").children(
          h.span.class(label).children("Measured in"),
          h.div.class("flex flex-row gap-2").children(
            ExerciseMeasurement.literals.map((measurement) =>
              h.button
                .key(measurement)
                .attrs({
                  type: "button",
                  "aria-pressed": model.measurement === measurement ? "true" : "false",
                })
                .class(
                  button({ variant: "outline" }),
                  "flex-1",
                  model.measurement === measurement && "border-primary dark:border-primary",
                )
                .disabled(locked || model.submitting)
                .on("click", FormMessage.PickedMeasurement({ measurement }))
                .children(measurementLabels[measurement]),
            ),
          ),
          locked &&
            h.p
              .class("text-muted-foreground text-sm")
              .children("Can't be changed once the exercise has been logged."),
        ),
        h.div.class(dialogFooter).children(
          h.button
            .attr("type", "submit")
            .class(button())
            .disabled(model.submitting || nameError(model.name) !== null)
            .children(model.submitting ? Spinner(h) : "Save"),
        ),
      );
  },
}).pipe(Component.provide([CreateExerciseType.layer, UpdateExerciseType.layer]));

const Message = UiSchema.TaggedEnum({ RequestedOpen: {}, RequestedClose: {} });
const Events = UiSchema.TaggedEnum({ RequestedOpen: {}, RequestedClose: {} });

/**
 * Creates an exercise, or edits `exerciseType`. The parent owns `open`; with
 * `withTrigger`, the dialog draws a "New" button that asks to open it.
 */
export const ExerciseTypeDialog = Html.component({
  name: "ExerciseTypeDialog",
  props: Schema.Struct({
    exerciseType: Schema.NullOr(AdminExerciseType),
    open: Schema.Boolean,
    withTrigger: Schema.Boolean,
  }),
  model: Schema.Null,
  message: Message,
  events: Events,
}).make({
  init: () => null,
  update: {
    RequestedOpen: ($) => $.emit(Events.RequestedOpen()),
    RequestedClose: ($) => $.emit(Events.RequestedClose()),
  },
  view: (h) =>
    Dialog(h, {
      props: { open: h.props.open },
      onEmit: {
        RequestedOpen: () => Message.RequestedOpen(),
        RequestedClose: () => Message.RequestedClose(),
        Settled: () => undefined,
      },
      view: (dialog) =>
        h.div.class("contents").children(
          h.props.withTrigger &&
            dialog.trigger(h.button.attr("type", "button").class(button())).children("New"),
          dialog.portal(h.div.class(dialogPortal))?.children(
            dialog.backdrop(h.div.class(dialogBackdrop)),
            dialog.viewport(h.div.class(dialogViewport)).children(
              dialog.popup(h.div.class(dialogPopup)).children(
                h.div.class(dialogHeader).children(
                  dialog
                    .title(h.h2.class(dialogTitle))
                    .children(h.props.exerciseType ? "Edit exercise" : "New exercise"),
                  dialog
                    .description(h.p.class(dialogDescription))
                    .children("Exercises are shared by everyone logging workouts."),
                ),
                ExerciseTypeForm(h, {
                  key: "form",
                  props: { exerciseType: h.props.exerciseType },
                  onEmit: { Saved: () => Message.RequestedClose() },
                }),
              ),
            ),
          ),
        ),
    }),
});
