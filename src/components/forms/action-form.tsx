"use client";

import { useActionState, useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import type { ActionState } from "@/lib/action";
import { FormMessage } from "./form-message";

/**
 * Generic wrapper around a server action. Children may be a render function
 * receiving the latest state (for field errors and echoed values).
 */
export function ActionForm({
  action,
  children,
  className,
  resetOnSuccess,
  showMessage = true,
}: {
  action: (prev: ActionState, fd: FormData) => Promise<ActionState>;
  children: ReactNode | ((state: ActionState) => ReactNode);
  className?: string;
  resetOnSuccess?: boolean;
  showMessage?: boolean;
}) {
  const [state, formAction] = useActionState(action, {});
  const router = useRouter();
  const [formKey, setFormKey] = useState(0);
  useEffect(() => {
    if (state.redirectTo) {
      if (/^https?:\/\//.test(state.redirectTo)) window.location.assign(state.redirectTo);
      else router.push(state.redirectTo);
    }
    else if (state.ok) {
      router.refresh();
      if (resetOnSuccess) setFormKey((k) => k + 1);
    }
  }, [state, router, resetOnSuccess]);
  return (
    <form
      action={formAction}
      className={className}
      key={formKey}
    >
      {showMessage && (
        <div className="mb-4 empty:hidden">
          <FormMessage state={state} />
        </div>
      )}
      {typeof children === "function" ? children(state) : children}
    </form>
  );
}
