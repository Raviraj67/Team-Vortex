'use client';

import React, {
  Component,
  useEffect,
  useRef,
  useState,
  type ComponentType,
  type ReactNode,
} from 'react';
import dynamic from 'next/dynamic';
import type {
  CrystalizedBallProps,
  EchoTextProps,
  ElectricBorderProps,
  FallingTextProps,
  GhostFibersProps,
  LatticeLoaderProps,
  ScrollExpandProps,
  SplashCursorProps,
} from './reactbits';

interface BoundaryProps {
  fallback?: ReactNode;
  children: ReactNode;
}

interface BoundaryState {
  hasError: boolean;
}

class EffectErrorBoundary extends Component<BoundaryProps, BoundaryState> {
  state: BoundaryState = { hasError: false };

  static getDerivedStateFromError(): BoundaryState {
    return { hasError: true };
  }

  componentDidCatch() {
    // Gracefully fall back if WebGL/canvas context fails in constrained environments.
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback ?? null;
    }
    return this.props.children;
  }
}

function useIsActiveInViewport() {
  const ref = useRef<HTMLDivElement | null>(null);
  const [inView, setInView] = useState(true);
  const [tabVisible, setTabVisible] = useState(true);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[entries.length - 1];
        if (entry) setInView(entry.isIntersecting);
      },
      { rootMargin: '80px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onVis = () => setTabVisible(document.visibilityState === 'visible');
    onVis();
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  return { ref, active: inView && tabVisible };
}

const RawEchoText = dynamic(
  () => import('./EchoText.jsx') as Promise<{ default: ComponentType<EchoTextProps> }>,
  { ssr: false }
);

const RawCrystalizedBall = dynamic(
  () =>
    import('./CrystalizedBall.jsx') as Promise<{ default: ComponentType<CrystalizedBallProps> }>,
  { ssr: false }
);

const RawScrollExpand = dynamic(
  () => import('./ScrollExpand.jsx') as Promise<{ default: ComponentType<ScrollExpandProps> }>,
  { ssr: false }
);

const RawElectricBorder = dynamic(
  () =>
    import('./ElectricBorder.jsx') as Promise<{ default: ComponentType<ElectricBorderProps> }>,
  { ssr: false }
);

const RawSplashCursor = dynamic(
  () => import('./SplashCursor.jsx') as Promise<{ default: ComponentType<SplashCursorProps> }>,
  { ssr: false }
);

const RawFallingText = dynamic(
  () => import('./FallingText.jsx') as Promise<{ default: ComponentType<FallingTextProps> }>,
  { ssr: false }
);

const RawLatticeLoader = dynamic(
  () => import('./LatticeLoader.jsx') as Promise<{ default: ComponentType<LatticeLoaderProps> }>,
  { ssr: false }
);

const RawGhostFibers = dynamic(
  () => import('./GhostFibers.jsx') as Promise<{ default: ComponentType<GhostFibersProps> }>,
  { ssr: false }
);

export function EchoText(props: EchoTextProps) {
  return (
    <EffectErrorBoundary fallback={<span className={props.className}>{props.text}</span>}>
      <RawEchoText {...props} />
    </EffectErrorBoundary>
  );
}

export function CrystalizedBall(props: CrystalizedBallProps) {
  const { ref, active } = useIsActiveInViewport();
  return (
    <div ref={ref} className="h-full w-full">
      <EffectErrorBoundary
        fallback={
          <div className="h-full w-full rounded-full bg-gradient-to-br from-orange-500/15 via-zinc-700/20 to-amber-500/10 blur-xl" />
        }
      >
        <RawCrystalizedBall
          particleCount={2400}
          flares={0.35}
          sparks={0.3}
          {...props}
          paused={props.paused ?? !active}
        />
      </EffectErrorBoundary>
    </div>
  );
}

export function ScrollExpand(props: ScrollExpandProps) {
  return (
    <EffectErrorBoundary fallback={<div className="p-6 text-sm text-zinc-300">{props.children}</div>}>
      <RawScrollExpand {...props} />
    </EffectErrorBoundary>
  );
}

export function ElectricBorder(props: ElectricBorderProps) {
  const { ref, active } = useIsActiveInViewport();
  return (
    <div ref={ref} className="h-full w-full">
      <EffectErrorBoundary
        fallback={
          <div
            className={`rounded-2xl border border-orange-500/35 bg-[#111317] ${props.className ?? ''}`}
            style={props.style}
          >
            {props.children}
          </div>
        }
      >
        <RawElectricBorder
          strands={2}
          arcs={0}
          flicker={0.2}
          speed={0.65}
          {...props}
          active={props.active !== undefined ? props.active && active : active}
        >
          <div className="relative z-10 h-full w-full">{props.children}</div>
        </RawElectricBorder>
      </EffectErrorBoundary>
    </div>
  );
}

export function SplashCursor(props: SplashCursorProps) {
  return (
    <EffectErrorBoundary fallback={null}>
      <RawSplashCursor {...props} />
    </EffectErrorBoundary>
  );
}

export function FallingText(props: FallingTextProps) {
  return (
    <EffectErrorBoundary fallback={<div className={props.className}>{props.text}</div>}>
      <RawFallingText {...props} />
    </EffectErrorBoundary>
  );
}

export function LatticeLoader(props: LatticeLoaderProps) {
  return (
    <EffectErrorBoundary fallback={<span className="text-xs text-orange-400">{props.label ?? 'Working'}</span>}>
      <RawLatticeLoader {...props} />
    </EffectErrorBoundary>
  );
}

export function GhostFibers(props: GhostFibersProps) {
  const { ref, active } = useIsActiveInViewport();
  return (
    <div ref={ref} className="h-full w-full">
      <EffectErrorBoundary
        fallback={
          <div className="h-full w-full bg-[radial-gradient(ellipse_at_top,_rgba(224,122,56,0.12),transparent_60%)]" />
        }
      >
        <RawGhostFibers
          dpr={1}
          layers={2}
          threads={32}
          particles={0.18}
          sparkle={0.2}
          grain={0}
          {...props}
          paused={props.paused ?? !active}
        />
      </EffectErrorBoundary>
    </div>
  );
}
