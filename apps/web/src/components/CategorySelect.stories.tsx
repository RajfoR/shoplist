import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";

import { CategorySelect } from "./CategorySelect";

const meta = {
  title: "Lista/CategorySelect",
  component: CategorySelect,
  args: { value: "nabial", onChange: fn() },
  decorators: [
    (Story) => (
      <div className="page" style={{ display: "flex", gap: 8 }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof CategorySelect>;

export default meta;
type Story = StoryObj<typeof meta>;

/** W formularzu dodawania: kolor alejki i nazwa, dotknięcie otwiera systemowy wybierak. */
export const Pigulka: Story = { name: "Pigułka (formularz dodawania)", args: { variant: "pill" } };

/** W edycji produktu: nazwa kategorii. */
export const Pelny: Story = { name: "Pełny (edycja produktu)", args: { variant: "full" } };

export const Wylaczony: Story = { name: "Wyłączony", args: { variant: "pill", disabled: true } };
