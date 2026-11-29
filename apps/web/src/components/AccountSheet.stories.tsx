import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";

import { AccountSheet } from "./AccountSheet";

const meta = {
  title: "Konto/AccountSheet",
  component: AccountSheet,
  args: { onSave: fn(), onClose: fn() },
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof AccountSheet>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Domyslny: Story = { name: "Domyślny" };
export const LoginZajety: Story = {
  name: "Login zajęty",
  args: { error: "Ta nazwa użytkownika jest zajęta. Wybierz inną." },
};
export const Zapisywanie: Story = { name: "Zapisywanie", args: { saving: true } };
