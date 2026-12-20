import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from "react-native-svg";

/** Znak aplikacji: ten sam rysunek co apps/web/src/components/Logo.tsx i ikona aplikacji. */
export function Logo({ size = 64 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64">
      <Defs>
        <LinearGradient id="logo-bg" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#34d399" />
          <Stop offset="1" stopColor="#059669" />
        </LinearGradient>
      </Defs>
      <Rect width="64" height="64" rx="18" fill="url(#logo-bg)" />
      <Circle cx="21" cy="24" r="7" fill="#fff" />
      <Path d="m17.6 24.2 2.4 2.4 4.4-4.8" fill="none" stroke="#059669" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      <Path d="M33 24h15" stroke="#fff" strokeOpacity={0.6} strokeWidth="4" strokeLinecap="round" />
      <Circle cx="21" cy="41" r="6" fill="none" stroke="#fff" strokeWidth="2.6" />
      <Path d="M33 41h12" stroke="#fff" strokeWidth="4" strokeLinecap="round" />
    </Svg>
  );
}
