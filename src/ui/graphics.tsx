'use client';

import { Component, type ReactNode } from 'react';

export function supportsWebGL() {
  const config = navigator as Navigator & { connection?: { saveData?: boolean }; deviceMemory?: number };
  if (config.connection?.saveData || (config.deviceMemory ?? 8) < 4) return false;
  try {
    const gl = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true });
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return Boolean(gl);
  } catch {
    return false;
  }
}

export class SceneGuard extends Component<{ children: ReactNode; onFailure: () => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onFailure(); }
  render() { return this.state.failed ? null : this.props.children; }
}
