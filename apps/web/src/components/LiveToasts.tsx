import type { Notice } from "@shoplist/core";
import { useEffect } from "react";

import { Avatar } from "./Avatar";

/** Po ilu ms powiadomienie znika samo. */
export const NOTICE_MS = 4000;

export interface LiveToastsProps {
  notices: Notice[];
  onDismiss: (id: number) => void;
}

/** Powiadomienia o tym, co robią inni („Ania dodaje „Mleko””). Znikają same. */
export function LiveToasts({ notices, onDismiss }: LiveToastsProps) {
  return (
    // aria-live="polite": czytnik ekranu przeczyta nowe powiadomienie, ale nie przerwie
    // tego, co właśnie czyta. Błędy (Toast) mają role="alert", bo są ważniejsze.
    <div className="live-toasts" aria-live="polite">
      {notices.map((notice) => (
        <LiveToast key={notice.id} notice={notice} onDismiss={onDismiss} />
      ))}
    </div>
  );
}

function LiveToast({ notice, onDismiss }: { notice: Notice; onDismiss: (id: number) => void }) {
  useEffect(() => {
    const timer = setTimeout(() => onDismiss(notice.id), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [notice.id, onDismiss]);

  return (
    <button type="button" className="live-toast" onClick={() => onDismiss(notice.id)}>
      <Avatar user={notice.actor} />
      <span className="live-toast__text">{notice.text}</span>
    </button>
  );
}
