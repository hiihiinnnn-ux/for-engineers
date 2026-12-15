'use client';

import { Canvas, useThree } from '@react-three/fiber';
import { useEffect } from 'react';
import { TurbineGeometry } from './turbine-geometry';

function WindModel({ speed, onLoss }: { speed: number; onLoss: () => void }) {
  const { gl, camera } = useThree();
  useEffect(() => {
    camera.lookAt(0, 2.1, 0);
    const canvas = gl.domElement;
    function lose(event: Event) { event.preventDefault(); onLoss(); }
    canvas.addEventListener('webglcontextlost', lose);
    return () => canvas.removeEventListener('webglcontextlost', lose);
  }, [camera, gl, onLoss]);
  return <>
    <ambientLight intensity={1.5} color="#7fadff" />
    <directionalLight position={[3, 6, 5]} intensity={3.1} color="#c8eeff" />
    <directionalLight position={[-3, 2, -4]} intensity={2.5} color="#4c81ff" />
    <TurbineGeometry yaw={-.36} speed={speed} phase={.38} />
  </>;
}

export default function WindScene({ speed, onLoss }: { speed: number; onLoss: () => void }) {
  return <Canvas dpr={[1, 1.4]} gl={{ powerPreference: 'low-power', alpha: true, antialias: true }}
    camera={{ position: [3.7, 2.8, 8.6], fov: 38 }} frameloop={speed ? 'always' : 'demand'}><WindModel speed={speed} onLoss={onLoss} /></Canvas>;
}
