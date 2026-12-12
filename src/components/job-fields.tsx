"use client";

import { useState } from "react";
import { Field, inputClass } from "@/components/ui";
import { JOB_KINDS } from "@/lib/jobs";
import { JOB_KIND_LABEL } from "@/lib/labels";
import type { JobKind } from "@prisma/client";

type SiteOption = { id: string; label: string; customerId: string };
type Place = { id: string; label: string };
type Client = { id: string; name: string };

export function JobFields({
  kindDefault,
  placeDefault,
  customerId,
  sites,
  hotspots,
  clients,
}: {
  kindDefault: JobKind;
  placeDefault: string;
  customerId?: string;
  sites: SiteOption[];
  hotspots: Place[];
  clients: Client[];
}) {
  const firstPlace = sites[0] ? `site:${sites[0].id}` : hotspots[0] ? `hotspot:${hotspots[0].id}` : "";
  const [place, setPlace] = useState(placeDefault || firstPlace);
  const site = sites.find((item) => `site:${item.id}` === place);
  const clientName = clients.find((client) => client.id === (site?.customerId ?? customerId))?.name;

  return (
    <>
      <Field label="Type">
        <select name="kind" className={inputClass} defaultValue={kindDefault}>
          {JOB_KINDS.map((item) => (
            <option key={item} value={item}>
              {JOB_KIND_LABEL[item]}
            </option>
          ))}
        </select>
      </Field>
      {firstPlace ? (
        <Field label="Place">
          <select name="place" className={inputClass} required value={place} onChange={(event) => setPlace(event.target.value)}>
            {sites.length > 0 ? (
              <optgroup label="Customer sites">
                {sites.map((item) => (
                  <option key={item.id} value={`site:${item.id}`}>
                    {item.label}
                  </option>
                ))}
              </optgroup>
            ) : null}
            {hotspots.length > 0 ? (
              <optgroup label="Hotspots">
                {hotspots.map((item) => (
                  <option key={item.id} value={`hotspot:${item.id}`}>
                    {item.label}
                  </option>
                ))}
              </optgroup>
            ) : null}
          </select>
        </Field>
      ) : (
        <p className="text-sm text-ink-soft">Add a customer site or a hotspot before scheduling this work.</p>
      )}
      {site ? (
        <Field label="Client">
          <input type="hidden" name="customerId" value={site.customerId} />
          <input readOnly value={clientName ?? "Client"} className={inputClass} />
        </Field>
      ) : (
        <Field label="Client">
          <select name="customerId" className={inputClass} defaultValue={customerId ?? ""}>
            <option value="">No client</option>
            {clients.map((client) => (
              <option key={client.id} value={client.id}>
                {client.name}
              </option>
            ))}
          </select>
        </Field>
      )}
    </>
  );
}
