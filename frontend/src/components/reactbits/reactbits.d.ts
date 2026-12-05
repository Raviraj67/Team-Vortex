import type { CSSProperties, ReactNode } from 'react';

export interface EchoTextProps {
  text?: string;
  echoes?: number;
  lag?: number;
  offset?: number;
  direction?: 'right' | 'left' | 'up' | 'down' | 'diagonal';
  fade?: number;
  blur?: number;
  tint?: string;
  echoColors?: string[];
  echoStyle?: 'solid' | 'outline';
  echoScale?: number;
  mode?: 'both' | 'pointer' | 'scroll' | 'drift';
  trail?: 'pointer' | 'scroll' | 'fixed';
  clickBurst?: boolean;
  cursorRadius?: number;
  duration?: number;
  ease?: 'linear' | 'ease-out' | 'ease-in-out' | 'snappy';
  fontSize?: string;
  fontWeight?: number | string;
  color?: string;
  className?: string;
  style?: CSSProperties;
}

export interface CrystalizedBallProps {
  preset?: 'plasma' | 'aurora' | 'nebula' | 'ember' | 'frost' | 'solar' | 'prism';
  color?: string;
  theme?: 'dark' | 'light';
  size?: number;
  strands?: number;
  crackle?: number;
  flares?: number;
  glow?: number;
  sparks?: number;
  particleCount?: number;
  fill?: number;
  motion?: 'rise' | 'orbit' | 'drift';
  particleShape?: 'square' | 'round';
  depth?: number;
  sway?: number;
  twinkle?: number;
  haze?: number;
  speed?: number;
  dustSpeed?: number;
  interactive?: boolean;
  hoverStrength?: number;
  intro?: boolean;
  paused?: boolean;
  className?: string;
  style?: CSSProperties;
}

export interface ScrollExpandProps {
  src?: string;
  mediaType?: 'image' | 'video';
  poster?: string;
  alt?: string;
  title?: string;
  scrollHint?: string;
  startWidth?: number;
  startHeight?: number;
  startRadius?: number;
  endRadius?: number;
  mediaZoom?: number;
  scrollDistance?: number;
  holdDistance?: number;
  smoothing?: number;
  overlayScrim?: number;
  useWindowScroll?: boolean;
  enabled?: boolean;
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
}

export interface ElectricBorderProps {
  children?: ReactNode;
  color?: string;
  glowColor?: string;
  speed?: number;
  chaos?: number;
  spread?: number;
  thickness?: number;
  strands?: number;
  glow?: number;
  intensity?: number;
  arcs?: number;
  flicker?: number;
  borderRadius?: number;
  offset?: number;
  active?: boolean;
  intro?: boolean;
  interactive?: boolean;
  cursorRadius?: number;
  theme?: 'dark' | 'light';
  className?: string;
  style?: CSSProperties;
}

export interface SplashCursorProps {
  colors?: string[];
  rainbow?: boolean;
  colorSpeed?: number;
  intensity?: number;
  size?: number;
  force?: number;
  swirl?: number;
  trail?: number;
  momentum?: number;
  shading?: number;
  glow?: number;
  quality?: 'low' | 'medium' | 'high';
  clickSplash?: boolean;
  intro?: boolean;
  contained?: boolean;
  theme?: 'dark' | 'light';
  zIndex?: number;
  className?: string;
  style?: CSSProperties;
}

export interface FallingTextProps {
  text?: string;
  highlightWords?: string[];
  highlightClass?: string;
  trigger?: 'auto' | 'scroll' | 'click' | 'hover';
  variant?: 'text' | 'tiles';
  split?: 'words' | 'chars';
  gravity?: number;
  bounciness?: number;
  scatter?: number;
  stagger?: number;
  order?: 'random' | 'left' | 'right' | 'center';
  draggable?: boolean;
  mouseConstraintStiffness?: number;
  cursorPush?: number;
  restoreDelay?: number;
  fontSize?: string;
  accentColor?: string;
  theme?: 'dark' | 'light';
  backgroundColor?: string;
  wireframes?: boolean;
  className?: string;
  style?: CSSProperties;
}

export interface LatticeLoaderProps {
  label?: string;
  doneLabel?: string;
  errorLabel?: string;
  status?: 'working' | 'done' | 'error';
  pattern?:
    | 'arrow'
    | 'dots'
    | 'ripple'
    | 'spiral'
    | 'orbit'
    | 'snake'
    | 'sweep'
    | 'spin'
    | 'rain'
    | 'pulse'
    | { cells: (number | null)[]; loop?: number; scale?: number; lit?: number };
  grid?: 3 | 4;
  shape?: 'round' | 'square';
  color?: string;
  doneColor?: string;
  errorColor?: string;
  cellSize?: number;
  gap?: number;
  fontSize?: number;
  step?: number;
  idleOpacity?: number;
  glow?: boolean;
  glowColor?: string;
  showTimer?: boolean;
  elapsed?: number;
  className?: string;
  style?: CSSProperties;
}

export interface GhostFibersProps {
  glowColor?: string;
  lineColor?: string;
  secondaryColor?: string;
  gradient?: 'depth' | 'along' | 'across';
  speed?: number;
  scale?: number;
  rotation?: number;
  rollSpeed?: number;
  layers?: number;
  waves?: number;
  twist?: number;
  threads?: number;
  volume?: number;
  spread?: number;
  density?: number;
  thickness?: number;
  flow?: number;
  fiberStyle?: 'dots' | 'dashes' | 'lines';
  tips?: number;
  foldGlow?: number;
  perspective?: number;
  depthOfField?: number;
  focusDepth?: number;
  particles?: number;
  sparkle?: number;
  glow?: number;
  brightness?: number;
  vignette?: number;
  grain?: number;
  mouseInteraction?: boolean;
  hoverEffect?: 'focus' | 'part' | 'none';
  mouseStrength?: number;
  pulseOnClick?: boolean;
  intro?: boolean;
  lightMode?: boolean;
  paused?: boolean;
  dpr?: number;
  className?: string;
  style?: CSSProperties;
}
