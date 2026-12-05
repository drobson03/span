import { Command, Component, UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Menu, ToastProvider } from "@effect/ui-kit";
import { Schema } from "effect";
import { EllipsisVertical, Pencil, Trash } from "lucide";
import { DeleteWorkout } from "~/commands";
import { AppRoute } from "~/routes";
import { button, Icon, menuItem, menuPopup, popoverReset } from "~/ui";
import { toast } from "../toast";

const Message = UiSchema.TaggedEnum({
  RequestedOpen: {},
  RequestedClose: {},
  Picked: { value: Schema.String },
  FailedDelete: { message: Schema.String },
});

const items = [
  { value: "edit", label: "Edit" },
  { value: "delete", label: "Delete" },
];

/** A workout's actions: edit it, or delete it. */
export const WorkoutMenu = Html.component({
  name: "WorkoutMenu",
  props: Schema.Struct({ id: Schema.String }),
  model: Schema.Struct({ open: Schema.Boolean }),
  message: Message,
}).make({
  init: () => ({ open: false }),
  update: {
    RequestedOpen: ($) => $.evolve({ open: true }),
    RequestedClose: ($) => $.evolve({ open: false }),
    Picked: ($, { value }) =>
      value === "delete"
        ? $.evolve({ open: false }).run(
            DeleteWorkout.make({ id: $.props.id }).pipe(
              Command.match({
                onSuccess: () => Component.noop,
                onFailure: ({ message }) => Message.FailedDelete({ message }),
              }),
            ),
          )
        : $.evolve({ open: false }),
    FailedDelete: ($, { message }) =>
      $.send(ToastProvider, toast(message, "error")),
  },
  view: (h, model) =>
    Menu(h, {
      props: { open: model.open, items, align: "end" },
      onEmit: {
        RequestedOpen: () => Message.RequestedOpen(),
        RequestedClose: () => Message.RequestedClose(),
        Picked: ({ value }) => Message.Picked({ value }),
        Highlighted: () => undefined,
        RequestedQuery: () => undefined,
        Settled: () => undefined,
      },
      view: (menu) =>
        h.div.children(
          menu
            .trigger({
              element: h.button
                .attrs({ type: "button", "aria-label": "Workout actions" })
                .class(button({ variant: "ghost", size: "icon" })),
            })
            .children(Icon(h, EllipsisVertical)),
          menu.positioner(h.div.class(popoverReset)).children(
            menu.popup(h.div.class(menuPopup)).children(
              menu
                .linkItem({
                  element: h.a
                    .attr(
                      "href",
                      AppRoute.print(
                        AppRoute.EditWorkout({ params: { id: h.props.id } }),
                      ),
                    )
                    .class(menuItem),
                  value: "edit",
                })
                .children(Icon(h, Pencil), "Edit"),
              menu
                .item({
                  element: h.div
                    .attr("data-variant", "destructive")
                    .class(menuItem),
                  value: "delete",
                })
                .children(Icon(h, Trash), "Delete"),
            ),
          ),
        ),
    }),
}).pipe(Component.provide(DeleteWorkout.layer));
