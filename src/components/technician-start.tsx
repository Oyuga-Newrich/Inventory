"use client";

import { useState } from "react";
import { startDay } from "@/actions/catalog";
import { SubmitButton } from "@/components/submit-button";
import { CREW_LIMIT } from "@/lib/crew-size";
import { displayNickname } from "@/lib/names";

type Car = {
  id: string;
  name: string;
  plate: string;
  aboard: string;
  crew: { id: string; name: string; nickname?: string | null }[];
};

type Person = {
  id: string;
  name: string;
  vehicleId: string | null;
  vehicleLabel: string;
};

export function TechnicianStart({
  vehicles,
  people,
  selfId,
}: {
  vehicles: Car[];
  people: Person[];
  selfId: string;
}) {
  const [carId, setCarId] = useState<string | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const car = vehicles.find((item) => item.id === carId) ?? null;

  if (!car) {
    return (
      <div>
        <p className="text-sm text-ink-soft">Start your day</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">Which car are you using today?</h1>
        <p className="mt-1 text-sm text-ink-soft">Pick your car. You choose your crew next.</p>
        {vehicles.length === 0 ? (
          <p className="mt-6 text-sm text-ink-soft">No cars have been added yet. Ask an admin to add one.</p>
        ) : (
          <ul className="mt-5 grid gap-3">
            {vehicles.map((item) => {
              const others = item.crew.filter((person) => person.id !== selfId);
              const youIn = item.crew.some((person) => person.id === selfId);
              const blocked = !youIn && others.length >= CREW_LIMIT;
              const seats = `${item.crew.length} of ${CREW_LIMIT} in car`;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    disabled={blocked}
                    onClick={() => {
                      setPicked([]);
                      setCarId(item.id);
                    }}
                    className="w-full rounded-xl border border-line bg-card px-4 py-3 text-left disabled:opacity-50"
                  >
                    <span className="flex items-start justify-between gap-3">
                      <span>
                        <span className="block font-medium">
                          {item.name} · {item.plate}
                        </span>
                        <span className="mt-1 block text-sm text-ink-soft">
                          {item.crew.length === 0
                            ? "Nobody in it yet"
                            : item.crew.map((person) => displayNickname(person)).join(", ")}
                          {" · "}
                          {item.aboard}
                        </span>
                      </span>
                      <span className="shrink-0 rounded-full bg-pine/15 px-2 py-1 text-xs font-medium text-pine">{seats}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    );
  }

  const already = car.crew.filter((person) => person.id !== selfId);
  const youIn = car.crew.some((person) => person.id === selfId);
  const room = youIn ? Math.max(0, CREW_LIMIT - car.crew.length) : Math.max(0, CREW_LIMIT - already.length - 1);
  const choices = people.filter((person) => person.id !== selfId && !already.some((member) => member.id === person.id));

  function toggle(id: string) {
    setPicked((current) => {
      if (current.includes(id)) return current.filter((item) => item !== id);
      if (current.length >= room) return current;
      return [...current, id];
    });
  }

  return (
    <div>
      <button type="button" onClick={() => setCarId(null)} className="text-sm font-medium text-pine">
        ‹ Your crew
      </button>
      <h1 className="mt-3 text-2xl font-semibold tracking-tight">Who is with you?</h1>
      <p className="mt-1 text-sm text-ink-soft">
        {car.plate}
        {room === 0 ? " is full apart from you." : ` · you can add up to ${room} more.`} Pick the technicians riding with you today.
      </p>
      {already.length > 0 ? (
        <section className="mt-5 rounded-xl border border-line bg-card p-4">
          <h2 className="text-sm font-semibold">Already in this car</h2>
          <ul className="mt-2 grid gap-1 text-sm">
            {already.map((person) => (
              <li key={person.id}>{person.name}</li>
            ))}
          </ul>
        </section>
      ) : null}
      <ul className="mt-3 grid gap-3">
        {choices.map((person) => {
          const on = picked.includes(person.id);
          const disabled = !on && picked.length >= room;
          return (
            <li key={person.id}>
              <label className={`flex items-start gap-3 rounded-xl border border-line bg-card px-4 py-3 ${disabled ? "opacity-50" : ""}`}>
                <input
                  type="checkbox"
                  checked={on}
                  disabled={disabled}
                  onChange={() => toggle(person.id)}
                  className="mt-1 size-4"
                />
                <span>
                  <span className="block font-medium">{person.name}</span>
                  <span className="block text-sm text-ink-soft">
                    {person.vehicleLabel ? `In ${person.vehicleLabel}` : "Not in a car yet"}
                  </span>
                </span>
              </label>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-sm text-ink-soft">
        {picked.length} of {room} selected
      </p>
      <form action={startDay} className="mt-3">
        <input type="hidden" name="vehicleId" value={car.id} />
        {picked.map((id) => (
          <input key={id} type="hidden" name="crewId" value={id} />
        ))}
        <SubmitButton className="w-full">Start day in {car.plate}</SubmitButton>
      </form>
    </div>
  );
}
