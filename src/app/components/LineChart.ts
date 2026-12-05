import type { Html } from "@effect/ui/html";

export interface ChartPoint {
  readonly x: string;
  readonly y: number;
  readonly label: string;
}

const WIDTH = 640;
const HEIGHT = 250;
const PAD = { top: 12, right: 12, bottom: 28, left: 56 };

/** Rounds a step to 1, 2 or 5 times a power of ten. */
const niceStep = (range: number, ticks: number) => {
  const raw = range / ticks;
  const power = 10 ** Math.floor(Math.log10(raw));
  const fraction = raw / power;
  return (fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 5 ? 5 : 10) * power;
};

/**
 * A line through `points`, in order, with a grid of the y values. Each point
 * is labelled by its `label`.
 */
export const LineChart = <M>(
  h: Html.H<M>,
  options: {
    readonly points: ReadonlyArray<ChartPoint>;
    readonly formatY: (value: number) => string;
    readonly label: string;
  },
) => {
  const { points, formatY } = options;
  const ys = points.map((point) => point.y);
  const min = Math.min(0, ...ys);
  const rawMax = Math.max(...ys);
  const step = niceStep(rawMax - min || 1, 4);
  const max = Math.ceil(rawMax / step) * step || step;
  const ticks: number[] = [];
  for (let tick = min; tick <= max + step / 2; tick += step) ticks.push(tick);

  const innerWidth = WIDTH - PAD.left - PAD.right;
  const innerHeight = HEIGHT - PAD.top - PAD.bottom;
  const xAt = (i: number) =>
    PAD.left + (points.length === 1 ? innerWidth / 2 : (i / (points.length - 1)) * innerWidth);
  const yAt = (value: number) =>
    PAD.top + innerHeight - ((value - min) / (max - min)) * innerHeight;

  // At most about 8 labels along the bottom
  const every = Math.max(1, Math.ceil(points.length / 8));
  const line = points
    .map((point, i) => `${i === 0 ? "M" : "L"}${xAt(i).toFixed(1)},${yAt(point.y).toFixed(1)}`)
    .join(" ");

  return h.svg
    .attrs({
      viewBox: `0 0 ${WIDTH} ${HEIGHT}`,
      role: "img",
      "aria-label": options.label,
    } as never)
    .class("h-auto w-full overflow-visible text-xs")
    .children(
      ticks.map((tick) =>
        h.g.key(`y-${tick}`).children(
          h.line
            .attrs({
              x1: String(PAD.left),
              x2: String(WIDTH - PAD.right),
              y1: String(yAt(tick)),
              y2: String(yAt(tick)),
              "stroke-dasharray": "3 3",
            } as never)
            .class("stroke-border"),
          h.svgText
            .attrs({
              x: String(PAD.left - 8),
              y: String(yAt(tick)),
              "text-anchor": "end",
              "dominant-baseline": "middle",
            } as never)
            .class("fill-muted-foreground")
            .children(formatY(tick)),
        ),
      ),
      points.map((point, i) =>
        i % every === 0
          ? h.svgText
              .key(`x-${point.x}`)
              .attrs({
                x: String(xAt(i)),
                y: String(HEIGHT - 8),
                "text-anchor": "middle",
              } as never)
              .class("fill-muted-foreground")
              .children(point.x)
          : null,
      ),
      h.path
        .attrs({
          d: line,
          fill: "none",
          "stroke-width": "2",
        } as never)
        .class("stroke-primary"),
      points.map((point, i) =>
        h.circle
          .key(`point-${i}`)
          .attrs({ cx: String(xAt(i)), cy: String(yAt(point.y)), r: "3" } as never)
          .attr("aria-label", point.label)
          .class("fill-background stroke-primary hover:fill-primary"),
      ),
    );
};
