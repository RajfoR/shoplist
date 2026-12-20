import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";

import { ANIA, fakePhotoUrl, groceries, groceriesWithPhotos, KUBA, listDetail, ME, suggestions } from "../fixtures";
import { ListView } from "./ListView";

const meta = {
  title: "Ekrany/Lista",
  component: ListView,
  args: {
    list: listDetail(groceries()),
    currentUserId: ME.id,
    connection: "open",
    shareUrl: "https://shoplist.example.pl/join/k3J9xQ2mTq8wZ1aB",
    onAdd: fn(),
    onToggle: fn(),
    onUpdate: fn(),
    onDelete: fn(),
    onRename: fn(),
    onDeleteList: fn(),
    onRemoveMember: fn(),
    onResetShareLink: fn(),
    onRestore: fn(),
    suggestions,
    onDismissError: fn(),
    onDismissNotice: fn(),
    onClearChecked: fn(),
    onRemovePhoto: fn(),
    onPhoto: fn(async () => undefined),
  },
} satisfies Meta<typeof ListView>;

export default meta;
type Story = StoryObj<typeof meta>;

export const NaZywo: Story = { name: "Na żywo" };
export const PustaLista: Story = { name: "Pusta lista", args: { list: listDetail([]) } };
export const WszystkoKupione: Story = {
  name: "Wszystko kupione",
  args: { list: listDetail(groceries().map((i) => ({ ...i, checked: true }))) },
};
export const PonowneLaczenie: Story = { name: "Ponowne łączenie", args: { connection: "connecting" } };

/** Błąd operacji: core zrobił rollback, toast mówi, co się stało. */
export const BladZRollbackiem: Story = {
  name: "Błąd z rollbackiem",
  args: { error: "Brak połączenia z serwerem. Zmiana została cofnięta." },
};

/** Członek, który nie jest właścicielem, nie widzi „Usuń listę”. */
export const JakoGosc: Story = { name: "Jako gość (nie właściciel)", args: { currentUserId: ANIA.id } };

/** Na żywo z innymi: kto ma listę otwartą i co właśnie zrobił. */
export const ZInnymiOnline: Story = {
  name: "Z innymi online",
  args: {
    online: [ME, ANIA],
    notices: [
      { id: 1, actor: ANIA, text: "Ania dodaje „Pomidory”" },
      { id: 2, actor: KUBA, text: "Kuba Nowak odhacza „Jajka”" },
    ],
  },
};

/** Właściciel widzi osoby na liście i może komuś odebrać dostęp. */
export const OsobyNaLiscie: Story = {
  name: "Osoby na liście (właściciel)",
  args: { online: [ME, ANIA], initialMembersOpen: true },
};

/** Członek, który nie jest właścicielem: lista osób bez przycisków „Usuń”. */
export const OsobyJakoGosc: Story = {
  name: "Osoby na liście (członek)",
  args: { online: [ME, ANIA], currentUserId: ANIA.id, initialMembersOpen: true },
};

export const Zaproszenie: Story = { name: "Zaproszenie z kodem QR", args: { initialShareOpen: true } };

/** Wspólna lista: kółka „kto dodał” i miniatury zdjęć. Kliknij miniaturę, żeby powiększyć. */
export const ZeZdjeciami: Story = {
  name: "Ze zdjęciami i autorami",
  args: { list: listDetail(groceriesWithPhotos()), photoUrl: fakePhotoUrl },
};
