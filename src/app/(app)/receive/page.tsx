import Link from "next/link";
import { ReceiveForm } from "@/components/receive-form";
import { Card, Flash, PageHeader } from "@/components/ui";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/session";

export default async function ReceivePage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; ok?: string }>;
}) {
  const user = await requireRole(["ADMIN", "STOREKEEPER"]);
  const params = await searchParams;
  const [products, warehouses] = await Promise.all([
    prisma.product.findMany({
      where: { organizationId: user.organizationId },
      orderBy: { name: "asc" },
    }),
    prisma.warehouse.findMany({
      where: { organizationId: user.organizationId },
      orderBy: { name: "asc" },
    }),
  ]);

  return (
    <div>
      <PageHeader
        title="Receive"
        description="Scan a serial or MAC barcode with a scanner or the phone camera, or type it and press Enter. A MAC is saved as AA:BB:CC:DD:EE:FF. Bulk items are received by quantity."
      />
      <Flash error={params.error} ok={params.ok} />
      <Card>
        {products.length === 0 || warehouses.length === 0 ? (
          <p className="text-sm text-ink-soft">
            Add a product before receiving stock.{" "}
            {user.role === "ADMIN" ? (
              <Link href="/products" className="font-medium text-pine">
                Go to products
              </Link>
            ) : (
              "Ask an admin to add the catalog first."
            )}
          </p>
        ) : (
          <ReceiveForm
            products={products.map((product) => ({
              id: product.id,
              sku: product.sku,
              name: product.name,
              tracking: product.tracking,
              unit: product.unit,
            }))}
            warehouses={warehouses.map((warehouse) => ({ id: warehouse.id, name: warehouse.name }))}
          />
        )}
      </Card>
    </div>
  );
}
