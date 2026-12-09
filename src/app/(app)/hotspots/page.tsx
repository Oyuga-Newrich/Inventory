import Link from "next/link";
import { createHotspot } from "@/actions/catalog";
import { retrieveAction } from "@/actions/stock";
import { SubmitButton } from "@/components/submit-button";
import { Card, Empty, Field, Flash, PageHeader, inputClass } from "@/components/ui";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";

export default async function HotspotsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; ok?: string; q?: string }>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  const organizationId = user.organizationId;
  const q = (params.q ?? "").trim().slice(0, 80);
  const isTechnician = user.role === "TECHNICIAN";

  const [hotspots, vehicles] = await Promise.all([
    prisma.hotspot.findMany({
      where: {
        organizationId,
        ...(q
          ? {
              OR: [{ name: { contains: q } }, { address: { contains: q } }, { serials: { some: { serialNumber: { contains: q } } } }],
            }
          : {}),
      },
      orderBy: { name: "asc" },
      include: {
        serials: {
          where: { status: "HOTSPOT" },
          include: { product: true },
          orderBy: { serialNumber: "asc" },
        },
      },
    }),
    prisma.vehicle.findMany({ where: { organizationId }, orderBy: { name: "asc" } }),
  ]);

  const myVehicle = isTechnician ? vehicles.find((vehicle) => vehicle.id === user.activeVehicleId) : null;

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Hotspots"
        description="Equipment installed where there is no customer, such as a hotspot. Retrieve it onto a car when it comes down."
      />
      <Flash error={params.error} ok={params.ok} />
      <Card title="Add hotspot">
        <form action={createHotspot} className="grid gap-3 md:grid-cols-3 md:items-end">
          <input type="hidden" name="returnTo" value="/hotspots" />
          <Field label="Name">
            <input name="name" required className={inputClass} placeholder="Market tower" />
          </Field>
          <Field label="Place">
            <input name="address" className={inputClass} placeholder="Where it is" />
          </Field>
          <SubmitButton>Add hotspot</SubmitButton>
        </form>
      </Card>
      <Card title="Find a hotspot">
        <form method="get" action="/hotspots" className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
          <Field label="Search">
            <input name="q" defaultValue={q} className={inputClass} placeholder="Name, place, or serial" autoComplete="off" />
          </Field>
          <div className="flex gap-2">
            <button
              type="submit"
              className="inline-flex min-h-11 items-center justify-center rounded-md bg-pine px-4 py-2.5 text-base font-medium text-white hover:bg-pine-dark md:min-h-0 md:py-2 md:text-sm"
            >
              Apply
            </button>
            {q ? (
              <Link
                href="/hotspots"
                className="inline-flex min-h-11 items-center justify-center rounded-md border border-line bg-white px-4 py-2.5 text-base font-medium text-ink md:min-h-0 md:py-2 md:text-sm"
              >
                Clear
              </Link>
            ) : null}
          </div>
        </form>
      </Card>
      {hotspots.length === 0 ? (
        <Empty>{q ? "No hotspots match this search." : "No hotspots yet."}</Empty>
      ) : (
        hotspots.map((hotspot) => (
          <Card key={hotspot.id} title={hotspot.name}>
            <p className="text-sm text-ink-soft">{hotspot.address || "No place noted"}</p>
            {hotspot.serials.length === 0 ? (
              <p className="mt-3 text-sm text-ink-soft">
                Nothing is installed here.{" "}
                <Link href="/vehicles" className="font-medium text-pine">
                  Record it from the car
                </Link>
                .
              </p>
            ) : (
              <form action={retrieveAction} className="mt-4 grid gap-3">
                <input type="hidden" name="returnTo" value="/hotspots" />
                {hotspot.serials.map((serial) => (
                  <label key={serial.id} className="flex items-center gap-2 text-sm">
                    <input type="checkbox" name="serialId" value={serial.id} className="size-4" />
                    <span className="font-mono text-xs">{serial.serialNumber}</span>
                    <span>{serial.product.name}</span>
                  </label>
                ))}
                {isTechnician ? (
                  myVehicle ? (
                    <p className="text-sm text-ink-soft">Retrieved units go onto {myVehicle.name} · {myVehicle.plate}.</p>
                  ) : (
                    <p className="text-sm text-ink-soft">Choose the car you are in before retrieving equipment.</p>
                  )
                ) : vehicles.length === 0 ? (
                  <p className="text-sm text-ink-soft">Add a vehicle before retrieving equipment onto a car.</p>
                ) : (
                  <Field label="Car">
                    <select name="vehicleId" className={inputClass} defaultValue={vehicles[0]?.id}>
                      {vehicles.map((vehicle) => (
                        <option key={vehicle.id} value={vehicle.id}>
                          {vehicle.name} · {vehicle.plate}
                        </option>
                      ))}
                    </select>
                  </Field>
                )}
                <Field label="Note">
                  <input name="note" className={inputClass} placeholder="Why it came down" />
                </Field>
                <div>
                  <SubmitButton tone="ghost" disabled={isTechnician && !myVehicle}>
                    Retrieve to car
                  </SubmitButton>
                </div>
              </form>
            )}
          </Card>
        ))
      )}
    </div>
  );
}
