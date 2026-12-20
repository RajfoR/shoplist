import type { Category, Item, ItemUpdate, ListDetail, User } from "@shoplist/api-client";
import { CategoryDot } from "./CategoryDot";
import { EmptyArt } from "./EmptyArt";
import { groupByCategory, type ConnectionStatus, type Notice } from "@shoplist/core";
import { useState, type FormEvent } from "react";

import { Link, paths } from "../lib/router";
import { AddItemForm } from "./AddItemForm";
import { ConnectionBadge } from "./ConnectionBadge";
import { BackIcon, ShareIcon } from "./Icons";
import { ItemRow } from "./ItemRow";
import { LiveToasts } from "./LiveToasts";
import { Members } from "./Members";
import { MembersSheet } from "./MembersSheet";
import { ShareSheet } from "./ShareSheet";
import { Toast } from "./Toast";

export interface ListViewProps {
  list: ListDetail;
  currentUserId: string;
  connection: ConnectionStatus;
  shareUrl: string;
  /** Kto ma teraz otwartą listę. */
  online?: User[];
  /** Co zrobili inni (toasty na górze ekranu). */
  notices?: Notice[];
  onDismissNotice?: (id: number) => void;
  error?: string | null;
  onDismissError?: () => void;
  onAdd: (name: string, quantity: string | null, category: Category, photo?: File) => void;
  onToggle: (id: string) => void;
  onUpdate: (id: string, patch: ItemUpdate) => void;
  onDelete: (id: string) => void;
  onRename: (name: string) => void;
  onDeleteList: () => void;
  /** Klucz zdjęcia → adres obrazka. Bez tej funkcji zdjęcia są ukryte. */
  photoUrl?: (key: string) => string;
  onPhoto?: (id: string, file: File) => void;
  onRemovePhoto?: (id: string) => void;
  onClearChecked?: () => void;
  /** Id produktów, do których właśnie wysyłamy zdjęcie. */
  uploading?: string[];
  /** Storybook: od razu otwarty arkusz udostępniania. */
  initialShareOpen?: boolean;
  /** Dla Storybooka: arkusz osób otwarty od razu. */
  initialMembersOpen?: boolean;
  /** Właściciel odbiera komuś dostęp. */
  onRemoveMember?: (userId: string) => void;
}

// Stała funkcja zamiast `() => {}` w destrukturyzacji: nowa funkcja przy każdym
// renderze restartowałaby timery toastów (są w zależnościach useEffect).
const noop = () => {};

export function ListView(props: ListViewProps) {
  const { list, currentUserId, connection, shareUrl, error, onDismissError } = props;
  const { online = [], notices = [], onDismissNotice = noop } = props;
  const [shareOpen, setShareOpen] = useState(props.initialShareOpen ?? false);
  const [membersOpen, setMembersOpen] = useState(props.initialMembersOpen ?? false);

  // Do kupienia na górze, pogrupowane według alejek w sklepie. Kupione zjeżdżają niżej.
  const toBuy = groupByCategory(list.items.filter((i) => !i.checked));
  const inCart = list.items.filter((i) => i.checked);
  const isOwner = list.owner_id === currentUserId;
  // „Kto dodał” ma sens tylko na wspólnej liście, i tylko przy produktach innych osób:
  // własne kółko przy każdym produkcie byłoby szumem.
  const members = new Map(list.members.map((m) => [m.id, m]));
  const showAuthors = list.members.length > 1;
  const row = (item: Item) => (
    <ItemRow
      key={item.id}
      item={item}
      onToggle={props.onToggle}
      onUpdate={props.onUpdate}
      onDelete={props.onDelete}
      author={
        showAuthors && item.created_by && item.created_by !== currentUserId ? members.get(item.created_by) : undefined
      }
      photoSrc={item.photo && props.photoUrl ? props.photoUrl(item.photo) : null}
      onPhoto={props.onPhoto}
      onRemovePhoto={props.onRemovePhoto}
      uploading={props.uploading?.includes(item.id)}
    />
  );

  const clearChecked = () => {
    const n = inCart.length;
    if (window.confirm(`Usunąć ${n} ${n === 1 ? "kupiony produkt" : "kupione produkty"} z listy u wszystkich?`)) {
      props.onClearChecked?.();
    }
  };

  return (
    <main className="page page--list">
      <header className="topbar">
        <Link className="back-link" to={paths.lists()}>
          <BackIcon />
          Twoje listy
        </Link>
        <button type="button" className="button button--secondary button--small" onClick={() => setShareOpen(true)}>
          <ShareIcon />
          Zaproś
        </button>
      </header>

      <ListTitle name={list.name} onRename={props.onRename} />

      <div className="list-meta">
        <ConnectionBadge status={connection} />
        <Members
          members={list.members}
          currentUserId={currentUserId}
          online={online}
          onOpen={() => setMembersOpen(true)}
        />
      </div>

      {list.items.length > 0 && <Progress done={inCart.length} total={list.items.length} />}

      <section className="sheet" aria-label="Produkty">
        {list.items.length === 0 ? (
          <div className="sheet__empty sheet__empty--big">
            <EmptyArt kind="empty" />
            <p>
              <strong>Lista jest pusta.</strong>
              <br />
              Wpisz pierwszą rzecz w polu na dole ekranu albo wyślij link znajomym.
            </p>
          </div>
        ) : (
          <>
            {toBuy.length > 0 ? (
              toBuy.map(({ category, items }) => (
                <section key={category.id} aria-label={category.label}>
                  <h2 className="sheet__section sheet__section--category">
                    <CategoryDot color={category.color} />
                    {category.label}
                  </h2>
                  <ul className="items">{items.map(row)}</ul>
                </section>
              ))
            ) : (
              <div className="sheet__empty sheet__empty--big">
                <EmptyArt kind="done" />
                <p>
                  <strong>Wszystko kupione!</strong>
                  <br />
                  Możesz wyczyścić koszyk albo dopisać coś jeszcze.
                </p>
              </div>
            )}
            {inCart.length > 0 && (
              <>
                <div className="sheet__section-row">
                  <h2 className="sheet__section">W koszyku: {inCart.length}</h2>
                  {props.onClearChecked && (
                    <button type="button" className="text-button text-button--small" onClick={clearChecked}>
                      Wyczyść kupione
                    </button>
                  )}
                </div>
                <ul className="items">{inCart.map(row)}</ul>
              </>
            )}
          </>
        )}
      </section>

      {isOwner && (
        <button
          type="button"
          className="text-button delete-list"
          onClick={() => {
            if (window.confirm(`Usunąć listę „${list.name}” u wszystkich osób?`)) props.onDeleteList();
          }}
        >
          Usuń listę
        </button>
      )}

      <div className="dock">
        {error && <Toast message={error} onDismiss={() => onDismissError?.()} />}
        {/* Bez photoUrl zdjęcia są wyłączone (np. w części stories), więc nie ma też aparatu. */}
        <AddItemForm onAdd={props.onAdd} allowPhoto={Boolean(props.photoUrl)} />
      </div>

      <LiveToasts notices={notices} onDismiss={onDismissNotice} />

      {membersOpen && (
        <MembersSheet
          members={list.members}
          online={online}
          ownerId={list.owner_id}
          currentUserId={currentUserId}
          onRemove={props.onRemoveMember}
          onClose={() => setMembersOpen(false)}
        />
      )}
      {shareOpen && <ShareSheet listName={list.name} url={shareUrl} onClose={() => setShareOpen(false)} />}
    </main>
  );
}

function ListTitle({ name, onRename }: { name: string; onRename: (name: string) => void }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(name);

  if (!editing) {
    return (
      <h1 className="page__title">
        <button
          type="button"
          className="title-button"
          onClick={() => {
            setDraft(name);
            setEditing(true);
          }}
          aria-label={`Zmień nazwę listy: ${name}`}
        >
          {name}
        </button>
      </h1>
    );
  }

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (trimmed && trimmed !== name) onRename(trimmed);
    setEditing(false);
  };

  return (
    <form className="title-form" onSubmit={submit} onKeyDown={(e) => e.key === "Escape" && setEditing(false)}>
      <input
        className="field title-form__input"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        maxLength={80}
        aria-label="Nazwa listy"
        autoFocus
      />
      <button type="submit" className="button button--small">
        Zapisz
      </button>
    </form>
  );
}

/** Pasek postępu zakupów: „3 z 5 kupione”. */
function Progress({ done, total }: { done: number; total: number }) {
  return (
    <div className="progress">
      <div
        className="progress__bar"
        role="progressbar"
        aria-label="Postęp zakupów"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={done}
      >
        <span style={{ width: `${(done / total) * 100}%` }} />
      </div>
      <span className="progress__text">
        {done} z {total} kupione
      </span>
    </div>
  );
}
