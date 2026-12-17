"use client";

import { useActionState } from "react";
import { t } from "@/content";
import { FormError, SubmitButton } from "@/components/form";
import { submitOrder, type FormState } from "@/app/(ru)/orders/actions";
import { goal } from "@/lib/analytics";

export function SubmitOrder({ orderId, initialError }: { orderId: string; initialError?: string }) {
  const [state, action] = useActionState<FormState>(submitOrder.bind(null, orderId), { formError: initialError });
  return (
    <form action={action} onSubmit={() => goal("order_submitted")} className="flex flex-col gap-4">
      <FormError code={state.formError} />
      <SubmitButton pending={t.wizard.review.submitting} className="w-full sm:w-auto">
        {t.wizard.review.submit}
      </SubmitButton>
    </form>
  );
}
