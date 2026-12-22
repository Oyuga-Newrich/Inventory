"use client";

import { useFormStatus } from "react-dom";

export function SubmitButton({
  children,
  tone = "primary",
  formAction,
  formNoValidate = false,
  disabled = false,
  name,
  value,
  className = "",
}: {
  children: React.ReactNode;
  tone?: "primary" | "ghost" | "danger" | "success" | "softDanger";
  formAction?: (formData: FormData) => void | Promise<void>;
  formNoValidate?: boolean;
  disabled?: boolean;
  name?: string;
  value?: string;
  className?: string;
}) {
  const { pending } = useFormStatus();
  const tones = {
    primary: "bg-pine text-white hover:bg-pine-dark",
    ghost: "border border-line bg-card text-ink hover:bg-paper",
    danger: "bg-danger text-white hover:opacity-90",
    success: "bg-emerald-600 text-white hover:bg-emerald-700",
    softDanger: "bg-danger/15 text-danger hover:bg-danger/25",
  };
  return (
    <button
      type="submit"
      name={name}
      value={value}
      formAction={formAction}
      formNoValidate={formNoValidate}
      disabled={pending || disabled}
      className={`inline-flex min-h-11 items-center justify-center rounded-md px-4 py-2.5 text-base font-medium disabled:opacity-60 md:min-h-0 md:py-2 md:text-sm ${tones[tone]} ${className}`}
    >
      {pending ? "Saving..." : children}
    </button>
  );
}
