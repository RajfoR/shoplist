import type { User } from "@shoplist/api-client";
import { presenceRoster } from "@shoplist/core";
import { useEffect, useRef, useState } from "react";

import { Avatar } from "./Avatar";
import { CloseIcon } from "./Icons";

export interface MembersSheetProps {
  members: User[];
  online: User[];
  ownerId: string;
  currentUserId: string;
  /** Tylko dla właściciela: odebranie komuś dostępu. */
  onRemove?: (userId: string) => void;
  onClose: () => void;
}

/** „Osoby na liście”: kto jest członkiem, kto online, a właściciel może kogoś usunąć. */
export function MembersSheet({
  members,
  online,
  ownerId,
  currentUserId,
  onRemove,
  onClose,
}: MembersSheetProps) {
  const [confirming, setConfirming] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const { people, known } = presenceRoster(members, online);
  const canRemove = currentUserId === ownerId && onRemove !== undefined;

  useEffect(() => {
    dialogRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const status = (user: User, isOnline: boolean | null) => {
    const parts = [];
    if (user.id === ownerId) parts.push("właściciel");
    if (known) parts.push(isOnline ? "online" : "offline");
    return parts.join(" · ");
  };

  return (
    <div className="overlay" onClick={onClose}>
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="share"
        role="dialog"
        aria-modal="true"
        aria-labelledby="members-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="share__head">
          <h2 id="members-title">Osoby na liście</h2>
          <button
            type="button"
            className="icon-button"
            onClick={onClose}
            aria-label="Zamknij"
          >
            <CloseIcon />
          </button>
        </div>

        <ul className="people">
          {people.map(({ user, online: isOnline }) => (
            <li key={user.id} className="people__row">
              <Avatar
                user={user}
                className={isOnline ? "avatar--online" : undefined}
              />
              <span className="people__text">
                <span className="people__name">
                  {user.display_name}
                  {user.id === currentUserId && " (ty)"}
                </span>
                <span className="people__status">{status(user, isOnline)}</span>
              </span>
              {canRemove && user.id !== ownerId && (
                <span className="people__actions">
                  {confirming === user.id ? (
                    <>
                      <button
                        type="button"
                        className="text-button text-button--small"
                        onClick={() => setConfirming(null)}
                      >
                        Anuluj
                      </button>
                      <button
                        type="button"
                        className="button button--danger button--small"
                        onClick={() => {
                          setConfirming(null);
                          onRemove(user.id);
                        }}
                      >
                        Usuń
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      className="text-button text-button--small text-button--danger"
                      onClick={() => setConfirming(user.id)}
                      aria-label={`Usuń ${user.display_name} z listy`}
                    >
                      Usuń
                    </button>
                  )}
                </span>
              )}
            </li>
          ))}
        </ul>

        {canRemove && (
          <p className="people__hint">
            Usunięta osoba od razu traci dostęp. Może wrócić tylko przez link
            lub kod QR zaproszenia.
          </p>
        )}
      </div>
    </div>
  );
}
