import { StyleSheet, View } from "react-native";
import Svg, { Path, Rect } from "react-native-svg";

import type { Colors } from "../theme";

// Ikona pustego stanu: ta sama co na webie (apps/web/src/components/EmptyArt.tsx).
export type EmptyArtKind = "empty" | "done" | "lists";

function Paths({ kind }: { kind: EmptyArtKind }) {
  if (kind === "empty")
    return (
      <>
        <Path d="M6 8h20l-1.6 17a2 2 0 0 1-2 1.8H9.6a2 2 0 0 1-2-1.8z" />
        <Path d="M11.5 11V7.5a4.5 4.5 0 0 1 9 0V11" />
        <Path d="M16 14.5v7M12.5 18h7" />
      </>
    );
  if (kind === "done")
    return (
      <>
        <Path d="m4 17 5 5L19 11" />
        <Path d="m15 21 1 1 10-11" />
      </>
    );
  return (
    <>
      <Rect x="7" y="5" width="18" height="23" rx="3" />
      <Path d="M12 3.5h8v4h-8z" />
      <Path d="M12 14h8M12 19h8M12 24h5" />
    </>
  );
}

export function EmptyArt({ kind, colors: c }: { kind: EmptyArtKind; colors: Colors }) {
  return (
    <View style={[styles.circle, { backgroundColor: c.accentSoft }]}>
      <Svg
        width={34}
        height={34}
        viewBox="0 0 32 32"
        fill="none"
        stroke={c.accent}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <Paths kind={kind} />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  circle: { width: 72, height: 72, borderRadius: 36, alignItems: "center", justifyContent: "center", marginBottom: 8 },
});
