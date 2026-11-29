import type { User } from "@shoplist/api-client";

import { initials, personColor } from "../lib/people";

export interface AvatarProps {
  user: User;
  /** Dodatkowe klasy, np. stan online. */
  className?: string;
  title?: string;
}

/** Kółko z inicjałami w stałym kolorze osoby (ten sam na każdym urządzeniu). */
export function Avatar({ user, className, title }: AvatarProps) {
  return (
    <span
      className={["avatar", className].filter(Boolean).join(" ")}
      style={{ backgroundColor: personColor(user.id) }}
      title={title}
      aria-hidden
    >
      {initials(user.display_name)}
    </span>
  );
}
