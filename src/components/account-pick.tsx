"use client";

import { useEffect, useState } from "react";

export type PickCustomer = { id: string; name: string; accountNumber: string; location: string };
export type PickHost = { id: string; name: string; hostName: string; phone: string; location: string };

type Match = {
  key: string;
  kind: "customer" | "hotspot";
  id: string;
  primary: string;
  secondary: string;
  picked: string;
};

export function AccountPick({
  customers,
  hosts = [],
  customerId,
  hotspotId = "",
  onChange,
  className,
}: {
  customers: PickCustomer[];
  hosts?: PickHost[];
  customerId: string;
  hotspotId?: string;
  onChange: (next: { customerId: string; hotspotId: string }) => void;
  className: string;
}) {
  const picked = pickedLabel(customers, hosts, customerId, hotspotId);
  const [query, setQuery] = useState(picked);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    setQuery(picked);
  }, [picked]);

  const needle = query.trim().toLowerCase();
  const matches = needle ? findMatches(customers, hosts, needle) : [];

  function select(match: Match) {
    onChange(match.kind === "customer" ? { customerId: match.id, hotspotId: "" } : { customerId: "", hotspotId: match.id });
    setQuery(match.picked);
    setOpen(false);
  }

  function commit(next: string) {
    const text = next.trim().toLowerCase();
    if (!text) {
      onChange({ customerId: "", hotspotId: "" });
      setQuery("");
      return;
    }
    const found = findMatches(customers, hosts, text);
    const exactAccount = customers.find((customer) => customer.accountNumber.toLowerCase() === text);
    const exactName = customers.filter((customer) => customer.name.trim().toLowerCase() === text);
    const exactHost = hosts.filter((host) => {
      const person = host.hostName.trim().toLowerCase();
      const place = host.name.trim().toLowerCase();
      return person === text || place === text;
    });
    if (exactAccount) {
      select(customerMatch(exactAccount));
      return;
    }
    if (exactName.length === 1) {
      select(customerMatch(exactName[0]));
      return;
    }
    if (exactName.length === 0 && exactHost.length === 1) {
      select(hostMatch(exactHost[0]));
      return;
    }
    if (found.length === 1) {
      select(found[0]);
      return;
    }
    setQuery(picked);
  }

  return (
    <div>
      <input type="hidden" name="customerId" value={customerId} />
      <input type="hidden" name="hotspotId" value={hotspotId} />
      <input
        value={query}
        placeholder="Name or account"
        className={className}
        aria-label="Customer"
        autoComplete="off"
        onFocus={() => setOpen(true)}
        onChange={(event) => {
          const next = event.target.value;
          setQuery(next);
          setOpen(true);
          if (!next.trim()) onChange({ customerId: "", hotspotId: "" });
        }}
        onBlur={() => {
          setOpen(false);
          commit(query);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter" && matches[0]) {
            event.preventDefault();
            select(matches[0]);
          }
        }}
      />
      {open && needle ? (
        <ul className="mt-1 max-h-40 overflow-y-auto rounded-md border border-line bg-card">
          {matches.length === 0 ? (
            <li className="px-3 py-2 text-sm text-ink-soft">No matching customer</li>
          ) : (
            matches.map((match) => (
              <li key={match.key}>
                <button
                  type="button"
                  className="w-full px-3 py-2 text-left text-sm hover:bg-paper"
                  onMouseDown={(event) => {
                    event.preventDefault();
                    select(match);
                  }}
                >
                  <span>{match.primary}</span>
                  {match.secondary ? (
                    <span className={match.kind === "customer" ? "font-mono text-ink-soft" : "text-ink-soft"}> · {match.secondary}</span>
                  ) : null}
                </button>
              </li>
            ))
          )}
        </ul>
      ) : null}
    </div>
  );
}

function pickedLabel(customers: PickCustomer[], hosts: PickHost[], customerId: string, hotspotId: string) {
  const customer = customers.find((item) => item.id === customerId);
  if (customer) return customer.accountNumber;
  const host = hosts.find((item) => item.id === hotspotId);
  if (host) return host.hostName.trim() || host.name;
  return "";
}

function findMatches(customers: PickCustomer[], hosts: PickHost[], needle: string) {
  const people = customers.filter((customer) => `${customer.name} ${customer.accountNumber}`.toLowerCase().includes(needle)).map(customerMatch);
  const places = hosts
    .filter((host) => `${host.hostName} ${host.name} ${host.phone}`.toLowerCase().includes(needle))
    .map(hostMatch);
  return [...people, ...places].slice(0, 8);
}

function customerMatch(customer: PickCustomer): Match {
  const name = customer.name.trim();
  const account = customer.accountNumber.trim();
  return {
    key: `customer:${customer.id}`,
    kind: "customer",
    id: customer.id,
    primary: name || account,
    secondary: name && account && name.toLowerCase() !== account.toLowerCase() ? account : "",
    picked: account || name,
  };
}

function hostMatch(host: PickHost): Match {
  const person = host.hostName.trim();
  const place = host.name.trim();
  return {
    key: `hotspot:${host.id}`,
    kind: "hotspot",
    id: host.id,
    primary: person || place,
    secondary: person && place && person.toLowerCase() !== place.toLowerCase() ? place : "",
    picked: person || place,
  };
}
