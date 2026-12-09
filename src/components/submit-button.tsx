"use client";

import { useFormStatus } from "react-dom";

export function SubmitButton({
  children,
  tone = "primary",
  formAction,
  disabled = false,
}: {
  children: React.ReactNode;
  tone?: "primary" | "ghost" | "danger";
  formAction?: (formData: FormData) => void | Promise<void>;
  disabled?: boolean;
}) {
  const { pending } = useFormStatus();
  const tones = {
    primary: "bg-pine text-white hover:bg-pine-dark",
    ghost: "border border-line bg-white text-ink hover:bg-paper",
    danger: "bg-danger text-white hover:opacity-90",
  };
  return (
    <button
      type="submit"
      formAction={formAction}
      disabled={pending || disabled}
      className={`inline-flex min-h-11 items-center justify-center rounded-md px-4 py-2.5 text-base font-medium disabled:opacity-60 md:min-h-0 md:py-2 md:text-sm ${tones[tone]}`}
    >
      {pending ? "Saving..." : children}
    </button>
  );
}
