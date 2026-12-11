import React, { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { RoundedBox, Text } from '@react-three/drei';
import * as THREE from 'three';

interface Props {
  position: [number, number, number];
  size: [number, number];
  floorColor: string;
  accentColor: string;
  title: string;
  metricText?: string;
  desks?: [number, number][];
  isActive?: boolean;
  isWaiting?: boolean;
  hasWarning?: boolean;
  variant?: 'standard' | 'hologram' | 'booths';
}

const HologramCore: React.FC<{ isActive: boolean }> = ({ isActive }) => {
  const ring1Ref = useRef<THREE.Mesh>(null);
  const ring2Ref = useRef<THREE.Mesh>(null);
  const orbRef = useRef<THREE.Mesh>(null);

  useFrame(({ clock }, delta) => {
    const t = clock.elapsedTime;
    const speed = isActive ? 1.8 : 0.65;
    if (ring1Ref.current) {
      ring1Ref.current.rotation.z += delta * speed;
    }
    if (ring2Ref.current) {
      ring2Ref.current.rotation.y += delta * speed * 0.8;
      ring2Ref.current.rotation.x = Math.sin(t * 0.9) * 0.35 + 0.5;
    }
    if (orbRef.current) {
      orbRef.current.position.y = 0.72 + Math.sin(t * 2.2) * 0.08;
      orbRef.current.rotation.y += delta * 0.9;
    }
  });

  return (
    <group position={[-0.9, 0, 0.2]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.025, 0]} receiveShadow>
        <boxGeometry args={[2.45, 2.45, 0.03]} />
        <meshStandardMaterial color="#0b172a" roughness={0.25} metalness={0.6} />
      </mesh>
      <mesh ref={ring1Ref} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.048, 0]}>
        <ringGeometry args={[0.82, 0.92, 48]} />
        <meshStandardMaterial
          color="#22d3ee"
          emissive="#06b6d4"
          emissiveIntensity={isActive ? 2.4 : 1.1}
          side={THREE.DoubleSide}
        />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.046, 0]}>
        <ringGeometry args={[0.5, 0.56, 36]} />
        <meshStandardMaterial
          color="#38bdf8"
          emissive="#0284c7"
          emissiveIntensity={isActive ? 2.0 : 0.9}
          side={THREE.DoubleSide}
        />
      </mesh>
      <mesh ref={orbRef} position={[0, 0.72, 0]}>
        <icosahedronGeometry args={[0.24, 1]} />
        <meshStandardMaterial
          color="#67e8f9"
          emissive="#06b6d4"
          emissiveIntensity={isActive ? 2.0 : 1.0}
          wireframe
        />
      </mesh>
      <mesh ref={ring2Ref} position={[0, 0.72, 0]}>
        <torusGeometry args={[0.42, 0.018, 12, 36]} />
        <meshStandardMaterial
          color="#22d3ee"
          emissive="#22d3ee"
          emissiveIntensity={isActive ? 1.8 : 0.8}
        />
      </mesh>
    </group>
  );
};

const AcousticBooths: React.FC<{ isActive: boolean }> = ({ isActive }) => (
  <group position={[0.9, 0, 0.85]}>
    {[-0.65, 0.65].map((bx, idx) => (
      <group key={idx} position={[bx, 0, 0]}>
        <mesh position={[0, 0.04, 0]} receiveShadow>
          <boxGeometry args={[1.04, 0.06, 1.04]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.4} />
        </mesh>
        <mesh position={[0, 1.44, 0]} castShadow>
          <boxGeometry args={[1.04, 0.07, 1.04]} />
          <meshStandardMaterial color="#ffffff" roughness={0.35} />
        </mesh>
        {[
          [-0.48, -0.48],
          [0.48, -0.48],
          [-0.48, 0.48],
          [0.48, 0.48],
        ].map(([px, pz], pIdx) => (
          <mesh key={pIdx} position={[px, 0.74, pz]}>
            <boxGeometry args={[0.045, 1.38, 0.045]} />
            <meshStandardMaterial color="#cbd5e1" />
          </mesh>
        ))}
        <mesh position={[0, 0.74, -0.48]}>
          <planeGeometry args={[0.94, 1.34]} />
          <meshStandardMaterial color="#e0f2fe" transparent opacity={0.28} side={THREE.DoubleSide} />
        </mesh>
        <mesh position={[-0.48, 0.74, 0]} rotation={[0, Math.PI / 2, 0]}>
          <planeGeometry args={[0.94, 1.34]} />
          <meshStandardMaterial color="#e0f2fe" transparent opacity={0.28} side={THREE.DoubleSide} />
        </mesh>
        <mesh position={[0, 0.44, -0.14]}>
          <cylinderGeometry args={[0.02, 0.03, 0.82, 8]} />
          <meshStandardMaterial color="#334155" metalness={0.7} />
        </mesh>
        <mesh position={[0, 0.9, -0.14]}>
          <capsuleGeometry args={[0.045, 0.08, 6, 10]} />
          <meshStandardMaterial
            color={isActive ? '#06b6d4' : '#475569'}
            emissive={isActive ? '#06b6d4' : '#000000'}
            emissiveIntensity={isActive ? 1.2 : 0}
          />
        </mesh>
      </group>
    ))}
  </group>
);

export const DepartmentRoom: React.FC<Props> = ({
  position,
  size,
  floorColor,
  accentColor,
  title,
  metricText,
  desks = [],
  isActive = false,
  isWaiting = false,
  hasWarning = false,
  variant = 'standard',
}) => {
  const [w, d] = size;
  const glassH = 0.92;
  const dotColor = isWaiting ? '#f97316' : hasWarning ? '#ef4444' : isActive ? '#22c55e' : accentColor;
  const screenGlow = isActive ? '#38bdf8' : '#2563eb';
  const screenIntensity = isActive ? 1.15 : 0.35;
  const plateLabel = metricText ? `${title.toUpperCase()}  •  ${metricText}` : title.toUpperCase();

  return (
    <group position={position}>
      {isActive && (
        <pointLight position={[0, 2.2, 0]} color={accentColor} intensity={1.5} distance={6.0} decay={2} />
      )}

      {/* Room Floor Accent */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.016, 0]} receiveShadow>
        <planeGeometry args={[w - 0.08, d - 0.08]} />
        <meshStandardMaterial color={floorColor} roughness={0.75} metalness={0.05} />
      </mesh>

      {/* Glass Partition Walls */}
      <mesh position={[0, glassH / 2, -d / 2]}>
        <boxGeometry args={[w, glassH, 0.03]} />
        <meshStandardMaterial color="#bae6fd" transparent opacity={0.2} roughness={0.15} />
      </mesh>
      <mesh position={[0, glassH + 0.02, -d / 2]}>
        <boxGeometry args={[w, 0.035, 0.05]} />
        <meshStandardMaterial color={isActive ? accentColor : '#64748b'} metalness={0.4} />
      </mesh>

      <mesh position={[-w / 2, glassH / 2, 0]}>
        <boxGeometry args={[0.03, glassH, d]} />
        <meshStandardMaterial color="#bae6fd" transparent opacity={0.18} roughness={0.15} />
      </mesh>
      <mesh position={[-w / 2, glassH + 0.02, 0]}>
        <boxGeometry args={[0.05, 0.035, d]} />
        <meshStandardMaterial color={isActive ? accentColor : '#64748b'} metalness={0.4} />
      </mesh>

      <mesh position={[w / 2, glassH / 2, 0]}>
        <boxGeometry args={[0.03, glassH, d]} />
        <meshStandardMaterial color="#bae6fd" transparent opacity={0.18} roughness={0.15} />
      </mesh>
      <mesh position={[w / 2, glassH + 0.02, 0]}>
        <boxGeometry args={[0.05, 0.035, d]} />
        <meshStandardMaterial color={isActive ? accentColor : '#64748b'} metalness={0.4} />
      </mesh>

      {[
        [-w / 2, -d / 2],
        [w / 2, -d / 2],
        [-w / 2, d / 2],
        [w / 2, d / 2],
      ].map(([cx, cz], i) => (
        <mesh key={i} position={[cx, glassH / 2, cz]}>
          <boxGeometry args={[0.055, glassH + 0.04, 0.055]} />
          <meshStandardMaterial color="#475569" metalness={0.5} />
        </mesh>
      ))}

      {/* Clean Floor-Mounted Architectural Zone Nameplate (Zero floating clutter!) */}
      <group position={[0, 0.03, d / 2 - 0.22]} rotation={[-Math.PI / 2, 0, 0]}>
        <RoundedBox args={[Math.min(w - 0.5, 3.6), 0.36, 0.02]} radius={0.04}>
          <meshStandardMaterial color="#ffffff" roughness={0.4} />
        </RoundedBox>
        <mesh position={[-(Math.min(w - 0.5, 3.6) / 2) + 0.2, 0, 0.015]}>
          <circleGeometry args={[0.065, 14]} />
          <meshBasicMaterial color={dotColor} />
        </mesh>
        <Text
          position={[0.08, 0, 0.016]}
          fontSize={0.14}
          color="#0f172a"
          anchorX="center"
          anchorY="middle"
          maxWidth={Math.min(w - 0.85, 3.2)}
        >
          {plateLabel}
        </Text>
      </group>

      {variant === 'hologram' && <HologramCore isActive={isActive} />}
      {variant === 'booths' && <AcousticBooths isActive={isActive} />}

      {/* Workstations */}
      {desks.map((deskPos, idx) => (
        <group key={idx} position={[deskPos[0], 0, deskPos[1]]}>
          <RoundedBox args={[1.5, 0.065, 0.72]} radius={0.02} position={[0, 0.56, 0]} castShadow receiveShadow>
            <meshStandardMaterial color="#f8fafc" roughness={0.35} />
          </RoundedBox>
          <mesh position={[-0.65, 0.28, 0]} castShadow>
            <boxGeometry args={[0.05, 0.54, 0.58]} />
            <meshStandardMaterial color="#64748b" metalness={0.4} />
          </mesh>
          <mesh position={[0.65, 0.28, 0]} castShadow>
            <boxGeometry args={[0.05, 0.54, 0.58]} />
            <meshStandardMaterial color="#64748b" metalness={0.4} />
          </mesh>
          <mesh position={[0, 0.598, 0.14]}>
            <boxGeometry args={[0.56, 0.012, 0.2]} />
            <meshStandardMaterial color="#334155" />
          </mesh>
          <mesh position={[0, 0.68, -0.22]}>
            <cylinderGeometry args={[0.025, 0.035, 0.22, 8]} />
            <meshStandardMaterial color="#475569" metalness={0.5} />
          </mesh>

          <group position={[-0.31, 0.84, -0.17]} rotation={[0, 0.22, 0]}>
            <mesh castShadow>
              <boxGeometry args={[0.54, 0.33, 0.03]} />
              <meshStandardMaterial color="#1e293b" />
            </mesh>
            <mesh position={[0, 0, 0.018]}>
              <planeGeometry args={[0.49, 0.28]} />
              <meshStandardMaterial
                color={screenGlow}
                emissive={screenGlow}
                emissiveIntensity={screenIntensity}
              />
            </mesh>
          </group>

          <group position={[0.31, 0.84, -0.17]} rotation={[0, -0.22, 0]}>
            <mesh castShadow>
              <boxGeometry args={[0.54, 0.33, 0.03]} />
              <meshStandardMaterial color="#1e293b" />
            </mesh>
            <mesh position={[0, 0, 0.018]}>
              <planeGeometry args={[0.49, 0.28]} />
              <meshStandardMaterial
                color={screenGlow}
                emissive={screenGlow}
                emissiveIntensity={screenIntensity}
              />
            </mesh>
          </group>

          <group position={[0, 0, 0.6]}>
            <mesh position={[0, 0.04, 0]}>
              <cylinderGeometry args={[0.23, 0.25, 0.035, 5]} />
              <meshStandardMaterial color="#475569" metalness={0.6} />
            </mesh>
            <mesh position={[0, 0.18, 0]}>
              <cylinderGeometry args={[0.03, 0.03, 0.26, 10]} />
              <meshStandardMaterial color="#64748b" metalness={0.7} />
            </mesh>
            <RoundedBox args={[0.42, 0.07, 0.4]} radius={0.025} position={[0, 0.33, 0]} castShadow>
              <meshStandardMaterial color="#2563eb" roughness={0.55} />
            </RoundedBox>
            <RoundedBox args={[0.38, 0.44, 0.06]} radius={0.025} position={[0, 0.57, 0.18]} castShadow>
              <meshStandardMaterial color="#1d4ed8" roughness={0.5} />
            </RoundedBox>
          </group>
        </group>
      ))}
    </group>
  );
};
