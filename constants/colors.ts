const EDGE = {
  bg: "#0A0E1A",
  surface: "#111827",
  surfaceRaised: "#162033",
  border: "#1E2D40",
  borderLight: "#243548",
  accent: "#00D4FF",
  accentDim: "rgba(0, 212, 255, 0.15)",
  accentDimBorder: "rgba(0, 212, 255, 0.3)",
  profit: "#00C896",
  profitDim: "rgba(0, 200, 150, 0.15)",
  loss: "#FF4757",
  lossDim: "rgba(255, 71, 87, 0.15)",
  gold: "#FFB800",
  goldDim: "rgba(255, 184, 0, 0.15)",
  text: "#FFFFFF",
  textSecondary: "#8899AA",
  textMuted: "#4A5568",
  overlay: "rgba(10, 14, 26, 0.9)",
};

export default {
  dark: EDGE,
  light: EDGE,
  ...EDGE,
};
