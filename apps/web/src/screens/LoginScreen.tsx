import { useAuth } from "@shoplist/core";
import { useState } from "react";

import { LoginView } from "../components/LoginView";
import { describeAuthError, type AuthAction } from "../lib/errors";

export function LoginScreen({ joining }: { joining?: boolean }) {
  const { loginAsGuest, login, register } = useAuth();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Wspólna obsługa: blokada przycisku, czyszczenie błędu, polski komunikat.
  // Po sukcesie nic nie robimy: zmiana stanu sesji sama przełącza ekran.
  const run = async (action: AuthAction, call: () => Promise<unknown>) => {
    setSubmitting(true);
    setError(null);
    try {
      await call();
    } catch (err) {
      setError(describeAuthError(err as Error, action));
      setSubmitting(false);
    }
  };

  return (
    <LoginView
      joining={joining}
      submitting={submitting}
      error={error}
      onModeChange={() => setError(null)}
      onGuest={(name) => void run("guest", () => loginAsGuest(name))}
      onLogin={(username, password) => void run("login", () => login(username, password))}
      onRegister={(username, password, name) => void run("register", () => register(username, password, name))}
    />
  );
}
