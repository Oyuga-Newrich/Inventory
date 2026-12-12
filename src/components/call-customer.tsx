import { callHref } from "@/lib/phone";

export function CallCustomer({ phone }: { phone: string }) {
  const href = callHref(phone);
  if (!href) return null;
  return (
    <a href={href} className="inline-flex min-h-11 w-full items-center justify-center rounded-md bg-pine px-4 text-sm font-medium text-white sm:w-auto">
      Call {phone.trim()}
    </a>
  );
}
