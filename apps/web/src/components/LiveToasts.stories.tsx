import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";

import { ANIA, KUBA } from "../fixtures";
import { LiveToasts } from "./LiveToasts";

const meta = {
  title: "Lista/LiveToasts",
  component: LiveToasts,
  args: { onDismiss: fn() },
  parameters: { layout: "fullscreen" },
  decorators: [
    (Story) => (
      <div className="page" style={{ minHeight: 240 }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof LiveToasts>;

export default meta;
type Story = StoryObj<typeof meta>;

// Uwaga: w Storybooku `onDismiss` tylko loguje akcję, więc toasty nie znikają same.
export const NowaOsoba: Story = {
  name: "Nowa osoba na liście",
  args: { notices: [{ id: 1, actor: ANIA, text: "Ania dołącza do listy" }] },
};

/** Maksimum naraz: 3. Kolejne wypychają najstarsze (pilnuje tego core). */
export const TrzyNaraz: Story = {
  name: "Trzy naraz",
  args: {
    notices: [
      { id: 1, actor: ANIA, text: "Ania dodaje „Mleko”" },
      { id: 2, actor: KUBA, text: "Kuba Nowak odhacza „Jajka”" },
      { id: 3, actor: ANIA, text: "Ania zmienia nazwę listy na „Lidl”" },
    ],
  },
};

export const DlugaNazwa: Story = {
  name: "Długa nazwa produktu (ucięta)",
  args: {
    notices: [
      {
        id: 1,
        actor: KUBA,
        text: "Kuba Nowak dodaje „Jogurt naturalny grecki 10% tłuszczu, opakowanie rodzinne 1 kg”",
      },
    ],
  },
};
