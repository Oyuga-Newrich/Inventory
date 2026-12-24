"use client";

import { logout } from "@/actions/auth";
import { dropPushSubscription } from "@/components/push-toggle";

export function SignOutButton({ className, children }: { className: string; children: React.ReactNode }) {
  return (
    <form
      action={async () => {
        await dropPushSubscription();
        await logout();
      }}
    >
      <button type="submit" className={className}>
        {children}
      </button>
    </form>
  );
}
