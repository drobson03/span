/** A request to the `ToastProvider` to show a toast. One `id` shows once. */
export const toast = (
  title: string,
  type: "success" | "error" = "success",
  id: string = title,
) => ({ _tag: "RequestedAdd" as const, toast: { id, title, type } });
