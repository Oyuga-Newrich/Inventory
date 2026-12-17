"use client";

import { useState } from "react";
import { ChoiceField } from "@/components/choice-field";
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
        <ChoiceField name="kind" label="Type" defaultValue={kindDefault} options={JOB_KINDS.map((item) => ({ value: item, label: JOB_KIND_LABEL[item] }))} />
      </Field>
      {firstPlace ? (
        <Field label="Place">
          <ChoiceField
            name="place"
            label="Place"
            value={place}
            onChange={setPlace}
            options={[
              ...sites.map((item) => ({ value: `site:${item.id}`, label: item.label })),
              ...hotspots.map((item) => ({ value: `hotspot:${item.id}`, label: item.label })),
            ]}
          />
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
          <ChoiceField
            name="customerId"
            label="Client"
            defaultValue={customerId ?? ""}
            options={[{ value: "", label: "No client" }, ...clients.map((client) => ({ value: client.id, label: client.name }))]}
          />
        </Field>
      )}
    </>
  );
}
