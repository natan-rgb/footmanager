export type ToastTone = "success" | "error" | "info";

export type ToastPayload = {
  message: string;
  tone?: ToastTone;
  /** ms — défaut 2800 */
  duration?: number;
};

export const TOAST_EVENT = "footmanager-toast";

/** Affiche un toast global (bandeau fixe unique). */
export function showToast(
  message: string,
  tone: ToastTone = "info",
  duration = 2800,
) {
  if (typeof window === "undefined") return;
  const detail: ToastPayload = { message, tone, duration };
  window.dispatchEvent(new CustomEvent(TOAST_EVENT, { detail }));
}

export function toastSuccess(message: string) {
  showToast(message, "success");
}

export function toastError(message: string) {
  showToast(message, "error", 4200);
}

export function toastInfo(message: string) {
  showToast(message, "info");
}
