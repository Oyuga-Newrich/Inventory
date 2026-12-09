import Link from "next/link";
import { login } from "@/actions/auth";
import { Mark, Wordmark } from "@/components/logo";
import { SubmitButton } from "@/components/submit-button";
import { Field, Flash, inputClass } from "@/components/ui";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; ok?: string }>;
}) {
  const params = await searchParams;
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <section className="hidden flex-col justify-between bg-sidebar px-10 py-12 text-white lg:flex">
        <div className="flex items-center gap-3">
          <Mark size={64} />
          <div>
            <p className="text-lg leading-none">
              <Wordmark tone="light" />
            </p>
          </div>
        </div>
        <div>
          <h1 className="max-w-md font-display text-5xl font-semibold leading-none tracking-tight">
            Equipment from the warehouse to the customer site.
          </h1>
          <p className="mt-4 max-w-md text-sm leading-6 text-white/70">
            Each company gets its own stock, vehicles, and customers. Load gear onto a car, move it if
            that car breaks down, and record where it was used.
          </p>
        </div>
        <p className="text-sm text-white/50">Built for ISP field inventory.</p>
      </section>
      <section className="flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-sm">
          <div className="mb-6 flex items-center gap-2.5 lg:hidden">
            <Mark size={48} />
            <div>
              <p className="text-lg leading-none">
                <Wordmark />
              </p>
            </div>
          </div>
          <h2 className="text-2xl font-semibold">Sign in</h2>
          <p className="mt-1 text-sm text-ink-soft">Use the account your company admin created.</p>
          <Flash error={params.error} ok={params.ok} />
          <form action={login} className="mt-6 grid gap-4">
            <Field label="Email">
              <input name="email" type="email" autoComplete="email" required className={inputClass} />
            </Field>
            <Field label="Password">
              <input
                name="password"
                type="password"
                autoComplete="current-password"
                required
                className={inputClass}
              />
            </Field>
            <SubmitButton>Sign in</SubmitButton>
          </form>
          <div className="mt-6 rounded-lg border border-line bg-card p-4 text-sm">
            <p className="font-medium">Demo company</p>
            <p className="mt-1 text-ink-soft">Demo Fiber Co is ready to sign in.</p>
            <p className="mt-2 font-mono text-xs">admin@demo.local</p>
            <p className="font-mono text-xs">DemoAdmin123!</p>
          </div>
          <p className="mt-6 text-sm text-ink-soft">
            New company?{" "}
            <Link href="/signup" className="font-medium text-pine">
              Create a workspace
            </Link>
          </p>
        </div>
      </section>
    </div>
  );
}
