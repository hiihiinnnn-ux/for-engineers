'use client';

import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { Group, MathUtils, Object3D, Vector3, type Vector3Tuple } from 'three';
import { TurbineGeometry } from './turbine-geometry';

const lineColor = '#4c9dff';
const sites: Vector3Tuple[] = [[-4.4,0,-2.4],[1.75,0,-3.6],[5,0,-6],[-1.7,0,-8.5]];
const arrayPositions = Array.from({ length: 15 }, (_, i) => [((i % 3) - 1) * 2.48, .66, 3 - Math.floor(i / 3) * 1.45] as Vector3Tuple);
const constellation: Vector3Tuple[] = [[0, 2.5, 0], [-2, 3.8, 0], [1.9, 4.15, -.25], [2.9, 2.25, -.4],
  [-2.55, 1.55, .25], [1.84, .8, .7], [-.7, 4.95, -.5], [-.2, 1.27, 1.5]];

function SceneObjects({ time, onLoss }: { time: RefObject<number>; onLoss: () => void }) {
  const { gl } = useThree();
  const deck = useRef<Group>(null);
  const panels = useRef<(Group | null)[]>([]);
  const network = useRef<Group>(null);
  const nodes = useRef<(Object3D | null)[]>([]);
  const starlight = useRef<Group>(null);
  const tracks = useRef<Group>(null);
  const view = useMemo(() => new Vector3(), []);
  const meshLinks = useMemo(() => Float32Array.from(constellation.slice(1).flatMap((p, i) =>
    [...constellation[0], ...p, ...p, ...constellation[i === constellation.length - 2 ? 1 : i + 2]])), []);
  const stars = useMemo(() => Float32Array.from({ length: 780 }, (_, i) => {
    const noise = Math.sin((i + 7) * 17.219) * 12463.43;
    return (noise - Math.floor(noise) - .5) * (i % 3 === 1 ? 16 : 42);
  }), []);

  useEffect(() => {
    const canvas = gl.domElement;
    const fail = (event: Event) => { event.preventDefault(); onLoss(); };
    canvas.addEventListener('webglcontextlost', fail);
    return () => canvas.removeEventListener('webglcontextlost', fail);
  }, [gl, onLoss]);

  useFrame(({ camera, size }) => {
    const t = time.current;
    const build = MathUtils.smoothstep(t, .85, 4.4);
    const flight = MathUtils.smoothstep(t, 3.25, 9.2);
    const reveal = MathUtils.smoothstep(t, 9, 12.3);
    const handover = MathUtils.smoothstep(t, 13.2, 18);
    const close = size.width / size.height < .8 ? 1.1 : 0;
    camera.position.set(6.5 - 14.2 * flight + 9.0 * reveal, 6.8 - 4.4 * flight + 3.7 * reveal, 12 + close - 10 * flight + 9 * reveal - 3 * handover);
    view.set(-.3 + 1.2 * flight - .9 * reveal, .35 + 1.32 * build + 1.35 * reveal, -.3 - 3.1 * flight + 3.5 * reveal);
    camera.lookAt(view);
    if (deck.current) {
      deck.current.visible = build > 0.0001;
      deck.current.position.y = -4 * (1 - build) - reveal * 2.5;
      deck.current.rotation.y = .19 * (1 - build) - .35 * reveal;
    }
    if (tracks.current) {
      tracks.current.visible = build > .32 && reveal < .99;
      tracks.current.position.z = (t * 1.35) % .7;
    }
    panels.current.forEach((panel, i) => {
      if (!panel) return;
      const edited = MathUtils.smoothstep(t, 1.45 + .085 * i, 3.5 + .085 * i);
      panel.visible = edited > 0.0001;
      panel.scale.setScalar(Math.max(.001, edited));
      panel.position.y = arrayPositions[i][1] + (1 - edited) * (2 + (i % 3) * .2);
      panel.rotation.x = -.27 + .23 * (1 - edited) + .09 * Math.sin(t * 1.55 + i * .52) * flight;
    });
    if (network.current) {
      network.current.visible = reveal > .03;
      network.current.rotation.y = 2.7 * (1 - reveal) + t * .11;
      network.current.rotation.z = -.46 * (1 - reveal) + .36 * handover;
      network.current.scale.setScalar(Math.max(.001, reveal * (1 + 1.7 * handover)));
      network.current.position.z = -5 * (1 - reveal) - handover * 2;
    }
    nodes.current.forEach((node, i) => node?.scale.setScalar(.6 + (Math.sin(t * 4.2 + i * .8) + 1) * .33));
    if (starlight.current) {
      starlight.current.position.z = t * .65;
      starlight.current.rotation.z = t * .028;
    }
  });

  return <>
    <fog attach="fog" args={['#101d36', 12, 38]} />
    <ambientLight intensity={.88} color="#b6d2f0" />
    <directionalLight intensity={3.7} position={[3, 10, 7]} color="#9ad2ff" />
    <pointLight position={[-4, 5, -4]} intensity={220} distance={22} color="#3264f9" />
    <pointLight position={[4, 2, -4.5]} intensity={160} distance={18} color="#e73c68" />
    <group ref={starlight}><points position-z={-12}>
      <bufferGeometry><bufferAttribute attach="attributes-position" args={[stars, 3]} /></bufferGeometry>
      <pointsMaterial color="#78c3ff" size={.045} transparent opacity={.75} depthWrite={false} />
    </points></group>
    <group ref={deck} visible={false}>
      <gridHelper args={[36, 37, '#4583e0', '#193569']} position-y={-.04} />
      <mesh position={[0,-.22,-3]}><boxGeometry args={[11,.4,15]} /><meshStandardMaterial color="#1b2e48" metalness={.65} roughness={.3} transparent opacity={.82} /></mesh>
      {[-5.55,0,5.55].map(x => <mesh key={x} position={[x,.02,-3]}><boxGeometry args={[.033,.04,15]} /><meshBasicMaterial color={x === 5.55 ? '#bc4268' : '#388aff'} /></mesh>)}
      <group ref={tracks}>
        {[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14].map(i => <mesh key={i} position={[-.28,.08,4.5 - i * .7]}><boxGeometry args={[.024,.025,.29]} /><meshBasicMaterial color="#78d5ff" /></mesh>)}
      </group>
      {arrayPositions.map((position,i) => <group key={i} position={position} ref={node => { panels.current[i] = node; }}>
        <mesh><boxGeometry args={[1.91,.09,1.12]} /><meshStandardMaterial color="#184e91" emissive="#112f74" emissiveIntensity={.61} metalness={.68} roughness={.25} /></mesh>
        <gridHelper args={[1.11, 5, '#8ad1ff', '#6294c4']} position-y={.05} scale-x={1.7}/>
      </group>)}
      {sites.map((position,i) => <group key={i} position={position} scale={.82 + .12 * (i % 3)}><TurbineGeometry speed={1.27} yaw={.23} phase={i * .7} /></group>)}
      {[-4.8,4.8].map(x => <group key={x} position={[x, 0, -6.9]}>
        <mesh position-y={1.05}><boxGeometry args={[.15,2.1,.19]} /><meshStandardMaterial color="#8fb0cd" metalness={.55} /></mesh>
        <mesh position-y={1.88}><boxGeometry args={[1.4,.09,.14]} /><meshStandardMaterial color="#7badd6" /></mesh>
        <mesh position-y={2.13}><sphereGeometry args={[.069,8,8]} /><meshBasicMaterial color="#f26488" /></mesh>
      </group>)}
      <mesh position={[0, 1.88, -6.9]}><boxGeometry args={[10.8,.013,.013]} /><meshBasicMaterial color={lineColor} /></mesh>
    </group>
    <group ref={network} visible={false}>
      <lineSegments><bufferGeometry><bufferAttribute attach="attributes-position" args={[meshLinks,3]} /></bufferGeometry><lineBasicMaterial color="#83cdff" transparent opacity={.81} /></lineSegments>
      {constellation.map((p,i) => <mesh key={i} position={p} ref={node => { nodes.current[i] = node; }}>
        <icosahedronGeometry args={[i === 0 ? .28 : .095, 0]} /><meshBasicMaterial color={i === 3 || i === 5 ? '#fd7190' : '#9edbff'} />
      </mesh>)}
      {[0,.7,1.4].map(rotation => <mesh key={rotation} rotation={[.56,rotation,.2]} position-y={2.6}>
        <torusGeometry args={[2.9,.009,4,48]} /><meshBasicMaterial color="#70adff" transparent opacity={.43} />
      </mesh>)}
    </group>
  </>;
}

export default function Scene({ time, paused, onLoss }: { time: RefObject<number>; paused: boolean; onLoss: () => void }) {
  return <div className="intro-webgl"><Canvas camera={{ fov: 51, near: .15, far: 75 }} dpr={[1, 1.25]} frameloop={paused ? 'never' : 'always'}
    gl={{ alpha: true, antialias: false, powerPreference: 'low-power' }}><SceneObjects time={time} onLoss={onLoss} /></Canvas></div>;
}
