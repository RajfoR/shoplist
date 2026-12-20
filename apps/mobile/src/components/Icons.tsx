import Svg, { Circle, Path, Rect } from "react-native-svg";

// Te same ikony liniowe co na webie (apps/web/src/components/Icons.tsx):
// 24×24, obrys 2 px, zaokrąglone końce. Zamiast emoji, które na każdym telefonie wyglądają inaczej.
interface IconProps {
  color: string;
  size?: number;
}

const stroke = (color: string) => ({
  stroke: color,
  strokeWidth: 2,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  fill: "none",
});

export function CameraIcon({ color, size = 20 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M4 8h3l2-3h6l2 3h3v11H4z" {...stroke(color)} />
      <Circle cx="12" cy="13" r="3.5" {...stroke(color)} />
    </Svg>
  );
}

export function GalleryIcon({ color, size = 20 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Rect x="3.5" y="4.5" width="17" height="15" rx="3" {...stroke(color)} />
      <Circle cx="9" cy="10" r="1.8" {...stroke(color)} />
      <Path d="m4 18 5.5-5 4 3.5 2.5-2 4 3.5" {...stroke(color)} />
    </Svg>
  );
}

export function CheckIcon({ color, size = 16, weight = 3 }: IconProps & { weight?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="m5 12.5 4.5 4.5L19 7.5" {...stroke(color)} strokeWidth={weight} />
    </Svg>
  );
}
