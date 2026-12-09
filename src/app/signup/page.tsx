import Link from "next/link";
import { signup } from "@/actions/auth";
import { Mark, Wordmark } from "@/components/logo";
import { SubmitButton } from "@/components/submit-button";
import { Field, Flash, inputClass } from "@/components/ui";

export default async function SignupPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const params = await searchParams;
  return (
    <div className="flex min-h-screen items-center justify-center px-6 py-12">
      <div className="w-full max-w-md">
        <div className="flex items-center gap-2.5">
          <Mark size={48} />
          <div>
            <p className="leading-none">
              <Wordmark />
            </p>
          </div>
        </div>
        <h1 className="mt-2 text-2xl font-semibold">Create your company</h1>
        <p className="mt-1 text-sm text-ink-soft">
          You become the admin. A main warehouse is created with the company.
        </p>
        <div className="mt-4">
          <Flash error={params.error} />
        </div>
        <form action={signup} className="mt-2 grid gap-4">
          <Field label="Company name">
            <input name="company" required className={inputClass} placeholder="Northline Fiber" />
          </Field>
          <Field label="Your name">
            <input name="name" required autoComplete="name" className={inputClass} />
          </Field>
          <Field label="Email">
            <input name="email" type="email" required autoComplete="email" className={inputClass} />
          </Field>
          <Field label="Password">
            <input
              name="password"
              type="password"
              required
              autoComplete="new-password"
              minLength={8}
              className={inputClass}
            />
          </Field>
          <SubmitButton>Create company</SubmitButton>
        </form>
        <p className="mt-6 text-sm text-ink-soft">
          Already have an account?{" "}
          <Link href="/login" className="font-medium text-pine">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
