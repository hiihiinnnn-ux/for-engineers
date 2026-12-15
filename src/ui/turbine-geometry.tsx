'use client';

import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { Group, Shape, type Vector3Tuple } from 'three';

export function TurbineGeometry({ position = [0, 0, 0], yaw = 0, speed, phase = 0 }: {
  position?: Vector3Tuple; yaw?: number; speed: number; phase?: number;
}) {
  const blades = useRef<Group>(null);
  const blade = useMemo(() => {
    const shape = new Shape();
    shape.moveTo(-.09, -.09);
    shape.bezierCurveTo(-.23, .28, -.14, .98, .026, 1.8);
    shape.bezierCurveTo(.095, 1.67, .19, .68, .14, .31);
    shape.lineTo(.075, -.07);
    shape.closePath();
    return shape;
  }, []);
  useFrame((_, delta) => { if (blades.current) blades.current.rotation.z += Math.min(delta, .05) * speed; });
  return <group position={position} rotation-y={yaw}>
    <mesh position-y={1.3}><cylinderGeometry args={[.055, .15, 2.6, 10]} /><meshStandardMaterial color="#8da8c1" metalness={.45} roughness={.29} /></mesh>
    <mesh position={[0, 2.62, -.05]}><boxGeometry args={[.27, .21, .54]} /><meshStandardMaterial color="#c7dbeb" metalness={.55} roughness={.35} /></mesh>
    <group ref={blades} rotation-z={phase} position={[0, 2.62, .248]}>
      {[0, 1, 2].map(i => <mesh key={i} rotation-z={i * Math.PI * 2 / 3}><extrudeGeometry args={[blade, { depth: .025, bevelEnabled: false, curveSegments: 8 }]} />
        <meshStandardMaterial color="#d5e9fd" metalness={.42} roughness={.32} /></mesh>)}
      <mesh position-z={.08}><sphereGeometry args={[.127, 12, 8]} /><meshStandardMaterial color="#86d4ff" metalness={.5} /></mesh>
    </group>
  </group>;
}
