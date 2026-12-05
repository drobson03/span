import type { Html } from "@effect/ui/html";
import { cva, type VariantProps } from "class-variance-authority";
import type { IconNode } from "lucide";
import { cn } from "~/lib/utils";

export const button = cva(
  "inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-all disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4 shrink-0 [&_svg]:shrink-0 outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px] aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-primary/90",
        destructive:
          "bg-destructive text-white hover:bg-destructive/90 focus-visible:ring-destructive/20 dark:focus-visible:ring-destructive/40 dark:bg-destructive/60",
        outline:
          "border bg-background shadow-xs hover:bg-accent hover:text-accent-foreground dark:bg-input/30 dark:border-input dark:hover:bg-input/50",
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-secondary/80",
        ghost:
          "hover:bg-accent hover:text-accent-foreground dark:hover:bg-accent/50",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "h-9 px-4 py-2 has-[>svg]:px-3",
        xs: "h-6 gap-1 rounded-md px-2 text-xs has-[>svg]:px-1.5 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-8 rounded-md gap-1.5 px-3 has-[>svg]:px-2.5",
        lg: "h-10 rounded-md px-6 has-[>svg]:px-4",
        icon: "size-9",
        "icon-xs": "size-6 rounded-md [&_svg:not([class*='size-'])]:size-3",
        "icon-sm": "size-8",
        "icon-lg": "size-10",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);
export type ButtonVariants = VariantProps<typeof button>;

export const badge = cva(
  "inline-flex items-center justify-center rounded-full border border-transparent px-2 py-0.5 text-xs font-medium w-fit whitespace-nowrap shrink-0 [&>svg]:size-3 gap-1 [&>svg]:pointer-events-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px] transition-[color,box-shadow] overflow-hidden",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground",
        secondary: "bg-secondary text-secondary-foreground",
        destructive: "bg-destructive text-white dark:bg-destructive/60",
        outline: "border-border text-foreground",
      },
    },
    defaultVariants: { variant: "default" },
  },
);

export const input =
  "placeholder:text-muted-foreground selection:bg-primary selection:text-primary-foreground dark:bg-input/30 border-input h-9 w-full min-w-0 rounded-md border bg-transparent px-3 py-1 text-base shadow-xs transition-[color,box-shadow] outline-none disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 md:text-sm focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px] aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive";

export const textarea =
  "border-input placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-ring/50 aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive dark:bg-input/30 flex field-sizing-content min-h-16 w-full rounded-md border bg-transparent px-3 py-2 text-base shadow-xs transition-[color,box-shadow] outline-none focus-visible:ring-[3px] disabled:cursor-not-allowed disabled:opacity-50 md:text-sm";

export const label =
  "flex items-center gap-2 text-sm leading-none font-medium select-none";

export const card =
  "bg-card text-card-foreground flex flex-col gap-6 rounded-xl border py-6 shadow-sm";
export const cardHeader =
  "grid auto-rows-min grid-rows-[auto_auto] items-start gap-2 px-6";
export const cardTitle = "leading-none font-semibold";
export const cardDescription = "text-muted-foreground text-sm";
export const cardContent = "px-6";

/** Resets the box the browser gives a popover, for the kit's positioners. */
export const popoverReset =
  "m-0 overflow-visible border-0 bg-transparent p-0 text-inherit";

export const popup =
  "bg-popover text-popover-foreground z-50 rounded-md border shadow-md outline-hidden transition-[opacity,scale] duration-150 data-[starting-style]:scale-95 data-[starting-style]:opacity-0 data-[ending-style]:scale-95 data-[ending-style]:opacity-0";

export const menuPopup = cn(
  popup,
  "max-h-(--available-height) min-w-[8rem] overflow-x-hidden overflow-y-auto p-1",
);

export const menuItem =
  "data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground data-[variant=destructive]:text-destructive [&_svg:not([class*='text-'])]:text-muted-foreground relative flex cursor-default items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-hidden select-none data-[disabled]:pointer-events-none data-[disabled]:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4";

/** Resets the box the browser gives a `<dialog>`, for the kit's portal. */
export const dialogPortal =
  "m-0 h-auto max-h-none w-auto max-w-none overflow-visible border-0 bg-transparent p-0 text-inherit backdrop:bg-transparent";
export const dialogBackdrop =
  "fixed inset-0 z-50 bg-black/50 transition-opacity duration-200 data-[starting-style]:opacity-0 data-[ending-style]:opacity-0";
export const dialogViewport =
  "fixed inset-0 z-50 grid place-items-center p-4 pointer-events-none";
export const dialogPopup =
  "bg-background pointer-events-auto grid w-full max-w-lg gap-4 rounded-lg border p-6 shadow-lg outline-none transition-[opacity,scale] duration-200 data-[starting-style]:scale-95 data-[starting-style]:opacity-0 data-[ending-style]:scale-95 data-[ending-style]:opacity-0";
export const dialogTitle = "text-lg leading-none font-semibold";
export const dialogDescription = "text-muted-foreground text-sm";
export const dialogHeader = "flex flex-col gap-2 text-center sm:text-left";
export const dialogFooter =
  "flex flex-col-reverse gap-2 sm:flex-row sm:justify-end";

const ICON_ATTRIBUTES = {
  xmlns: "http://www.w3.org/2000/svg",
  width: "24",
  height: "24",
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  "stroke-width": "2",
  "stroke-linecap": "round",
  "stroke-linejoin": "round",
  "aria-hidden": "true",
} as const;

const strings = (attrs: Record<string, string | number | undefined>) => {
  const out: Record<string, string> = {};
  for (const [name, value] of Object.entries(attrs)) {
    if (name !== "key" && value !== undefined) out[name] = String(value);
  }
  return out;
};

/** Draws a Lucide icon. */
export const Icon = <M>(h: Html.H<M>, node: IconNode, className?: string) =>
  h.svg
    .attrs(ICON_ATTRIBUTES)
    .class(className)
    .children(
      node.map(([tag, attrs]) => {
        const svgAttrs = strings(attrs) as never;
        switch (tag) {
          case "circle":
            return h.circle.attrs(svgAttrs);
          case "rect":
            return h.rect.attrs(svgAttrs);
          case "line":
            return h.line.attrs(svgAttrs);
          case "polyline":
            return h.polyline.attrs(svgAttrs);
          case "polygon":
            return h.polygon.attrs(svgAttrs);
          case "ellipse":
            return h.ellipse.attrs(svgAttrs);
          default:
            return h.path.attrs(svgAttrs);
        }
      }),
    );

export const Spinner = <M>(h: Html.H<M>, className?: string) =>
  h.svg
    .attrs(ICON_ATTRIBUTES)
    .class("animate-spin", className ?? "size-4")
    .children(h.path.attr("d", "M21 12a9 9 0 1 1-6.219-8.56"));

export const Separator = <M>(
  h: Html.H<M>,
  orientation: "horizontal" | "vertical" = "horizontal",
) =>
  h.div
    .attrs({ role: "none", "data-orientation": orientation })
    .class(
      "bg-border shrink-0",
      orientation === "horizontal" ? "h-px w-full" : "h-full w-px",
    );

/** The layout every list page shares: cells divided by hairlines. */
export const pageGrid =
  "bg-border -m-4 flex h-full grow flex-col gap-[0.0625rem] overflow-y-auto rounded-b-xl";
