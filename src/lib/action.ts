import type { z } from "zod";

export type ActionState = {
  ok?: boolean;
  message?: string;
  error?: string;
  fieldErrors?: Record<string, string>;
  /** Echo submitted values so forms keep input after a validation error. */
  values?: Record<string, string>;
  redirectTo?: string;
};

export const initialState: ActionState = {};

export function formValues(fd: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of fd.entries()) {
    if (typeof v === "string" && !/password/i.test(k)) out[k] = v;
  }
  return out;
}

export function zodErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".");
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}

export function fail(error: string, fd?: FormData, fieldErrors?: Record<string, string>): ActionState {
  return { ok: false, error, fieldErrors, values: fd ? formValues(fd) : undefined };
}
