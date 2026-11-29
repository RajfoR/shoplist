import { useEffect, useRef, useState, type FormEvent } from "react";

import { CloseIcon } from "./Icons";
import { USERNAME_HINT, USERNAME_PATTERN } from "./LoginView";

export interface AccountSheetProps {
  saving?: boolean;
  error?: string | null;
  onSave: (username: string, password: string) => void;
  onClose: () => void;
}

/** Gość zakłada konto: login i hasło. Listy zostają, bo to ten sam użytkownik. */
export function AccountSheet({ saving, error, onSave, onClose }: AccountSheetProps) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const firstRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    firstRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    onSave(username.trim(), password);
  };

  const ready = username.trim().length >= 3 && password.length >= 8;

  return (
    <div className="overlay" onClick={onClose}>
      <div
        className="share"
        role="dialog"
        aria-modal="true"
        aria-labelledby="account-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="share__head">
          <h2 id="account-title">Zapisz konto</h2>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Zamknij">
            <CloseIcon />
          </button>
        </div>
        <p className="share__lead">
          Ustaw login i hasło, żeby wejść na swoje listy z innego telefonu albo komputera. Wszystkie listy zostają.
        </p>
        <form className="login__form" onSubmit={submit}>
          <label className="field-label" htmlFor="account-username">
            Login
          </label>
          <input
            ref={firstRef}
            id="account-username"
            className="field"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            minLength={3}
            maxLength={32}
            pattern={USERNAME_PATTERN}
            title={USERNAME_HINT}
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            required
            aria-describedby="account-username-hint"
          />
          <p id="account-username-hint" className="field-hint">
            {USERNAME_HINT}
          </p>
          <label className="field-label" htmlFor="account-password">
            Hasło
          </label>
          <input
            id="account-password"
            className="field"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            minLength={8}
            maxLength={128}
            autoComplete="new-password"
            required
            aria-describedby="account-password-hint"
          />
          <p id="account-password-hint" className="field-hint">
            Co najmniej 8 znaków.
          </p>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <button type="submit" className="button button--wide" disabled={saving || !ready}>
            Zapisz konto
          </button>
        </form>
      </div>
    </div>
  );
}
