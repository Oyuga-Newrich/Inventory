import { createProduct, deleteProduct, updateProduct } from "@/actions/catalog";
import { ListedField } from "@/components/listed-field";
import { SubmitButton } from "@/components/submit-button";
import { Card, Empty, Field, Flash, PageHeader, inputClass } from "@/components/ui";
import { prisma } from "@/lib/db";
import { CATEGORY_SUGGESTIONS, TRACKING_LABEL } from "@/lib/labels";
import { requireUser } from "@/lib/session";
import { settingValues } from "@/lib/settings";

export default async function ProductsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; ok?: string; edit?: string }>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  const isTechnician = user.role === "TECHNICIAN";
  const catalog = await prisma.product.findMany({
    where: { organizationId: user.organizationId },
    orderBy: { name: "asc" },
  });
  const availableIds = isTechnician ? await availableProductIds(user.organizationId, user.activeVehicleId) : null;
  const products = availableIds ? catalog.filter((product) => availableIds.has(product.id)) : catalog;
  const isAdmin = user.role === "ADMIN";
  const editing = isAdmin ? products.find((product) => product.id === params.edit) : undefined;
  const [categories, units] = await Promise.all([
    settingValues(user.organizationId, "CATEGORY"),
    settingValues(user.organizationId, "UNIT"),
  ]);

  return (
    <div>
      <PageHeader
        title="Products"
        description={
          isTechnician
            ? "Products that are available to you. Stock counts stay with the store."
            : "Serialized gear is one record per device. Bulk items, such as cable, are tracked by quantity."
        }
      />
      <Flash error={params.error} ok={params.ok} />
      <div className={isAdmin ? "grid items-start gap-6 lg:grid-cols-[320px_minmax(0,1fr)]" : "grid gap-6"}>
        {isAdmin ? (
          <Card title="Add product">
            <form action={createProduct} className="grid gap-3">
              <input type="hidden" name="returnTo" value="/products" />
              <Field label="SKU">
                <input name="sku" className={`${inputClass} font-mono`} placeholder="Optional" />
              </Field>
              <Field label="Name">
                <input name="name" required className={inputClass} placeholder="XGS-PON ONT" />
              </Field>
              <ListedField
                label="Category"
                name="category"
                options={categories}
                placeholder="ONT"
                suggestions={CATEGORY_SUGGESTIONS}
              />
              <ListedField label="Unit" name="unit" options={units} defaultValue={units[0] ?? "each"} />
              <Field label="Reorder level">
                <input name="reorderLevel" type="number" min={0} defaultValue={0} className={inputClass} />
              </Field>
              <Field label="Tracking">
                <select name="tracking" className={inputClass} defaultValue="SERIAL">
                  <option value="SERIAL">Serial number</option>
                  <option value="QUANTITY">Quantity</option>
                </select>
              </Field>
              <SubmitButton>Add product</SubmitButton>
            </form>
          </Card>
        ) : null}
        <Card title="Catalog">
          {editing ? (
            <form action={updateProduct} className="mb-6 grid gap-3 border-b border-line pb-6 md:grid-cols-2">
              <input type="hidden" name="returnTo" value="/products" />
              <input type="hidden" name="productId" value={editing.id} />
              <Field label="SKU">
                <input name="sku" defaultValue={editing.sku ?? ""} className={`${inputClass} font-mono`} placeholder="Optional" />
              </Field>
              <Field label="Name">
                <input name="name" defaultValue={editing.name} required className={inputClass} />
              </Field>
              <ListedField label="Category" name="category" options={categories} defaultValue={editing.category} />
              <ListedField label="Unit" name="unit" options={units} defaultValue={editing.unit} />
              <Field label="Reorder level">
                <input name="reorderLevel" type="number" min={0} defaultValue={editing.reorderLevel} className={inputClass} />
              </Field>
              <p className="self-end text-xs text-ink-soft">
                Tracking stays {TRACKING_LABEL[editing.tracking].toLowerCase()}.
              </p>
              <div className="md:col-span-2">
                <SubmitButton>Save product</SubmitButton>
              </div>
            </form>
          ) : null}
          {products.length === 0 ? (
            <Empty>
              {isTechnician && catalog.length > 0
                ? "No products are available right now."
                : "No products yet."}
            </Empty>
          ) : (
            <>
            <ul className="grid gap-3 md:hidden">
              {products.map((product) => (
                <li key={product.id} className="rounded-lg border border-line px-3 py-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-medium">{product.name}</p>
                      {product.sku ? <p className="mt-0.5 font-mono text-xs text-ink-soft">{product.sku}</p> : null}
                    </div>
                    {isAdmin ? (
                      <a href={`/products?edit=${product.id}`} className="shrink-0 text-sm font-medium text-pine">
                        Edit
                      </a>
                    ) : null}
                  </div>
                  <p className="mt-2 text-sm text-ink-soft">
                    {product.category} · {TRACKING_LABEL[product.tracking]}
                    {isTechnician ? "" : ` · reorder ${product.reorderLevel}`}
                  </p>
                  {isAdmin ? <DeleteProductForm productId={product.id} /> : null}
                </li>
              ))}
            </ul>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[36rem] text-left text-sm">
                <thead className="text-xs uppercase tracking-wide text-ink-soft">
                  <tr>
                    <th className="whitespace-nowrap px-3 py-2 font-medium">SKU</th>
                    <th className="whitespace-nowrap px-3 py-2 font-medium">Name</th>
                    <th className="whitespace-nowrap px-3 py-2 font-medium">Category</th>
                    <th className="whitespace-nowrap px-3 py-2 font-medium">Tracking</th>
                    {isTechnician ? null : <th className="whitespace-nowrap px-3 py-2 font-medium">Reorder</th>}
                    {isAdmin ? <th className="whitespace-nowrap px-3 py-2 font-medium">Actions</th> : null}
                  </tr>
                </thead>
                <tbody>
                  {products.map((product) => (
                    <tr key={product.id} className="border-t border-line">
                      <td className="whitespace-nowrap px-3 py-3 font-mono text-xs">{product.sku}</td>
                      <td className="px-3 py-3">{product.name}</td>
                      <td className="px-3 py-3">{product.category}</td>
                      <td className="whitespace-nowrap px-3 py-3">{TRACKING_LABEL[product.tracking]}</td>
                      {isTechnician ? null : <td className="px-3 py-3">{product.reorderLevel}</td>}
                      {isAdmin ? (
                        <td className="px-3 py-3">
                          <div className="flex flex-wrap items-center gap-3">
                            <a href={`/products?edit=${product.id}`} className="font-medium text-pine">
                              Edit
                            </a>
                            <DeleteProductForm productId={product.id} />
                          </div>
                        </td>
                      ) : null}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            </>
          )}
        </Card>
      </div>
    </div>
  );
}

function DeleteProductForm({ productId }: { productId: string }) {
  return (
    <form action={deleteProduct} className="mt-3 flex flex-wrap items-center gap-3 md:mt-0">
      <input type="hidden" name="returnTo" value="/products" />
      <input type="hidden" name="productId" value={productId} />
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="confirm" value="yes" required className="size-4" />
        Delete this product and its stock records
      </label>
      <SubmitButton tone="danger">Delete</SubmitButton>
    </form>
  );
}

async function availableProductIds(organizationId: string, vehicleId: string | null) {
  const [serials, balances] = await Promise.all([
    prisma.serialUnit.findMany({
      where: {
        organizationId,
        OR: [
          { status: "IN_STOCK" },
          { status: "ON_VEHICLE", vehicleId: vehicleId ?? "" },
        ],
      },
      select: { productId: true },
      distinct: ["productId"],
    }),
    prisma.stockBalance.findMany({
      where: {
        organizationId,
        quantity: { gt: 0 },
        OR: [
          { holderType: "WAREHOUSE" },
          { holderType: "VEHICLE", holderId: vehicleId ?? "" },
        ],
      },
      select: { productId: true },
    }),
  ]);
  return new Set([...serials.map((serial) => serial.productId), ...balances.map((balance) => balance.productId)]);
}
