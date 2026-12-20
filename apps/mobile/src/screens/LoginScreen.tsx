import { describeAuthError, useAuth, type AuthAction } from "@shoplist/core";
import { useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { Logo } from "../components/Logo";
import { useColors, type Colors } from "../theme";

type Mode = "guest" | "login" | "register";

const MODES: { id: Mode; label: string }[] = [
  { id: "guest", label: "Gość" },
  { id: "login", label: "Logowanie" },
  { id: "register", label: "Nowe konto" },
];

export const USERNAME_HINT = "3–32 znaki: litery, cyfry oraz . _ - w środku.";

export function LoginScreen() {
  const { loginAsGuest, login, register } = useAuth();
  const c = useColors();
  const [mode, setMode] = useState<Mode>("guest");
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ready =
    mode === "guest"
      ? name.trim() !== ""
      : mode === "login"
        ? username.trim() !== "" && password !== ""
        : name.trim() !== "" && username.trim().length >= 3 && password.length >= 8;
  const disabled = !ready || submitting;

  // Wspólna obsługa trzech trybów: blokada, czyszczenie błędu, polski komunikat z core.
  const run = async (action: AuthAction, call: () => Promise<unknown>) => {
    setSubmitting(true);
    setError(null);
    try {
      await call();
      // Sukces: App.tsx sam przełączy ekran, ten komponent zniknie.
    } catch (err) {
      setError(describeAuthError(err, action));
      setSubmitting(false);
    }
  };

  const submit = () => {
    if (disabled) return;
    if (mode === "guest") void run("guest", () => loginAsGuest(name.trim()));
    else if (mode === "login") void run("login", () => login(username.trim(), password));
    else void run("register", () => register(username.trim(), password, name.trim()));
  };

  const input = [styles.input, { color: c.ink, backgroundColor: c.paper, borderColor: c.line }];

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: c.bg }]}>
      <KeyboardAvoidingView style={styles.safe} behavior="padding">
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Logo />
          <Text style={[styles.title, { color: c.ink }]}>Shoplist</Text>
          <Text style={[styles.lead, { color: c.muted }]}>
            Jedna lista zakupów dla całego domu. Każde odhaczenie widać od razu u wszystkich.
          </Text>

          <Segmented
            colors={c}
            value={mode}
            onChange={(next) => {
              setMode(next);
              setError(null);
            }}
          />

          {mode !== "login" && (
            <>
              <Text style={[styles.label, { color: c.ink }]}>Jak masz na imię?</Text>
              <TextInput
                value={name}
                onChangeText={setName}
                onSubmitEditing={mode === "guest" ? submit : undefined}
                editable={!submitting}
                maxLength={40}
                autoCapitalize="words"
                autoComplete="given-name"
                returnKeyType={mode === "guest" ? "go" : "next"}
                placeholder="np. Kasia"
                placeholderTextColor={c.muted}
                accessibilityLabel="Jak masz na imię?"
                style={input}
              />
            </>
          )}

          {mode !== "guest" && (
            <>
              <Text style={[styles.label, { color: c.ink }]}>Login</Text>
              <TextInput
                value={username}
                onChangeText={setUsername}
                editable={!submitting}
                maxLength={32}
                autoCapitalize="none"
                autoCorrect={false}
                // Android podpowie zapisany login z menedżera haseł (Google, Bitwarden…).
                autoComplete={mode === "register" ? "username-new" : "username"}
                returnKeyType="next"
                accessibilityLabel="Login"
                style={input}
              />
              {mode === "register" && <Text style={[styles.hint, { color: c.muted }]}>{USERNAME_HINT}</Text>}

              <Text style={[styles.label, { color: c.ink }]}>Hasło</Text>
              <TextInput
                value={password}
                onChangeText={setPassword}
                onSubmitEditing={submit}
                editable={!submitting}
                maxLength={128}
                secureTextEntry // kropki zamiast liter, bez podpowiedzi klawiatury
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete={mode === "register" ? "new-password" : "current-password"}
                returnKeyType="go"
                accessibilityLabel="Hasło"
                style={input}
              />
              {mode === "register" && <Text style={[styles.hint, { color: c.muted }]}>Co najmniej 8 znaków.</Text>}
            </>
          )}

          {error && (
            <Text style={[styles.error, { color: c.marker }]} accessibilityRole="alert">
              {error}
            </Text>
          )}

          <Pressable
            onPress={submit}
            disabled={disabled}
            accessibilityRole="button"
            accessibilityState={{ disabled, busy: submitting }}
            style={({ pressed }) => [
              styles.button,
              { backgroundColor: c.accent, opacity: disabled ? 0.45 : pressed ? 0.85 : 1 },
            ]}
          >
            {submitting ? (
              <ActivityIndicator color={c.paper} />
            ) : (
              <Text style={[styles.buttonText, { color: c.accentInk }]}>
                {{ guest: "Wejdź", login: "Zaloguj", register: "Załóż konto" }[mode]}
              </Text>
            )}
          </Pressable>

          <Text style={[styles.note, { color: c.muted }]}>
            {mode === "guest"
              ? "Bez hasła. Listy zostają na tym telefonie, a konto możesz założyć później bez utraty list."
              : "Z kontem wejdziesz na swoje listy z każdego telefonu i komputera."}
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

/** Przełącznik Gość / Logowanie / Nowe konto, jak na webie. */
function Segmented({ colors: c, value, onChange }: { colors: Colors; value: Mode; onChange: (m: Mode) => void }) {
  return (
    <View style={[styles.segmented, { backgroundColor: c.grid }]} accessibilityRole="tablist">
      {MODES.map((m) => {
        const selected = m.id === value;
        return (
          <Pressable
            key={m.id}
            onPress={() => onChange(m.id)}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            style={[styles.segment, selected && { backgroundColor: c.raised }]}
          >
            <Text style={[styles.segmentText, { color: selected ? c.ink : c.muted }]} numberOfLines={1}>
              {m.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  // Od góry, nie wyśrodkowane: przy wyśrodkowaniu zmiana zakładki (inna liczba pól)
  // przesuwała cały ekran w pionie. Teraz tytuł i zakładki stoją w miejscu.
  content: { flexGrow: 1, paddingHorizontal: 24, paddingTop: 72, paddingBottom: 32, gap: 12 },
  title: { fontSize: 44, fontWeight: "800", letterSpacing: -1.8, marginTop: 8 },
  lead: { fontSize: 17, lineHeight: 25, marginBottom: 8 },
  segmented: { flexDirection: "row", padding: 4, borderRadius: 12, gap: 4, marginBottom: 4 },
  segment: { flex: 1, minHeight: 42, borderRadius: 9, alignItems: "center", justifyContent: "center" },
  segmentText: { fontSize: 15, fontWeight: "700" },
  label: { fontSize: 16, fontWeight: "600" },
  hint: { fontSize: 13, marginTop: -6 },
  input: { minHeight: 52, borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, fontSize: 17 },
  error: { fontWeight: "600" },
  button: { minHeight: 52, borderRadius: 14, alignItems: "center", justifyContent: "center", marginTop: 4 },
  buttonText: { fontSize: 17, fontWeight: "700" },
  note: { fontSize: 14, marginTop: 4 },
});
