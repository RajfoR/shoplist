import { Image, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export interface PhotoViewerProps {
  visible: boolean;
  uri: string;
  name: string;
  onRemove?: () => void;
  onClose: () => void;
}

/** Zdjęcie produktu na cały ekran. „Wstecz” albo dotknięcie tła zamyka. */
export function PhotoViewer({ visible, uri, name, onRemove, onClose }: PhotoViewerProps) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Zamknij">
        {/* resizeMode contain: całe zdjęcie widoczne, bez przycinania. */}
        <Image
          source={{ uri }}
          style={styles.image}
          resizeMode="contain"
          accessibilityLabel={`Zdjęcie produktu ${name}`}
        />
      </Pressable>
      <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 16) }]}>
        <Text style={styles.name} numberOfLines={1}>
          {name}
        </Text>
        {onRemove && (
          <Pressable onPress={onRemove} hitSlop={8} accessibilityRole="button">
            <Text style={styles.remove}>Usuń zdjęcie</Text>
          </Pressable>
        )}
        <Pressable onPress={onClose} hitSlop={8} accessibilityRole="button">
          <Text style={styles.close}>Zamknij</Text>
        </Pressable>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.92)", justifyContent: "center" },
  image: { width: "100%", height: "80%" },
  bar: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: 18,
    paddingHorizontal: 20,
    paddingTop: 14,
    backgroundColor: "rgba(0,0,0,0.6)",
  },
  name: { flex: 1, color: "#fff", fontSize: 17, fontWeight: "700" },
  remove: { color: "#ff8a75", fontSize: 16, fontWeight: "700" },
  close: { color: "#fff", fontSize: 16, fontWeight: "600" },
});
