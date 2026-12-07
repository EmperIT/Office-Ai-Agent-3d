import React, { useLayoutEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html, RoundedBox } from '@react-three/drei';
import * as THREE from 'three';
import { type AgentState, ZONE_COORDS } from '../../types/office';

interface Props {
  id: string;
  label: string;
  data: AgentState;
  isSelected: boolean;
  onSelect: (id: string) => void;
}

const RoleAccessory: React.FC<{ id: string }> = ({ id }) => {
  if (id === 'ceo') {
    // Golden Crown
    return (
      <group position={[0, 1.32, 0]}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.13, 0.025, 8, 24]} />
          <meshStandardMaterial color="#fbbf24" metalness={0.85} roughness={0.2} />
        </mesh>
        {[0, 1, 2, 3].map((i) => {
          const angle = (i * Math.PI) / 2;
          return (
            <mesh
              key={i}
              position={[Math.cos(angle) * 0.12, 0.06, Math.sin(angle) * 0.12]}
            >
              <coneGeometry args={[0.035, 0.1, 4]} />
              <meshStandardMaterial color="#f59e0b" metalness={0.85} roughness={0.2} />
            </mesh>
          );
        })}
      </group>
    );
  }

  if (id === 'trend_hunter') {
    // Radar Antenna
    return (
      <group position={[0.08, 1.3, -0.02]}>
        <mesh position={[0, 0.1, 0]}>
          <cylinderGeometry args={[0.015, 0.02, 0.2, 8]} />
          <meshStandardMaterial color="#94a3b8" metalness={0.7} roughness={0.3} />
        </mesh>
        <mesh position={[0, 0.22, 0.03]} rotation={[0.45, 0, 0]}>
          <coneGeometry args={[0.09, 0.07, 16, 1, true]} />
          <meshStandardMaterial color="#38bdf8" side={THREE.DoubleSide} metalness={0.6} />
        </mesh>
        <mesh position={[0, 0.24, 0.04]}>
          <sphereGeometry args={[0.028, 12, 12]} />
          <meshStandardMaterial color="#22d3ee" emissive="#22d3ee" emissiveIntensity={1.8} />
        </mesh>
      </group>
    );
  }

  if (id === 'media_director') {
    // Studio Over-Ear Headphones
    return (
      <group position={[0, 1.13, 0]}>
        <mesh position={[0, 0.16, 0]}>
          <torusGeometry args={[0.19, 0.022, 8, 24, Math.PI]} />
          <meshStandardMaterial color="#a855f7" metalness={0.5} roughness={0.3} />
        </mesh>
        <mesh position={[-0.2, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.07, 0.07, 0.05, 16]} />
          <meshStandardMaterial color="#c084fc" emissive="#9333ea" emissiveIntensity={0.4} />
        </mesh>
        <mesh position={[0.2, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.07, 0.07, 0.05, 16]} />
          <meshStandardMaterial color="#c084fc" emissive="#9333ea" emissiveIntensity={0.4} />
        </mesh>
      </group>
    );
  }

  if (id === 'fullstack_dev') {
    // AR Coding Glasses
    return (
      <group position={[0, 1.14, 0.165]}>
        <mesh>
          <boxGeometry args={[0.33, 0.075, 0.025]} />
          <meshStandardMaterial
            color="#4ade80"
            emissive="#22c55e"
            emissiveIntensity={1.2}
            transparent
            opacity={0.75}
          />
        </mesh>
        <mesh position={[-0.175, 0, -0.1]}>
          <boxGeometry args={[0.02, 0.025, 0.2]} />
          <meshStandardMaterial color="#16a34a" />
        </mesh>
        <mesh position={[0.175, 0, -0.1]}>
          <boxGeometry args={[0.02, 0.025, 0.2]} />
          <meshStandardMaterial color="#16a34a" />
        </mesh>
      </group>
    );
  }

  if (id === 'visual_artist') {
    // Neon Pink Creative Visor + Glowing Digital Drawing Tablet
    return (
      <group>
        <group position={[0, 1.14, 0.165]}>
          <mesh>
            <boxGeometry args={[0.33, 0.08, 0.025]} />
            <meshStandardMaterial
              color="#f472b6"
              emissive="#ec4899"
              emissiveIntensity={1.5}
              transparent
              opacity={0.85}
            />
          </mesh>
          <mesh position={[-0.175, 0, -0.1]}>
            <boxGeometry args={[0.02, 0.025, 0.2]} />
            <meshStandardMaterial color="#db2777" />
          </mesh>
          <mesh position={[0.175, 0, -0.1]}>
            <boxGeometry args={[0.02, 0.025, 0.2]} />
            <meshStandardMaterial color="#db2777" />
          </mesh>
        </group>
        {/* Glowing Digital Drawing Tablet */}
        <group position={[0.32, 0.72, 0.24]} rotation={[-0.35, -0.35, 0.1]}>
          <RoundedBox args={[0.26, 0.2, 0.022]} radius={0.02}>
            <meshStandardMaterial color="#1e293b" metalness={0.5} />
          </RoundedBox>
          <mesh position={[0, 0, 0.014]}>
            <planeGeometry args={[0.21, 0.15]} />
            <meshStandardMaterial color="#f472b6" emissive="#c084fc" emissiveIntensity={1.3} />
          </mesh>
        </group>
      </group>
    );
  }

  return null;
};

export const AgentAvatar: React.FC<Props> = ({ id, label, data, isSelected, onSelect }) => {
  const groupRef = useRef<THREE.Group>(null);
  const bodyRef = useRef<THREE.Group>(null);
  const leftArmRef = useRef<THREE.Group>(null);
  const rightArmRef = useRef<THREE.Group>(null);
  const targetVecRef = useRef(new THREE.Vector3());

  const tokenRatio = (data.context_tokens || 0) / 16000;
  const auraColor = tokenRatio > 0.75 ? '#ef4444' : tokenRatio > 0.4 ? '#eab308' : '#22c55e';

  const isWorking = data.status === 'WORKING';
  const isMoving = data.status === 'MOVING';
  const isWaiting = data.status === 'WAITING_APPROVAL';

  const statusColor = isMoving
    ? '#06b6d4'
    : isWorking
      ? '#eab308'
      : isWaiting
        ? '#f97316'
        : '#38bdf8';

  const suitColor = isMoving
    ? '#0891b2'
    : isWorking
      ? '#d97706'
      : isWaiting
        ? '#dc2626'
        : '#334155';

  // Snap to current desk position immediately on mount (e.g. when switching 2D Lite -> 3D)
  useLayoutEffect(() => {
    if (!groupRef.current) return;
    const activeZone =
      isMoving && data.target_zone && ZONE_COORDS[data.target_zone] ? data.target_zone : data.zone;
    const base = ZONE_COORDS[activeZone] || [0, 0, 0];
    const homeDeskOffsetX = !isMoving && id === 'visual_artist' && data.zone === 'MEDIA_STUDIO' ? 2.1 : 0;
    const offsetX = isMoving ? -0.55 : homeDeskOffsetX;
    const offsetZ = isMoving ? 0.55 : 0.15;
    groupRef.current.position.set(base[0] + offsetX, 0, base[2] + offsetZ);
  }, []);

  useFrame(({ clock }, delta) => {
    if (!groupRef.current || !bodyRef.current) return;

    const activeZone =
      isMoving && data.target_zone && ZONE_COORDS[data.target_zone] ? data.target_zone : data.zone;
    const base = ZONE_COORDS[activeZone] || [0, 0, 0];

    // Place visual_artist at the 2nd desk inside MEDIA_STUDIO
    const homeDeskOffsetX = !isMoving && id === 'visual_artist' && data.zone === 'MEDIA_STUDIO' ? 2.1 : 0;
    const offsetX = isMoving ? -0.55 : homeDeskOffsetX;
    const offsetZ = isMoving ? 0.55 : 0.15;
    targetVecRef.current.set(base[0] + offsetX, 0, base[2] + offsetZ);

    const dx = targetVecRef.current.x - groupRef.current.position.x;
    const dz = targetVecRef.current.z - groupRef.current.position.z;
    const dist = Math.hypot(dx, dz);

    const speed = isMoving ? 6.0 : 3.8;
    groupRef.current.position.lerp(targetVecRef.current, Math.min(1, delta * speed));

    const t = clock.elapsedTime;

    if (isMoving || dist > 0.25) {
      // Lean forward & face movement vector while striding
      const moveAngle = Math.atan2(dx, dz);
      bodyRef.current.rotation.y = THREE.MathUtils.lerp(bodyRef.current.rotation.y, moveAngle, delta * 10);
      bodyRef.current.rotation.x = THREE.MathUtils.lerp(bodyRef.current.rotation.x, 0.24, delta * 8);
      groupRef.current.position.y = Math.abs(Math.sin(t * 14)) * 0.1;

      if (leftArmRef.current && rightArmRef.current) {
        leftArmRef.current.rotation.x = Math.sin(t * 14) * 0.65;
        rightArmRef.current.rotation.x = -Math.sin(t * 14) * 0.65;
      }
    } else if (isWorking) {
      // Face desk monitors (-Z) and animate rapid typing
      bodyRef.current.rotation.y = THREE.MathUtils.lerp(bodyRef.current.rotation.y, Math.PI, delta * 8);
      bodyRef.current.rotation.x = THREE.MathUtils.lerp(bodyRef.current.rotation.x, 0.08, delta * 8);
      groupRef.current.position.y = 0;

      if (leftArmRef.current && rightArmRef.current) {
        leftArmRef.current.rotation.x = -0.85 + Math.sin(t * 18) * 0.22;
        rightArmRef.current.rotation.x = -0.85 + Math.cos(t * 18) * 0.22;
      }
    } else {
      // Idle stance facing camera
      bodyRef.current.rotation.y = THREE.MathUtils.lerp(bodyRef.current.rotation.y, 0, delta * 6);
      bodyRef.current.rotation.x = THREE.MathUtils.lerp(bodyRef.current.rotation.x, 0, delta * 6);
      groupRef.current.position.y = Math.sin(t * 2.2) * 0.02;

      if (leftArmRef.current && rightArmRef.current) {
        leftArmRef.current.rotation.x = THREE.MathUtils.lerp(leftArmRef.current.rotation.x, 0, delta * 8);
        rightArmRef.current.rotation.x = THREE.MathUtils.lerp(rightArmRef.current.rotation.x, 0, delta * 8);
      }
    }
  });

  const statusText = isMoving
    ? `📦 Bàn giao → ${data.target_zone || ''}`
    : isWorking
      ? '⚡ Đang làm'
      : isWaiting
        ? '⏸ Chờ duyệt'
        : '● Sẵn sàng';

  return (
    <group
      ref={groupRef}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(id);
      }}
    >
      <group ref={bodyRef}>
        {/* Legs */}
        <mesh position={[-0.1, 0.2, 0]} castShadow>
          <capsuleGeometry args={[0.075, 0.22, 6, 12]} />
          <meshStandardMaterial color="#1e293b" />
        </mesh>
        <mesh position={[0.1, 0.2, 0]} castShadow>
          <capsuleGeometry args={[0.075, 0.22, 6, 12]} />
          <meshStandardMaterial color="#1e293b" />
        </mesh>

        {/* Stylized Torso */}
        <RoundedBox args={[0.42, 0.48, 0.24]} radius={0.07} position={[0, 0.64, 0]} castShadow>
          <meshStandardMaterial color={suitColor} metalness={0.25} roughness={0.45} />
        </RoundedBox>

        {/* Glowing Chest Core */}
        <mesh position={[0, 0.66, 0.125]}>
          <boxGeometry args={[0.14, 0.14, 0.02]} />
          <meshStandardMaterial
            color={statusColor}
            emissive={statusColor}
            emissiveIntensity={isWorking || isMoving ? 1.8 : 0.7}
          />
        </mesh>

        {/* Left & Right Articulated Arms */}
        <group ref={leftArmRef} position={[-0.27, 0.82, 0]}>
          <mesh position={[0, -0.17, 0]} castShadow>
            <capsuleGeometry args={[0.06, 0.24, 6, 12]} />
            <meshStandardMaterial color="#475569" />
          </mesh>
        </group>

        <group ref={rightArmRef} position={[0.27, 0.82, 0]}>
          <mesh position={[0, -0.17, 0]} castShadow>
            <capsuleGeometry args={[0.06, 0.24, 6, 12]} />
            <meshStandardMaterial color="#475569" />
          </mesh>
        </group>

        {/* Head */}
        <RoundedBox args={[0.33, 0.31, 0.29]} radius={0.08} position={[0, 1.12, 0]} castShadow>
          <meshStandardMaterial color="#e2e8f0" roughness={0.35} />
        </RoundedBox>

        {/* Glowing Tech Visor */}
        <mesh position={[0, 1.13, 0.145]}>
          <boxGeometry args={[0.26, 0.08, 0.03]} />
          <meshStandardMaterial
            color={statusColor}
            emissive={statusColor}
            emissiveIntensity={1.4}
          />
        </mesh>

        {/* Role-specific Accessory */}
        <RoleAccessory id={id} />

        {/* Carried glowing artifact packet during MOVING handoff */}
        {isMoving && (
          <mesh position={[0, 0.68, 0.34]} castShadow>
            <boxGeometry args={[0.28, 0.2, 0.18]} />
            <meshStandardMaterial color="#38bdf8" emissive="#0284c7" emissiveIntensity={1.1} />
          </mesh>
        )}
      </group>

      {/* Ground Token Aura Ring */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]}>
        <ringGeometry args={[0.38, isSelected ? 0.62 : 0.5, 32]} />
        <meshBasicMaterial color={isSelected ? '#38bdf8' : auraColor} side={THREE.DoubleSide} />
      </mesh>

      <Html position={[0, 1.78, 0]} center distanceFactor={13} zIndexRange={[10, 0]}>
        <div
          style={{
            background: 'rgba(10, 15, 28, 0.92)',
            border: `1.5px solid ${isSelected ? '#38bdf8' : statusColor}`,
            borderRadius: '6px',
            padding: '3px 8px',
            color: '#f8fafc',
            fontSize: '11px',
            whiteSpace: 'nowrap',
            pointerEvents: 'none',
            textAlign: 'center',
          }}
        >
          <div style={{ fontWeight: 700, color: statusColor }}>{label}</div>
          <div style={{ fontSize: '9px', color: '#94a3b8' }}>
            {statusText} • {data.context_tokens}t
          </div>
        </div>
      </Html>
    </group>
  );
};
