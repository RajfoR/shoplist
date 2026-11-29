import type { User } from "@shoplist/api-client";

import { Avatar } from "./Avatar";

export interface MembersProps {
  members: User[];
  currentUserId: string;
  /**
   * Kto ma teraz otwartą listę. Pusta tablica = nie wiemy (brak połączenia),
   * bo gdy jesteśmy połączeni, na liście online jesteśmy przynajmniej my.
   */
  online?: User[];
  max?: number;
}

export function Members({ members, currentUserId, online = [], max = 5 }: MembersProps) {
  const known = online.length > 0;
  const onlineIds = new Set(online.map((u) => u.id));

  // Osoby online na początek. Unia z `online`, bo event o nowym członku
  // może przyjść chwilę po tym, jak ta osoba już otworzyła listę.
  const everyone = [...members, ...online.filter((u) => !members.some((m) => m.id === u.id))];
  const sorted = known
    ? [...everyone.filter((u) => onlineIds.has(u.id)), ...everyone.filter((u) => !onlineIds.has(u.id))]
    : everyone;

  const shown = sorted.slice(0, max);
  const hidden = sorted.length - shown.length;
  const label = (u: User) => (u.id === currentUserId ? `${u.display_name} (ty)` : u.display_name);
  const onlineNames = sorted.filter((u) => onlineIds.has(u.id)).map(label);

  return (
    <div className="members">
      {known && (
        <span className="members__count">
          Online: {onlineIds.size}
          {everyone.length > onlineIds.size && ` z ${everyone.length}`}
        </span>
      )}
      <div
        className="members__avatars"
        role="img"
        aria-label={
          known ? `Online: ${onlineNames.join(", ")}` : `Na liście: ${sorted.map(label).join(", ")}`
        }
      >
        {shown.map((u) => (
          <Avatar
            key={u.id}
            user={u}
            title={label(u)}
            className={known ? (onlineIds.has(u.id) ? "avatar--online" : "avatar--away") : undefined}
          />
        ))}
        {hidden > 0 && <span className="avatar avatar--more">+{hidden}</span>}
      </div>
    </div>
  );
}
