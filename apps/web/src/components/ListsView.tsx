import type { ListSummary } from "@shoplist/api-client";
import { EmptyArt } from "./EmptyArt";
import { plural, relativeTime } from "@shoplist/core";
import { useState, type FormEvent } from "react";

import { Link, paths } from "../lib/router";
import { ChevronIcon } from "./Icons";
import { ListsSkeleton } from "./Skeleton";

export interface ListsViewProps {
  userName: string;
  /** Gość: pokazujemy zachętę do zapisania konta i ostrzegamy przy wylogowaniu. */
  isGuest?: boolean;
  /** Login konta (null u gościa). */
  username?: string | null;
  onSaveAccount?: () => void;
  lists: ListSummary[];
  loading: boolean;
  error?: string | null;
  creating?: boolean;
  onCreate: (name: string) => void;
  onLogout: () => void;
  onRetry?: () => void;
  /** Do testów i Storybooka: stała „teraz”. */
  now?: Date;
}

export function ListsView(props: ListsViewProps) {
  const { userName, lists, loading, error, creating, onCreate, onLogout, onRetry, now = new Date() } = props;
  const { isGuest = false, username = null, onSaveAccount } = props;

  const logout = () => {
    // Gość nie ma hasła: po wylogowaniu nie wróci już do tego profilu ani jego list.
    if (
      isGuest &&
      !window.confirm("Jesteś gościem. Po wylogowaniu stracisz dostęp do swoich list. Wylogować mimo to?")
    ) {
      return;
    }
    onLogout();
  };
  const [name, setName] = useState("");

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onCreate(name.trim());
    setName("");
  };

  return (
    <main className="page">
      <header className="topbar">
        <span className="topbar__who">
          Cześć, {userName}
          {username && <span className="topbar__login"> · @{username}</span>}
        </span>
        <button type="button" className="text-button" onClick={logout}>
          Wyloguj
        </button>
      </header>

      <h1 className="page__title">Twoje listy</h1>

      {isGuest && onSaveAccount && (
        <div className="guest-banner">
          <p>
            <strong>Jesteś gościem.</strong> Zapisz konto, żeby wejść na swoje listy z innego telefonu.
          </p>
          <button type="button" className="button button--secondary button--small" onClick={onSaveAccount}>
            Zapisz konto
          </button>
        </div>
      )}

      <form className="new-list" onSubmit={submit}>
        <input
          className="field"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Nowa lista, np. Biedronka"
          aria-label="Nazwa nowej listy"
          maxLength={80}
        />
        <button type="submit" className="button" disabled={creating || !name.trim()}>
          Utwórz
        </button>
      </form>

      {error ? (
        <div className="notice" role="alert">
          <p>{error}</p>
          {onRetry && (
            <button type="button" className="button button--secondary" onClick={onRetry}>
              Spróbuj ponownie
            </button>
          )}
        </div>
      ) : loading && lists.length === 0 ? (
        <ListsSkeleton />
      ) : lists.length === 0 ? (
        <div className="empty-card">
          <EmptyArt kind="lists" />
          <p className="empty-card__title">Nie masz jeszcze żadnej listy</p>
          <p className="muted">Utwórz pierwszą powyżej albo otwórz link czy kod QR, który dostałeś od znajomego.</p>
        </div>
      ) : (
        <ul className="lists">
          {lists.map((list) => (
            <li key={list.id}>
              <Link className="lists__row" to={paths.list(list.id)}>
                <span className="lists__icon" aria-hidden>
                  {list.name.trim().charAt(0).toUpperCase() || "?"}
                </span>
                <span className="lists__text">
                  <span className="lists__name">{list.name}</span>
                  <span className="lists__meta">{listMeta(list, now)}</span>
                  {list.item_count > 0 && (
                    <span className="lists__progress" aria-hidden>
                      <span style={{ width: `${(list.checked_count / list.item_count) * 100}%` }} />
                    </span>
                  )}
                </span>
                <span className="lists__chevron">
                  <ChevronIcon />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}

/** „2/5 kupione · 3 osoby · 5 min temu”: stan listy bez wchodzenia do niej. */
function listMeta(list: ListSummary, now: Date): string {
  const parts = [list.item_count === 0 ? "pusta" : `${list.checked_count}/${list.item_count} kupione`];
  if (list.member_count > 1) parts.push(`${list.member_count} ${plural(list.member_count, "osoba", "osoby", "osób")}`);
  parts.push(relativeTime(list.updated_at, now));
  return parts.join(" · ");
}
