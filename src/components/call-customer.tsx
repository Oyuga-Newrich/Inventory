import { callHref } from "@/lib/phone";

export function callPhone(job: { contactPhone: string; customerPhone: string }) {
  return callHref(job.contactPhone) ? job.contactPhone : job.customerPhone;
}

export function CallCustomer({ phone, label }: { phone: string; label?: string }) {
  const href = callHref(phone);
  if (!href) return null;
  return (
    <a href={href} className="inline-flex min-h-11 w-full items-center justify-center rounded-md bg-pine px-4 text-sm font-medium text-white sm:w-auto">
      {label?.trim() || `Call ${phone.trim()}`}
    </a>
  );
}
