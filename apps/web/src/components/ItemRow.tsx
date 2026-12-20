import type { Item, ItemUpdate, User } from "@shoplist/api-client";
import { useId, useState, type FormEvent } from "react";

import { Avatar } from "./Avatar";
import { CategorySelect } from "./CategorySelect";
import { CameraIcon, PencilIcon, TrashIcon } from "./Icons";
import { PhotoViewer } from "./PhotoViewer";
import { canTakePhoto, usePhotoInputs } from "./photoSource";

export interface ItemRowProps {
  item: Item;
  onToggle: (id: string) => void;
  onUpdate: (id: string, patch: ItemUpdate) => void;
  onDelete: (id: string) => void;
  /** Kto dodał produkt. Pokazujemy tylko na listach z więcej niż jedną osobą. */
  author?: User;
  /** Pełny adres zdjęcia (null = brak zdjęcia). */
  photoSrc?: string | null;
  onPhoto?: (id: string, file: File) => void;
  onRemovePhoto?: (id: string) => void;
  /** Zdjęcie właśnie się wysyła (stan z ListStore, wspólny dla edycji i dodawania). */
  uploading?: boolean;
}

export function ItemRow(props: ItemRowProps) {
  const { item, onToggle, onUpdate, onDelete, author, photoSrc, onPhoto, onRemovePhoto, uploading } = props;
  const [editing, setEditing] = useState(false);
  const [viewing, setViewing] = useState(false);
  const checkboxId = useId();

  if (editing) {
    return (
      <li className="item item--editing">
        <ItemEditor
          item={item}
          hasPhoto={Boolean(photoSrc)}
          onCancel={() => setEditing(false)}
          onSave={(patch) => {
            setEditing(false);
            if (Object.keys(patch).length > 0) onUpdate(item.id, patch);
          }}
          onDelete={() => onDelete(item.id)}
          onPhoto={
            onPhoto
              ? (file) => {
                  setEditing(false);
                  onPhoto(item.id, file);
                }
              : undefined
          }
        />
      </li>
    );
  }

  return (
    <li className="item" data-checked={item.checked || undefined}>
      <input
        id={checkboxId}
        className="item__checkbox"
        type="checkbox"
        checked={item.checked}
        onChange={() => onToggle(item.id)}
      />
      <label className="item__label" htmlFor={checkboxId}>
        <span className="item__box" aria-hidden />
        <span className="item__text">
          <span className="item__name">{item.name}</span>
          {item.quantity && <span className="item__qty">{item.quantity}</span>}
          <span className="item__strike" aria-hidden />
        </span>
      </label>
      {author && (
        <Avatar user={author} className="avatar--tiny item__author" title={`Dodał(a): ${author.display_name}`} />
      )}
      {uploading ? (
        <span className="item__thumb item__thumb--loading" role="status" aria-label="Wysyłam zdjęcie" />
      ) : (
        photoSrc && (
          <button
            type="button"
            className="item__thumb"
            onClick={() => setViewing(true)}
            aria-label={`Pokaż zdjęcie: ${item.name}`}
          >
            <img src={photoSrc} alt="" loading="lazy" />
          </button>
        )
      )}
      {/* Kosz widać po najechaniu myszą (na telefonie: przez edycję, a w mobilce gestem). */}
      <button
        type="button"
        className="icon-button item__quick-delete"
        onClick={() => onDelete(item.id)}
        aria-label={`Usuń: ${item.name}`}
      >
        <TrashIcon />
      </button>
      <button
        type="button"
        className="icon-button item__edit"
        onClick={() => setEditing(true)}
        aria-label={`Edytuj: ${item.name}`}
      >
        <PencilIcon />
      </button>
      {viewing && photoSrc && (
        <PhotoViewer
          src={photoSrc}
          name={item.name}
          onClose={() => setViewing(false)}
          onRemove={
            onRemovePhoto
              ? () => {
                  setViewing(false);
                  onRemovePhoto(item.id);
                }
              : undefined
          }
        />
      )}
    </li>
  );
}

interface ItemEditorProps {
  item: Item;
  hasPhoto: boolean;
  onSave: (patch: ItemUpdate) => void;
  onCancel: () => void;
  onDelete: () => void;
  onPhoto?: (file: File) => void;
}

function ItemEditor({ item, hasPhoto, onSave, onCancel, onDelete, onPhoto }: ItemEditorProps) {
  const [name, setName] = useState(item.name);
  const [quantity, setQuantity] = useState(item.quantity ?? "");
  const [category, setCategory] = useState(item.category);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const patch: ItemUpdate = {};
    const trimmedName = name.trim();
    const trimmedQty = quantity.trim();
    if (trimmedName && trimmedName !== item.name) patch.name = trimmedName;
    if (trimmedQty !== (item.quantity ?? "")) patch.quantity = trimmedQty || null;
    if (category !== item.category) patch.category = category;
    onSave(patch); // tylko zmienione pola: mniej konfliktów przy jednoczesnej edycji
  };

  return (
    <form className="item-editor" onSubmit={submit} onKeyDown={(e) => e.key === "Escape" && onCancel()}>
      <div className="item-editor__fields">
        <input
          className="field"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={120}
          aria-label="Nazwa"
          autoFocus
          required
        />
        <input
          className="field field--qty"
          value={quantity}
          onChange={(e) => setQuantity(e.target.value)}
          maxLength={40}
          aria-label="Ilość"
          placeholder="ile?"
        />
      </div>
      <CategorySelect value={category} onChange={setCategory} />
      {onPhoto && <EditorPhotoButtons hasPhoto={hasPhoto} onPhoto={onPhoto} />}
      <div className="item-editor__actions">
        <button type="button" className="text-button text-button--danger" onClick={onDelete}>
          Usuń
        </button>
        <span className="spacer" />
        <button type="button" className="text-button" onClick={onCancel}>
          Anuluj
        </button>
        <button type="submit" className="button button--small">
          Zapisz
        </button>
      </div>
    </form>
  );
}

/** Na telefonie dwa przyciski (aparat i galeria, jak w mobilce), na laptopie jeden. */
function EditorPhotoButtons({ hasPhoto, onPhoto }: { hasPhoto: boolean; onPhoto: (file: File) => void }) {
  const { inputs, openCamera, openGallery } = usePhotoInputs(onPhoto, "Zdjęcie produktu");
  if (!canTakePhoto()) {
    return (
      <>
        {inputs}
        <button type="button" className="button button--secondary button--small" onClick={openGallery}>
          <CameraIcon />
          {hasPhoto ? "Zmień zdjęcie" : "Dodaj zdjęcie"}
        </button>
      </>
    );
  }
  return (
    <div className="item-editor__photo">
      {inputs}
      <button type="button" className="button button--secondary button--small" onClick={openCamera}>
        <CameraIcon />
        {hasPhoto ? "Nowe zdjęcie" : "Zrób zdjęcie"}
      </button>
      <button type="button" className="button button--secondary button--small" onClick={openGallery}>
        Z galerii
      </button>
    </div>
  );
}
