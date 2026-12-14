'use client';

import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { Color, Group, Vector3 } from 'three';

function Turbine({ x, z, phase }: { x: number; z: number; phase: number }) {
  const blades = useRef<Group>(null);
  useFrame(state => { if (blades.current) blades.current.rotation.z = state.clock.elapsedTime * 1.1 + phase; });
  return <group position={[x, 0, z]}>
    <mesh position={[0, 2.6, 0]}><cylinderGeometry args={[0.09, 0.19, 5.2, 8]} /><meshStandardMaterial color="#9aafcd" metalness={0.38} /></mesh>
    <mesh position={[0, 5.25, 0.07]}><boxGeometry args={[0.35, 0.3, 0.57]} /><meshStandardMaterial color="#b6cce7" /></mesh>
    <group ref={blades} position={[0, 5.25, 0.39]}>
      {[0, 1, 2].map(i => <group key={i} rotation={[0, 0, i * Math.PI * 2 / 3]}>
        <mesh position={[0, 1.28, 0]}><boxGeometry args={[0.16, 2.5, 0.05]} /><meshStandardMaterial color="#c3dafa" /></mesh>
      </group>)}
    </group>
  </group>;
}

function SolarRows() {
  return <group>
    {Array.from({ length: 24 }, (_, index) => {
      const x = (index % 6 - 2.5) * 2.7;
      const z = -20 + Math.floor(index / 6) * 3.25;
      return <group key={index} position={[x, 0.65, z]} rotation={[-0.32, 0, 0]}>
        <mesh><boxGeometry args={[2.3, 0.08, 1.5]} /><meshStandardMaterial color="#183f86" metalness={0.43} roughness={0.38} emissive="#091f4c" /></mesh>
        <gridHelper args={[1.45, 6, '#5888b9', '#385e8f']} position={[0, 0.05, 0]} scale={[1.58, 1, 1]} />
      </group>;
    })}
  </group>;
}

function SceneObjects({ time, onLoss }: { time: RefObject<number>; onLoss: () => void }) {
  const { gl } = useThree();
  const target = useMemo(() => new Vector3(), []);
  const field = useRef<Group>(null);
  const particles = useMemo(() => Float32Array.from({ length: 900 }, (_, i) => {
    const n = Math.sin((i + 11) * 23.372) * 19288.332;
    return (n - Math.floor(n) - 0.5) * (i % 3 === 1 ? 14 : 65);
  }), []);
  useEffect(() => {
    const canvas = gl.domElement;
    const fail = (event: Event) => { event.preventDefault(); onLoss(); };
    canvas.addEventListener('webglcontextlost', fail);
    return () => canvas.removeEventListener('webglcontextlost', fail);
  }, [gl, onLoss]);

  useFrame(state => {
    const t = time.current;
    const emergence = Math.min(1, t / 4);
    const travel = Math.min(1, Math.max(0, (t - 4) / 5));
    const raise = Math.min(1, Math.max(0, (t - 9) / 4));
    const exit = Math.min(1, Math.max(0, (t - 13) / 5));
    state.camera.position.set(10 * (1 - emergence) - 8 * travel + 13 * raise, 5.9 - 3.1 * emergence + 7 * raise, 16 - 24 * travel + 4 * raise - 4 * exit);
    target.set(0, 1.5 + 3 * raise, -23 - 7 * raise);
    state.camera.lookAt(target);
    if (field.current) {
      field.current.position.y = -3 * (1 - emergence);
      field.current.rotation.y = 0.12 * raise;
    }
  });

  return <>
    <fog attach="fog" args={['#0b162b', 18, 66]} />
    <ambientLight intensity={0.58} color="#809dc4" /><directionalLight intensity={2.4} position={[10, 16, -29]} color="#6da7ff" />
    <pointLight intensity={290} distance={40} position={[-8, 3, -25]} color="#326ef5" />
    <group ref={field}>
      <mesh rotation-x={-Math.PI / 2} position-y={-0.03}><planeGeometry args={[130, 118]} /><meshStandardMaterial color="#101a2c" transparent opacity={0.71} /></mesh>
      <gridHelper args={[114, 75, new Color('#387de9'), new Color('#143365')]} />
      <SolarRows />
      <Turbine x={-11} z={-20} phase={1} /><Turbine x={10} z={-22} phase={3} /><Turbine x={6} z={-34} phase={2} /><Turbine x={-17} z={-32} phase={4} />
      {[-4, 6, 16].map(x => <group key={x} position={[x, 0, -35]}>
        <mesh position-y={1.9}><boxGeometry args={[0.22, 3.8, 0.22]} /><meshStandardMaterial color="#62758c" /></mesh>
        <mesh position-y={3.2}><boxGeometry args={[3, 0.13, 0.15]} /><meshStandardMaterial color="#6487b7" /></mesh>
      </group>)}
      <mesh position={[6, 3.2, -35]}><boxGeometry args={[22, 0.025, 0.025]} /><meshBasicMaterial color="#68b9ff" /></mesh>
      <points position-z={-11}>
        <bufferGeometry><bufferAttribute attach="attributes-position" args={[particles, 3]} /></bufferGeometry>
        <pointsMaterial color="#68b9ff" size={0.075} transparent opacity={0.62} depthWrite={false} />
      </points>
    </group>
  </>;
}

export default function Scene({ time, paused, onLoss }: { time: RefObject<number>; paused: boolean; onLoss: () => void }) {
  return <div className="intro-webgl"><Canvas camera={{ fov: 51, near: 0.15, far: 110 }} dpr={[1, 1.35]} frameloop={paused ? 'never' : 'always'}
    gl={{ alpha: true, antialias: false, powerPreference: 'low-power' }}><SceneObjects time={time} onLoss={onLoss} /></Canvas></div>;
}
