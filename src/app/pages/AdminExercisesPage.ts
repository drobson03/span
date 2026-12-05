import { Command, Component, Head, UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Menu, ToastProvider } from "@effect/ui-kit";
import { Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { EllipsisVertical, Pencil, Trash } from "lucide";
import { DeleteExerciseType } from "~/commands";
import { AdminExerciseType } from "~/domain";
import { GetAdminExerciseTypes } from "~/queries";
import {
  badge,
  button,
  Icon,
  input,
  menuItem,
  menuPopup,
  pageGrid,
  popoverReset,
  Spinner,
} from "~/ui";
import { ExerciseTypeDialog } from "../components/ExerciseTypeDialog";
import { toast } from "../toast";

const MenuMessage = UiSchema.TaggedEnum({
  RequestedOpenMenu: {},
  RequestedCloseMenu: {},
  Picked: { value: Schema.String },
  RequestedOpenEditor: {},
  RequestedCloseEditor: {},
  Deleted: {},
  FailedDelete: { message: Schema.String },
});

/** An exercise's actions: edit it, or delete it while nobody has logged it. */
const ExerciseTypeMenu = Html.component({
  name: "ExerciseTypeMenu",
  props: Schema.Struct({ exerciseType: AdminExerciseType }),
  model: Schema.Struct({ menu: Schema.Boolean, editing: Schema.Boolean }),
  message: MenuMessage,
}).make({
  init: () => ({ menu: false, editing: false }),
  update: {
    RequestedOpenMenu: ($) => $.evolve({ menu: true }),
    RequestedCloseMenu: ($) => $.evolve({ menu: false }),
    Picked: ($, { value }) => {
      const closed = $.evolve({ menu: false });
      if (value === "edit") return closed.evolve({ editing: true });
      // Deleting cascades to logged exercises, so only unused ones can go
      if ($.props.exerciseType.usage > 0) return closed;
      return closed.run(
        DeleteExerciseType.make({ id: $.props.exerciseType.id }).pipe(
          Command.match({
            onSuccess: () => MenuMessage.Deleted(),
            onFailure: ({ message }) => MenuMessage.FailedDelete({ message }),
          }),
        ),
      );
    },
    RequestedOpenEditor: ($) => $.evolve({ editing: true }),
    RequestedCloseEditor: ($) => $.evolve({ editing: false }),
    Deleted: ($) =>
      $.send(ToastProvider, toast(`Deleted ${$.props.exerciseType.name}`)),
    FailedDelete: ($, { message }) =>
      $.send(ToastProvider, toast(message, "error")),
  },
  view: (h, model) => {
    const { exerciseType } = h.props;
    const deleting = h.isRunning(DeleteExerciseType);
    return h.div.class("contents").children(
      Menu(h, {
        props: {
          open: model.menu,
          align: "end",
          items: [
            { value: "edit", label: "Edit" },
            {
              value: "delete",
              label: "Delete",
              disabled: exerciseType.usage > 0 || deleting,
            },
          ],
        },
        onEmit: {
          RequestedOpen: () => MenuMessage.RequestedOpenMenu(),
          RequestedClose: () => MenuMessage.RequestedCloseMenu(),
          Picked: ({ value }) => MenuMessage.Picked({ value }),
          Highlighted: () => undefined,
          RequestedQuery: () => undefined,
          Settled: () => undefined,
        },
        view: (menu) =>
          h.div.children(
            menu
              .trigger({
                element: h.button
                  .attrs({ type: "button", "aria-label": `${exerciseType.name} actions` })
                  .class(button({ variant: "ghost", size: "icon" })),
              })
              .children(Icon(h, EllipsisVertical)),
            menu.positioner(h.div.class(popoverReset)).children(
              menu.popup(h.div.class(menuPopup)).children(
                menu
                  .item({ element: h.div.class(menuItem), value: "edit" })
                  .children(Icon(h, Pencil), "Edit"),
                menu
                  .item({ element: h.div.class(menuItem), value: "delete" })
                  .children(Icon(h, Trash), "Delete"),
              ),
            ),
          ),
      }),
      ExerciseTypeDialog(h, {
        key: "editor",
        props: { exerciseType, open: model.editing, withTrigger: false },
        onEmit: {
          RequestedOpen: () => MenuMessage.RequestedOpenEditor(),
          RequestedClose: () => MenuMessage.RequestedCloseEditor(),
        },
      }),
    );
  },
}).pipe(Component.provide(DeleteExerciseType.layer));

const Message = UiSchema.TaggedEnum({
  ChangedSearch: { search: Schema.String },
  RequestedOpenCreate: {},
  RequestedCloseCreate: {},
});

export const AdminExercisesPage = Html.component({
  name: "AdminExercisesPage",
  model: Schema.Struct({ search: Schema.String, creating: Schema.Boolean }),
  message: Message,
  queries: { exerciseTypes: { query: GetAdminExerciseTypes, args: () => ({}) } },
}).make({
  init: () => ({ search: "", creating: false }),
  update: {
    ChangedSearch: ($, { search }) => $.evolve({ search }),
    RequestedOpenCreate: ($) => $.evolve({ creating: true }),
    RequestedCloseCreate: ($) => $.evolve({ creating: false }),
  },
  head: () => [Head.title("Exercises")],
  view: (h, model) => {
    const result = h.queries.exerciseTypes;
    const query = model.search.trim().toLowerCase();
    const filtered = AsyncResult.isSuccess(result)
      ? result.value.filter((e) => e.name.toLowerCase().includes(query))
      : [];
    const row = "bg-background p-4 md:px-6";

    return h.div.class(pageGrid).children(
      h.div.key("header").class(row, "flex flex-col gap-4").children(
        h.div.class("flex flex-row items-center justify-between").children(
          h.h1.class("text-xl font-semibold").children("Exercises"),
          ExerciseTypeDialog(h, {
            key: "create",
            props: { exerciseType: null, open: model.creating, withTrigger: true },
            onEmit: {
              RequestedOpen: () => Message.RequestedOpenCreate(),
              RequestedClose: () => Message.RequestedCloseCreate(),
            },
          }),
        ),
        h.input
          .attrs({
            type: "search",
            placeholder: "Search exercises...",
            "aria-label": "Search exercises",
          })
          .class(input)
          .value(model.search)
          .on("input", ({ value }) => Message.ChangedSearch({ search: value })),
      ),
      AsyncResult.isInitial(result)
        ? h.div.key("loading").class(row, "flex justify-center").children(Spinner(h))
        : AsyncResult.isFailure(result)
          ? h.div
              .key("error")
              .class(row, "text-destructive text-center")
              .children("Couldn't load exercises.")
          : filtered.length === 0
            ? h.div
                .key("empty")
                .class(row, "text-muted-foreground text-center")
                .children("No exercises found")
            : null,
      filtered.map((exerciseType) =>
        h.div
          .key(exerciseType.id)
          .class(row, "flex flex-row items-center justify-between gap-4")
          .children(
            h.div.class("flex flex-col gap-1").children(
              h.span.class("font-medium").children(exerciseType.name),
              h.span
                .class("text-muted-foreground text-sm")
                .children(
                  `Logged ${exerciseType.usage} ${exerciseType.usage === 1 ? "time" : "times"}`,
                ),
            ),
            h.div.class("flex flex-row items-center gap-2").children(
              h.span
                .class(badge({ variant: "secondary" }))
                .children(exerciseType.measurement === "time" ? "Timed" : "Reps"),
              ExerciseTypeMenu(h, { key: `menu-${exerciseType.id}`, props: { exerciseType } }),
            ),
          ),
      ),
    );
  },
});
