import { UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Combobox } from "@effect/ui-kit";
import { Schema } from "effect";
import { Check, ChevronsUpDown } from "lucide";
import { cn } from "~/lib/utils";
import {
  button,
  Icon,
  input,
  menuItem,
  popoverReset,
  popup,
} from "~/ui";

const Item = Schema.Struct({ value: Schema.String, label: Schema.String });

const Message = UiSchema.TaggedEnum({
  RequestedOpen: {},
  RequestedClose: {},
  RequestedSearch: { text: Schema.String },
  Picked: { value: Schema.NullOr(Schema.String) },
});

export const PickerEvents = UiSchema.TaggedEnum({
  Picked: { value: Schema.String },
});

/**
 * A button that opens a searchable list and picks one item from it. The
 * parent owns the value; the picker owns the popup and the search text.
 */
export const Picker = Html.component({
  name: "Picker",
  props: Schema.Struct({
    items: Schema.Array(Item),
    value: Schema.NullOr(Schema.String),
    placeholder: Schema.String,
    label: Schema.String,
    className: Schema.optional(Schema.String),
    invalid: Schema.optional(Schema.Boolean),
  }),
  model: Schema.Struct({ open: Schema.Boolean, search: Schema.String }),
  message: Message,
  events: PickerEvents,
}).make({
  init: () => ({ open: false, search: "" }),
  update: {
    RequestedOpen: ($) => $.evolve({ open: true }),
    RequestedClose: ($) => $.evolve({ open: false, search: "" }),
    RequestedSearch: ($, { text }) => $.evolve({ search: text }),
    Picked: ($, { value }) =>
      value === null || value === $.props.value
        ? $.evolve({ open: false, search: "" })
        : $.evolve({ open: false, search: "" }).emit(PickerEvents.Picked({ value })),
  },
  view: (h, model) =>
    Combobox(h, {
      props: {
        open: model.open,
        inputValue: model.search,
        items: h.props.items,
        value: h.props.value,
        inputInPopup: true,
        autoHighlight: true,
        align: "start",
        sideOffset: 4,
      },
      onEmit: {
        RequestedOpen: () => Message.RequestedOpen(),
        RequestedClose: () => Message.RequestedClose(),
        RequestedInputValue: ({ inputValue }) =>
          Message.RequestedSearch({ text: inputValue }),
        Picked: ({ value }) =>
          Message.Picked({ value: typeof value === "string" ? value : null }),
        Highlighted: () => undefined,
        Settled: () => undefined,
      },
      view: (combobox) =>
        h.div.class("contents").children(
          combobox
            .trigger(
              h.button
                .attrs({
                  type: "button",
                  "aria-label": h.props.label,
                  "aria-invalid": h.props.invalid ? "true" : undefined,
                })
                .class(
                  cn(
                    button({ variant: "outline" }),
                    "justify-between font-normal",
                    h.props.className ?? "w-[200px]",
                  ),
                ),
            )
            .children(
              combobox
                .value(h.span.class("truncate data-[placeholder]:text-muted-foreground"))
                .children(combobox.selectedItems[0]?.label ?? h.props.placeholder),
              Icon(h, ChevronsUpDown, "text-muted-foreground size-4 shrink-0"),
            ),
          combobox.positioner(h.div.class(popoverReset, "z-50")).children(
            combobox
              .popup(
                h.div.class(
                  popup,
                  "flex w-(--anchor-width) min-w-[200px] flex-col gap-1 p-1",
                ),
              )
              .children(
                combobox.input(
                  h.input
                    .attr("placeholder", `Search ${h.props.label.toLowerCase()}...`)
                    .class(input, "h-8"),
                ),
                combobox
                  .empty(h.div.class("text-muted-foreground px-2 py-4 text-center text-sm"))
                  .children("Nothing found."),
                combobox
                  .list(h.div.class("max-h-64 overflow-y-auto"))
                  .children(
                    combobox.items.map(({ value, label }) =>
                      combobox
                        .item({ element: h.div.class(menuItem), value })
                        .children(
                          h.span.class("grow truncate").children(label),
                          combobox
                            .itemIndicator({ element: h.span, value })
                            ?.children(Icon(h, Check, "size-4")),
                        ),
                    ),
                  ),
              ),
          ),
        ),
    }),
});
