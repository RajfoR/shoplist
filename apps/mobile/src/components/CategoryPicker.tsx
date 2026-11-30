import type { Category } from "@shoplist/api-client";
import { CATEGORIES, categoryInfo } from "@shoplist/core";
import { useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useColors } from "../theme";

export interface CategoryPickerProps {
  value: Category;
  onChange: (category: Category) => void;
  /** pill: mała pigułka z emoji i nazwą (formularz dodawania), full: pole formularza (edycja). */
  variant?: "pill" | "full";
}

/** Przycisk z aktualną kategorią. Dotknięcie wysuwa arkusz z listą kategorii. */
export function CategoryPicker({ value, onChange, variant = "full" }: CategoryPickerProps) {
  const c = useColors();
  const [open, setOpen] = useState(false);
  const info = categoryInfo(value);

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`Kategoria: ${info.label}`}
        accessibilityHint="Otwiera listę kategorii"
        style={({ pressed }) => [
          variant === "pill" ? styles.pill : styles.full,
          { borderColor: c.line, backgroundColor: c.paper, opacity: pressed ? 0.6 : 1 },
        ]}
      >
        {variant === "pill" ? (
          // Jak na webie: emoji + nazwa + ▾. Widać, co aplikacja zgadła z nazwy produktu.
          <>
            <Text style={styles.pillEmoji}>{info.emoji}</Text>
            <Text style={[styles.pillLabel, { color: c.ink }]} numberOfLines={1}>
              {info.label}
            </Text>
            <Text style={[styles.pillChevron, { color: c.muted }]}>▾</Text>
          </>
        ) : (
          <>
            <Text style={styles.emoji}>{info.emoji}</Text>
            <Text style={[styles.fullLabel, { color: c.ink }]}>{info.label}</Text>
            <Text style={[styles.chevron, { color: c.muted }]}>›</Text>
          </>
        )}
      </Pressable>
      <CategorySheet
        visible={open}
        value={value}
        onClose={() => setOpen(false)}
        onSelect={(category) => {
          setOpen(false);
          onChange(category);
        }}
      />
    </>
  );
}

interface CategorySheetProps {
  visible: boolean;
  value: Category;
  onSelect: (category: Category) => void;
  onClose: () => void;
}

function CategorySheet({ visible, value, onSelect, onClose }: CategorySheetProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Zamknij">
        <Pressable
          style={[styles.sheet, { backgroundColor: c.paper, paddingBottom: Math.max(insets.bottom, 16) }]}
          onPress={() => undefined}
        >
          <Text style={[styles.title, { color: c.ink }]}>Kategoria</Text>
          <ScrollView>
            {CATEGORIES.map((category) => {
              const selected = category.id === value;
              return (
                <Pressable
                  key={category.id}
                  onPress={() => onSelect(category.id)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  style={({ pressed }) => [styles.option, pressed && { backgroundColor: c.grid }]}
                >
                  <Text style={styles.emoji}>{category.emoji}</Text>
                  <Text style={[styles.optionLabel, { color: c.ink, fontWeight: selected ? "700" : "400" }]}>
                    {category.label}
                  </Text>
                  {selected && <Text style={[styles.check, { color: c.ink }]}>✓</Text>}
                </Pressable>
              );
            })}
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: 36,
    flexShrink: 1,
    paddingHorizontal: 12,
    borderWidth: 1.5,
    borderRadius: 999,
  },
  pillEmoji: { fontSize: 15 },
  pillLabel: { flexShrink: 1, fontSize: 14, fontWeight: "600" },
  pillChevron: { fontSize: 12 },
  full: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 46,
    borderWidth: 1.5,
    borderRadius: 10,
    paddingHorizontal: 12,
  },
  emoji: { fontSize: 20 },
  fullLabel: { flex: 1, fontSize: 16 },
  chevron: { fontSize: 22 },
  backdrop: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(10,16,13,0.5)" },
  sheet: { maxHeight: "80%", borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingTop: 20 },
  title: { fontSize: 20, fontWeight: "700", paddingHorizontal: 20, paddingBottom: 8 },
  option: { flexDirection: "row", alignItems: "center", gap: 14, minHeight: 52, paddingHorizontal: 20 },
  optionLabel: { flex: 1, fontSize: 17 },
  check: { fontSize: 18, fontWeight: "800" },
});
