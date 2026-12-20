/**
 * Ikona pustego stanu: ikona liniowa w kółku w kolorze akcentu
 * (styl jak w nowoczesnych aplikacjach: Linear, Todoist).
 */
export type EmptyArtKind = "empty" | "done" | "lists";

const PATHS: Record<EmptyArtKind, React.ReactNode> = {
  // torba z plusem: „dodaj pierwszy produkt”
  empty: (
    <>
      <path d="M6 8h20l-1.6 17a2 2 0 0 1-2 1.8H9.6a2 2 0 0 1-2-1.8z" />
      <path d="M11.5 11V7.5a4.5 4.5 0 0 1 9 0V11" />
      <path d="M16 14.5v7M12.5 18h7" />
    </>
  ),
  // podwójny ptaszek: „wszystko kupione”
  done: (
    <>
      <path d="m4 17 5 5L19 11" />
      <path d="m15 21 1 1 10-11" />
    </>
  ),
  // notes z listą: „nie masz jeszcze list”
  lists: (
    <>
      <rect x="7" y="5" width="18" height="23" rx="3" />
      <path d="M12 3.5h8v4h-8z" />
      <path d="M12 14h8M12 19h8M12 24h5" />
    </>
  ),
};

export function EmptyArt({ kind }: { kind: EmptyArtKind }) {
  return (
    <span className="empty-art" aria-hidden>
      <svg
        width="34"
        height="34"
        viewBox="0 0 32 32"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {PATHS[kind]}
      </svg>
    </span>
  );
}
