import { useState, type FormEvent } from "react";

export type LoginMode = "guest" | "login" | "register";

export interface LoginViewProps {
  /** Wejście z linku/QR: inny tekst, bo użytkownik przyszedł do konkretnej listy. */
  joining?: boolean;
  submitting?: boolean;
  error?: string | null;
  initialMode?: LoginMode;
  onGuest: (displayName: string) => void;
  onLogin: (username: string, password: string) => void;
  onRegister: (username: string, password: string, displayName: string) => void;
  /** Przy zmianie zakładki ekran czyści błąd poprzedniej próby. */
  onModeChange?: (mode: LoginMode) => void;
}

const MODES: { id: LoginMode; label: string }[] = [
  { id: "guest", label: "Gość" },
  { id: "login", label: "Logowanie" },
  { id: "register", label: "Nowe konto" },
];

// Ten sam wzorzec co w backendzie (app/schemas.py). Przeglądarka podpowie błąd od razu,
// a backend i tak sprawdza wszystko jeszcze raz: walidacji w przeglądarce nie ufamy.
export const USERNAME_PATTERN = "[A-Za-z0-9](?:[A-Za-z0-9_.\\-]*[A-Za-z0-9])?";
export const USERNAME_HINT = "3–32 znaki: litery, cyfry oraz . _ - w środku.";

export function LoginView(props: LoginViewProps) {
  const { joining, submitting, error } = props;
  const [mode, setMode] = useState<LoginMode>(props.initialMode ?? "guest");
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");

  const changeMode = (next: LoginMode) => {
    setMode(next);
    props.onModeChange?.(next);
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (mode === "guest") props.onGuest(name.trim());
    else if (mode === "login") props.onLogin(username.trim(), password);
    else props.onRegister(username.trim(), password, name.trim());
  };

  const ready =
    mode === "guest"
      ? name.trim() !== ""
      : mode === "login"
        ? username.trim() !== "" && password !== ""
        : name.trim() !== "" && username.trim().length >= 3 && password.length >= 8;

  const buttonLabel = {
    guest: joining ? "Dołącz do listy" : "Wejdź",
    login: joining ? "Zaloguj i dołącz" : "Zaloguj",
    register: joining ? "Załóż konto i dołącz" : "Załóż konto",
  }[mode];

  return (
    <main className="login">
      <div className="login__sheet" aria-hidden>
        <span className="login__demo login__demo--done">mleko</span>
        <span className="login__demo">chleb</span>
        <span className="login__demo">pomidory</span>
      </div>
      <h1 className="login__title">Shoplist</h1>
      <p className="login__lead">
        {joining
          ? "Ktoś zaprasza cię do swojej listy zakupów. Podaj imię, żeby dołączyć."
          : "Jedna lista zakupów dla całego domu. Każde odhaczenie widać od razu u wszystkich."}
      </p>

      {/* Przełącznik trybu: przyciski z aria-pressed, czytnik ekranu powie, który jest wybrany. */}
      <div className="segmented" role="group" aria-label="Sposób wejścia">
        {MODES.map((m) => (
          <button
            key={m.id}
            type="button"
            className="segmented__option"
            aria-pressed={mode === m.id}
            onClick={() => changeMode(m.id)}
          >
            {m.label}
          </button>
        ))}
      </div>

      <form className="login__form" onSubmit={submit}>
        {mode !== "login" && (
          <>
            <label className="field-label" htmlFor="display-name">
              Jak masz na imię?
            </label>
            <input
              id="display-name"
              className="field"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={40}
              autoComplete="given-name"
              autoFocus
              required
            />
          </>
        )}
        {mode !== "guest" && (
          <>
            <label className="field-label" htmlFor="username">
              Login
            </label>
            <input
              id="username"
              className="field"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              minLength={mode === "register" ? 3 : undefined}
              maxLength={32}
              pattern={mode === "register" ? USERNAME_PATTERN : undefined}
              title={mode === "register" ? USERNAME_HINT : undefined}
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              autoFocus={mode === "login"}
              required
              aria-describedby={mode === "register" ? "username-hint" : undefined}
            />
            {mode === "register" && (
              <p id="username-hint" className="field-hint">
                {USERNAME_HINT}
              </p>
            )}
            <label className="field-label" htmlFor="password">
              Hasło
            </label>
            <input
              id="password"
              className="field"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              minLength={mode === "register" ? 8 : undefined}
              maxLength={128}
              // Menedżer haseł wie dzięki temu, czy podpowiedzieć zapisane hasło, czy wygenerować nowe.
              autoComplete={mode === "register" ? "new-password" : "current-password"}
              required
              aria-describedby={mode === "register" ? "password-hint" : undefined}
            />
            {mode === "register" && (
              <p id="password-hint" className="field-hint">
                Co najmniej 8 znaków.
              </p>
            )}
          </>
        )}
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <button type="submit" className="button button--wide" disabled={submitting || !ready}>
          {buttonLabel}
        </button>
      </form>
      <p className="login__note">
        {mode === "guest"
          ? "Bez hasła. Listy zostają na tym urządzeniu, a konto możesz założyć później bez utraty list."
          : "Z kontem wejdziesz na swoje listy z każdego telefonu i komputera."}
      </p>
    </main>
  );
}
