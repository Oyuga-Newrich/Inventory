import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { RETURN_PATHS, systemPath } from "@/lib/form";
import { AppError } from "@/lib/errors";

export async function runAction(returnTo: string, work: () => Promise<string>, query?: URLSearchParams) {
  const path = RETURN_PATHS.has(returnTo) ? returnTo : systemPath(returnTo) ?? "/dashboard";
  const go = (key: "ok" | "error", message: string) => {
    const params = new URLSearchParams(query);
    params.set(key, message);
    redirect(`${path}?${params.toString()}`);
  };
  try {
    const message = await work();
    for (const page of RETURN_PATHS) revalidatePath(page);
    if (systemPath(path) && path !== "/system") revalidatePath(path);
    go("ok", message);
  } catch (error) {
    if (error instanceof AppError) {
      go("error", error.message);
    }
    throw error;
  }
}
