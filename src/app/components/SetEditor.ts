import { UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Popover } from "@effect/ui-kit";
import { Schema } from "effect";
import { Minus, Plus, Trash2 } from "lucide";
import { ExerciseMeasurement } from "~/domain";
import { formatDuration } from "~/lib/utils";
import { button, Icon, input, popoverReset, popup } from "~/ui";

const steps: Record<
  ExerciseMeasurement,
  { readonly small: number; readonly large: number; readonly sliderMax: number }
> = {
  reps: { small: 1, large: 5, sliderMax: 30 },
  time: { small: 5, large: 15, sliderMax: 180 },
};

const MIN_VALUE = 1;

const Message = UiSchema.TaggedEnum({
  RequestedOpen: {},
  RequestedClose: {},
  Adjusted: { delta: Schema.Number },
  Typed: { draft: Schema.String },
  Slid: { value: Schema.String },
  BlurredInput: {},
  ClickedRemove: {},
});

export const SetEditorEvents = UiSchema.TaggedEnum({
  Changed: { value: Schema.Number },
  Removed: {},
});

/**
 * A set chip that opens a small editor for its reps or seconds, with
 * steppers, a slider and a field to type a value into. The arrow keys on
 * the chip adjust it without opening the editor; Shift takes bigger steps.
 */
export const SetEditor = Html.component({
  name: "SetEditor",
  props: Schema.Struct({
    index: Schema.Number,
    value: Schema.Number,
    measurement: ExerciseMeasurement,
  }),
  // The draft is kept as a string so the field can be cleared while typing
  model: Schema.Struct({ open: Schema.Boolean, draft: Schema.NullOr(Schema.String) }),
  message: Message,
  events: SetEditorEvents,
}).make({
  init: () => ({ open: false, draft: null }),
  update: {
    RequestedOpen: ($) => $.evolve({ open: true, draft: null }),
    RequestedClose: ($) => $.evolve({ open: false, draft: null }),
    Adjusted: ($, { delta }) =>
      $.evolve({ draft: null }).emit(
        SetEditorEvents.Changed({ value: Math.max(MIN_VALUE, $.props.value + delta) }),
      ),
    Typed: ($, { draft }) => {
      const next = Number(draft);
      const typed = $.evolve({ draft });
      return draft.trim() !== "" && Number.isInteger(next) && next >= MIN_VALUE
        ? typed.emit(SetEditorEvents.Changed({ value: next }))
        : typed;
    },
    Slid: ($, { value }) =>
      $.evolve({ draft: null }).emit(SetEditorEvents.Changed({ value: Number(value) })),
    BlurredInput: ($) => $.evolve({ draft: null }),
    ClickedRemove: ($) =>
      $.evolve({ open: false, draft: null }).emit(SetEditorEvents.Removed()),
  },
  view: (h, model) => {
    const { index, value, measurement } = h.props;
    const timed = measurement === "time";
    const { small, large, sliderMax: baseMax } = steps[measurement];
    // Grow the slider's range for values beyond the default max
    const sliderMax = Math.max(baseMax, Math.ceil(value / baseMax) * baseMax);
    const unit = timed ? "seconds" : "reps";
    const show = (n: number) => (timed ? formatDuration(n) : String(n));

    return Popover(h, {
      props: { open: model.open, sideOffset: 4 },
      onEmit: {
        RequestedOpen: () => Message.RequestedOpen(),
        RequestedClose: () => Message.RequestedClose(),
        Settled: () => undefined,
      },
      view: (popover) =>
        h.div.class("contents").children(
          popover
            .trigger({
              element: h.button
                .attrs({
                  type: "button",
                  "aria-label": `Set ${index + 1}: ${value} ${unit}. Click to edit`,
                })
                .class(
                  button({ variant: "outline", size: "icon" }),
                  timed && "w-full",
                  model.open && "ring-ring/50 ring-[3px]",
                )
                .on(
                  "keydown",
                  ({ key, shift }) => {
                    const step = shift ? large : small;
                    if (key === "ArrowUp" || key === "ArrowRight") {
                      return Message.Adjusted({ delta: step });
                    }
                    if (key === "ArrowDown" || key === "ArrowLeft") {
                      return Message.Adjusted({ delta: -step });
                    }
                    return undefined;
                  },
                  { preventDefault: true },
                ),
            })
            .children(show(value)),
          popover.portal(h.dialog.class(popoverReset))?.children(
            popover.positioner(h.div.class("z-50")).children(
              popover.popup(h.div.class(popup, "w-64 p-4")).children(
                h.div.class("flex flex-col gap-3").children(
                  h.div.class("flex items-baseline justify-between text-sm").children(
                    h.span.class("font-medium").children(`Set ${index + 1}`),
                    h.span
                      .class("text-muted-foreground")
                      .children(timed ? formatDuration(value) : `${value} reps`),
                  ),
                  h.div.class("flex items-center gap-2").children(
                    h.button
                      .attrs({ type: "button", "aria-label": `Decrease by ${small}` })
                      .class(button({ variant: "outline", size: "icon-lg" }))
                      .disabled(value <= MIN_VALUE)
                      .on("click", Message.Adjusted({ delta: -small }))
                      .children(Icon(h, Minus)),
                    h.div.class("relative flex-1").children(
                      h.input
                        .attrs({
                          type: "number",
                          inputmode: "numeric",
                          min: String(MIN_VALUE),
                          step: "1",
                          "aria-label": unit,
                          autofocus: "",
                        })
                        .class(
                          input,
                          "h-10 text-center text-lg font-semibold tabular-nums md:text-lg",
                          timed && "pr-6",
                        )
                        .value(model.draft ?? String(value))
                        .on("input", ({ value }) => Message.Typed({ draft: value }))
                        .on("blur", Message.BlurredInput())
                        .on(
                          "keydown",
                          ({ key }) =>
                            key === "Enter" ? Message.RequestedClose() : undefined,
                          { preventDefault: true },
                        ),
                      timed &&
                        h.span
                          .class(
                            "text-muted-foreground pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm",
                          )
                          .children("s"),
                    ),
                    h.button
                      .attrs({ type: "button", "aria-label": `Increase by ${small}` })
                      .class(button({ variant: "outline", size: "icon-lg" }))
                      .on("click", Message.Adjusted({ delta: small }))
                      .children(Icon(h, Plus)),
                  ),
                  h.div.class("flex flex-col gap-1.5").children(
                    h.input
                      .attrs({
                        type: "range",
                        min: String(small),
                        max: String(sliderMax),
                        step: String(small),
                        "aria-label": unit,
                      })
                      .class("accent-primary w-full py-2")
                      .value(String(value))
                      .on("input", ({ value }) => Message.Slid({ value })),
                    h.div
                      .class("text-muted-foreground flex justify-between text-xs tabular-nums")
                      .children(h.span(show(small)), h.span(show(sliderMax))),
                  ),
                  h.div.class("flex items-center justify-between gap-2").children(
                    h.button
                      .attr("type", "button")
                      .class(
                        button({ variant: "ghost", size: "sm" }),
                        "text-destructive hover:text-destructive",
                      )
                      .on("click", Message.ClickedRemove())
                      .children(Icon(h, Trash2), "Remove"),
                    popover
                      .close(
                        h.button
                          .attr("type", "button")
                          .class(button({ variant: "outline", size: "sm" })),
                      )
                      .children("Done"),
                  ),
                ),
              ),
            ),
          ),
        ),
    });
  },
});
