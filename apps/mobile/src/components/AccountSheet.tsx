import { describeAuthError, useAuth } from "@shoplist/core";
import { useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Modal, Pressable, StyleSheet, Text, TextInput } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { USERNAME_HINT } from "../screens/LoginScreen";
import { useColors } from "../theme";

export interface AccountSheetProps {
  visible: boolean;
  onClose: () => void;
}

/** Gość zakłada konto: login i hasło. Listy zostają, bo to ten sam użytkownik. */
export function AccountSheet({ visible, onClose }: AccountSheetProps) {
  const { upgradeAccount } = useAuth();
  const c = useColors();
  const insets = useSafeAreaInsets();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ready = username.trim().length >= 3 && password.length >= 8;

  const save = async () => {
    if (!ready || saving) return;
    setSaving(true);
    setError(null);
    try {
      await upgradeAccount(username.trim(), password);
      setPassword("");
      onClose();
    } catch (err) {
      setError(describeAuthError(err, "upgrade"));
    } finally {
      setSaving(false);
    }
  };

  const input = [styles.input, { color: c.ink, backgroundColor: c.bg, borderColor: c.line }];

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Zamknij">
        <KeyboardAvoidingView behavior="padding">
          <Pressable
            style={[styles.sheet, { backgroundColor: c.paper, paddingBottom: Math.max(insets.bottom, 20) }]}
            onPress={() => undefined}
          >
            <Text style={[styles.title, { color: c.ink }]}>Zapisz konto</Text>
            <Text style={[styles.lead, { color: c.muted }]}>
              Ustaw login i hasło, żeby wejść na swoje listy z innego telefonu albo komputera. Wszystkie listy zostają.
            </Text>

            <Text style={[styles.label, { color: c.ink }]}>Login</Text>
            <TextInput
              value={username}
              onChangeText={setUsername}
              maxLength={32}
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="username-new"
              accessibilityLabel="Login"
              style={input}
            />
            <Text style={[styles.hint, { color: c.muted }]}>{USERNAME_HINT}</Text>

            <Text style={[styles.label, { color: c.ink }]}>Hasło</Text>
            <TextInput
              value={password}
              onChangeText={setPassword}
              onSubmitEditing={() => void save()}
              maxLength={128}
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="new-password"
              accessibilityLabel="Hasło"
              style={input}
            />
            <Text style={[styles.hint, { color: c.muted }]}>Co najmniej 8 znaków.</Text>

            {error && (
              <Text style={[styles.error, { color: c.marker }]} accessibilityRole="alert">
                {error}
              </Text>
            )}

            <Pressable
              onPress={() => void save()}
              disabled={!ready || saving}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.button,
                { backgroundColor: c.accent, opacity: !ready || saving ? 0.45 : pressed ? 0.85 : 1 },
              ]}
            >
              {saving ? (
                <ActivityIndicator color={c.paper} />
              ) : (
                <Text style={[styles.buttonText, { color: c.accentInk }]}>Zapisz konto</Text>
              )}
            </Pressable>
          </Pressable>
        </KeyboardAvoidingView>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(10,16,13,0.5)" },
  sheet: { borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingHorizontal: 20, paddingTop: 22, gap: 10 },
  title: { fontSize: 22, fontWeight: "700" },
  lead: { fontSize: 15, lineHeight: 21, marginBottom: 4 },
  label: { fontSize: 16, fontWeight: "600" },
  hint: { fontSize: 13, marginTop: -4 },
  input: { minHeight: 50, borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, fontSize: 17 },
  error: { fontWeight: "600" },
  button: { minHeight: 52, borderRadius: 14, alignItems: "center", justifyContent: "center", marginTop: 6 },
  buttonText: { fontSize: 17, fontWeight: "700" },
});
