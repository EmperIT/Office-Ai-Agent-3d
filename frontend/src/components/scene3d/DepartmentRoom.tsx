import React from 'react';
import { RoundedBox, Text } from '@react-three/drei';

interface Props {
  position: [number, number, number];
  size: [number, number];
  floorColor: string;
  borderColor: string;
  title: string;
  desks?: [number, number][];
  isActive?: boolean;
  isWaiting?: boolean;
}

export const DepartmentRoom: React.FC<Props> = ({
  position,
  size,
  floorColor,
  borderColor,
  title,
  desks = [],
  isActive = false,
  isWaiting = false,
}) => {
  const [w, d] = size;
  const wallHeight = 0.58;
  const lightColor = isWaiting ? '#f97316' : borderColor;
  const lightIntensity = isActive || isWaiting ? 2.8 : 0.35;
  const screenGlow = isActive ? '#38bdf8' : '#1e293b';
  const screenIntensity = isActive ? 1.35 : 0.15;

  return (
    <group position={position}>
      {/* Dedicated room point light that brightens when the department is active */}
      <pointLight
        position={[0, 2.4, 0]}
        color={lightColor}
        intensity={lightIntensity}
        distance={6.8}
        decay={2}
      />

      {/* Room Floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015, 0]} receiveShadow>
        <planeGeometry args={[w, d]} />
        <meshStandardMaterial color={floorColor} roughness={0.6} metalness={0.2} />
      </mesh>

      {/* Low Studio Partition Walls */}
      <mesh position={[0, wallHeight / 2, -d / 2]} receiveShadow castShadow>
        <boxGeometry args={[w, wallHeight, 0.12]} />
        <meshStandardMaterial color="#1e293b" metalness={0.3} roughness={0.5} />
      </mesh>
      <mesh position={[-w / 2, wallHeight / 2, 0]} receiveShadow castShadow>
        <boxGeometry args={[0.12, wallHeight, d]} />
        <meshStandardMaterial color="#1e293b" metalness={0.3} roughness={0.5} />
      </mesh>
      <mesh position={[w / 2, wallHeight / 2, 0]} receiveShadow castShadow>
        <boxGeometry args={[0.12, wallHeight, d]} />
        <meshStandardMaterial color="#1e293b" metalness={0.3} roughness={0.5} />
      </mesh>

      {/* Glowing perimeter accent strip along back wall */}
      <mesh position={[0, wallHeight + 0.02, -d / 2]}>
        <boxGeometry args={[w, 0.035, 0.13]} />
        <meshStandardMaterial
          color={borderColor}
          emissive={borderColor}
          emissiveIntensity={isActive ? 1.5 : 0.45}
        />
      </mesh>

      {/* Floor Zone Label Badge */}
      <mesh position={[-w / 2 + 1.35, 0.03, -d / 2 + 0.35]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[2.45, 0.42]} />
        <meshBasicMaterial color={borderColor} />
      </mesh>
      <Text
        position={[-w / 2 + 1.35, 0.04, -d / 2 + 0.35]}
        rotation={[-Math.PI / 2, 0, 0]}
        fontSize={0.18}
        color="#ffffff"
      >
        {title}
      </Text>

      {/* Workstations: Desk + Dual Curved Monitors + Swivel Chair */}
      {desks.map((deskPos, idx) => (
        <group key={idx} position={[deskPos[0], 0, deskPos[1]]}>
          {/* Desk Tabletop */}
          <RoundedBox args={[1.55, 0.07, 0.74]} radius={0.02} position={[0, 0.56, 0]} castShadow>
            <meshStandardMaterial color="#cbd5e1" roughness={0.35} metalness={0.15} />
          </RoundedBox>
          {/* Desk Legs */}
          <mesh position={[-0.68, 0.28, 0]} castShadow>
            <boxGeometry args={[0.06, 0.54, 0.62]} />
            <meshStandardMaterial color="#334155" metalness={0.5} />
          </mesh>
          <mesh position={[0.68, 0.28, 0]} castShadow>
            <boxGeometry args={[0.06, 0.54, 0.62]} />
            <meshStandardMaterial color="#334155" metalness={0.5} />
          </mesh>

          {/* Keyboard / Desk Mat */}
          <mesh position={[0, 0.6, 0.14]}>
            <boxGeometry args={[0.56, 0.015, 0.2]} />
            <meshStandardMaterial color="#0f172a" />
          </mesh>

          {/* Dual Curved Monitor Stand */}
          <mesh position={[0, 0.68, -0.22]}>
            <cylinderGeometry args={[0.03, 0.04, 0.22, 8]} />
            <meshStandardMaterial color="#1e293b" metalness={0.6} />
          </mesh>

          {/* Left Angled Monitor */}
          <group position={[-0.33, 0.84, -0.17]} rotation={[0, 0.26, 0]}>
            <mesh castShadow>
              <boxGeometry args={[0.58, 0.34, 0.035]} />
              <meshStandardMaterial color="#0f172a" />
            </mesh>
            <mesh position={[0, 0, 0.02]}>
              <planeGeometry args={[0.53, 0.29]} />
              <meshStandardMaterial
                color={screenGlow}
                emissive={screenGlow}
                emissiveIntensity={screenIntensity}
              />
            </mesh>
          </group>

          {/* Right Angled Monitor */}
          <group position={[0.33, 0.84, -0.17]} rotation={[0, -0.26, 0]}>
            <mesh castShadow>
              <boxGeometry args={[0.58, 0.34, 0.035]} />
              <meshStandardMaterial color="#0f172a" />
            </mesh>
            <mesh position={[0, 0, 0.02]}>
              <planeGeometry args={[0.53, 0.29]} />
              <meshStandardMaterial
                color={screenGlow}
                emissive={screenGlow}
                emissiveIntensity={screenIntensity}
              />
            </mesh>
          </group>

          {/* Swivel Office Chair */}
          <group position={[0, 0, 0.64]}>
            {/* Chair Base */}
            <mesh position={[0, 0.04, 0]}>
              <cylinderGeometry args={[0.24, 0.26, 0.04, 5]} />
              <meshStandardMaterial color="#334155" metalness={0.6} />
            </mesh>
            {/* Gas Lift Stem */}
            <mesh position={[0, 0.18, 0]}>
              <cylinderGeometry args={[0.035, 0.035, 0.26, 12]} />
              <meshStandardMaterial color="#64748b" metalness={0.8} />
            </mesh>
            {/* Seat Cushion */}
            <RoundedBox args={[0.42, 0.07, 0.42]} radius={0.025} position={[0, 0.33, 0]} castShadow>
              <meshStandardMaterial color="#1e293b" roughness={0.6} />
            </RoundedBox>
            {/* Ergonomic Backrest */}
            <RoundedBox
              args={[0.38, 0.46, 0.06]}
              radius={0.025}
              position={[0, 0.58, 0.19]}
              castShadow
            >
              <meshStandardMaterial color="#0f172a" roughness={0.5} />
            </RoundedBox>
          </group>
        </group>
      ))}
    </group>
  );
};
