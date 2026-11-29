import type { Meta, StoryObj } from "@storybook/react-vite";

import { ANIA, KUBA, ME } from "../fixtures";
import { Members } from "./Members";

const meta = {
  title: "Lista/Members",
  component: Members,
  args: { currentUserId: ME.id },
  decorators: [
    (Story) => (
      <div className="page">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Members>;

export default meta;
type Story = StoryObj<typeof meta>;

const students = Array.from({ length: 22 }, (_, i) => ({
  id: `u-${i}`,
  display_name: `Student ${i + 1}`,
  is_guest: true,
}));

export const TylkoJa: Story = { name: "Tylko ja", args: { members: [ME], online: [ME] } };

/** Kuba jest na liście, ale nie ma jej teraz otwartej: wyszarzony, na końcu. */
export const DwieOsobyOnline: Story = {
  name: "Dwie osoby online, jedna poza",
  args: { members: [ME, KUBA, ANIA], online: [ME, ANIA] },
};

/** Brak połączenia: nie wiemy, kto jest online, więc pokazujemy wszystkich bez kropek. */
export const BezPolaczenia: Story = {
  name: "Bez połączenia (nie wiadomo, kto online)",
  args: { members: [ME, ANIA, KUBA], online: [] },
};

/** Demo na zajęciach: cała grupa na jednej liście, część ma ją otwartą. */
export const CalaGrupa: Story = {
  name: "Cała grupa",
  args: { members: [ME, ANIA, KUBA, ...students], online: [ME, ANIA, ...students.slice(0, 15)] },
};
