/** Short name on the day page and beside a car. A nickname wins; otherwise the first word of the full name. */
export function displayNickname(person: { name: string; nickname?: string | null }) {
  const nick = person.nickname?.trim();
  if (nick) return nick;
  const first = person.name.trim().split(/\s+/)[0];
  return first || person.name;
}
