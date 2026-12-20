import type { User } from "@shoplist/api-client";
import { presenceRoster } from "@shoplist/core";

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
  /** Gdy podane, awatary są przyciskiem otwierającym listę osób. */
  onOpen?: () => void;
}

export function Members({ members, currentUserId, online = [], max = 5, onOpen }: MembersProps) {
  // Kolejność i stan obecności liczy core (to samo w mobilce).
  const { people, known, onlineCount } = presenceRoster(members, online);
  const shown = people.slice(0, max);
  const hidden = people.length - shown.length;
  const label = (u: User) => (u.id === currentUserId ? `${u.display_name} (ty)` : u.display_name);
  const onlineNames = people.filter((p) => p.online).map((p) => label(p.user));

  const Root = onOpen ? "button" : "div";
  return (
    <Root
      className={onOpen ? "members members--button" : "members"}
      {...(onOpen ? { type: "button" as const, onClick: onOpen, "aria-haspopup": "dialog" as const } : {})}
    >
      {known && (
        <span className="members__count">
          Online: {onlineCount}
          {people.length > onlineCount && ` z ${people.length}`}
        </span>
      )}
      <div
        className="members__avatars"
        role="img"
        aria-label={
          known ? `Online: ${onlineNames.join(", ")}` : `Na liście: ${people.map((p) => label(p.user)).join(", ")}`
        }
      >
        {shown.map(({ user, online: isOnline }) => (
          <Avatar
            key={user.id}
            user={user}
            title={label(user)}
            className={isOnline === null ? undefined : isOnline ? "avatar--online" : "avatar--away"}
          />
        ))}
        {hidden > 0 && <span className="avatar avatar--more">+{hidden}</span>}
      </div>
    </Root>
  );
}
