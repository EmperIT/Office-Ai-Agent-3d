import React, { useLayoutEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html, RoundedBox } from '@react-three/drei';
import * as THREE from 'three';
import { AGENT_META, type AgentMetadata, type AgentState, ZONE_COORDS } from '../../types/office';

interface Props {
  id: string;
  label: string;
  data: AgentState;
  isSelected: boolean;
  onSelect: (id: string) => void;
  zoneCoords?: Record<string, [number, number, number]>;
  agentMeta?: AgentMetadata;
}

function getAgentDeskOffset(id: string, zone: string, isMoving: boolean): [number, number] {
  if (isMoving) return [-0.55, 0.55];
  if (id === 'ceo' && zone === 'AI_CORE') return [1.15, -0.55];
  if (id === 'visual_artist' && zone === 'CREATIVE_STUDIO') return [1.2, 0.05];
  if (id === 'media_director' && zone === 'CREATIVE_STUDIO') return [-1.2, 0.05];
  if (id === 'video_editor' && zone === 'PUBLISH_CENTER') return [-1.35, 0.05];
  if (id === 'capcut_producer' && zone === 'PUBLISH_CENTER') return [1.35, 0.05];
  if (id === 'voice_producer' && zone === 'VOICE_LAB') return [-0.65, -0.55];
  if (id === 'dev_architect' && zone === 'DEV_CORE') return [1.15, -0.55];
  return [0, 0.08];
}

const RoleProp: React.FC<{ id: string }> = ({ id }) => {
  if (id === 'voice_producer') {
    return (
      <group position={[0, 1.14, 0]}>
        <mesh position={[0, 0.15, 0]}>
          <torusGeometry args={[0.17, 0.018, 8, 24, Math.PI]} />
          <meshStandardMaterial color="#0f172a" />
        </mesh>
        <mesh position={[-0.18, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.055, 0.055, 0.04, 14]} />
          <meshStandardMaterial color="#06b6d4" />
        </mesh>
        <mesh position={[0.18, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.055, 0.055, 0.04, 14]} />
          <meshStandardMaterial color="#06b6d4" />
        </mesh>
      </group>
    );
  }
  if (id === 'visual_artist') {
    return (
      <mesh position={[0.28, 0.72, 0.2]} rotation={[-0.35, -0.3, 0]}>
        <boxGeometry args={[0.22, 0.16, 0.018]} />
        <meshStandardMaterial color="#ec4899" emissive="#f472b6" emissiveIntensity={0.45} />
      </mesh>
    );
  }
  if (id === 'capcut_producer') {
    return (
      <mesh position={[-0.28, 0.74, 0.22]} rotation={[-0.2, 0.25, 0]}>
        <boxGeometry args={[0.24, 0.16, 0.022]} />
        <meshStandardMaterial color="#0d9488" emissive="#14b8a6" emissiveIntensity={0.5} />
      </mesh>
    );
  }
  return null;
};

export const AgentAvatar: React.FC<Props> = ({
  id,
  label,
  data,
  isSelected,
  onSelect,
  zoneCoords = ZONE_COORDS,
  agentMeta,
}) => {
  const groupRef = useRef<THREE.Group>(null);
  const bodyRef = useRef<THREE.Group>(null);
  const leftArmRef = useRef<THREE.Group>(null);
  const rightArmRef = useRef<THREE.Group>(null);
  const targetVecRef = useRef(new THREE.Vector3());

  const meta = agentMeta || AGENT_META[id] || {
    name: label,
    role: '',
    color: '#2563eb',
    hairColor: '#1e293b',
    shirtColor: '#2563eb',
  };

  const isWorking = data.status === 'WORKING';
  const isMoving = data.status === 'MOVING';
  const isWaiting = data.status === 'WAITING_APPROVAL';

  const statusColor = isMoving
    ? '#06b6d4'
    : isWorking
      ? '#16a34a'
      : isWaiting
        ? '#f97316'
        : '#3b82f6';

  const initializedPosRef = useRef(false);
  useLayoutEffect(() => {
    if (!groupRef.current || initializedPosRef.current) return;
    initializedPosRef.current = true;
    const activeZone =
      isMoving && data.target_zone && zoneCoords[data.target_zone] ? data.target_zone : data.zone;
    const base = zoneCoords[activeZone] || [0, 0, 0];
    const [offsetX, offsetZ] = getAgentDeskOffset(id, data.zone, isMoving);
    groupRef.current.position.set(base[0] + offsetX, 0, base[2] + offsetZ);
  }, [data.target_zone, data.zone, id, isMoving, zoneCoords]);

  useFrame(({ clock }, delta) => {
    if (!groupRef.current || !bodyRef.current) return;

    const activeZone =
      isMoving && data.target_zone && zoneCoords[data.target_zone] ? data.target_zone : data.zone;
    const base = zoneCoords[activeZone] || [0, 0, 0];
    const [offsetX, offsetZ] = getAgentDeskOffset(id, data.zone, isMoving);

    targetVecRef.current.set(base[0] + offsetX, 0, base[2] + offsetZ);

    const dx = targetVecRef.current.x - groupRef.current.position.x;
    const dz = targetVecRef.current.z - groupRef.current.position.z;
    const dist = Math.hypot(dx, dz);

    const speed = isMoving ? 6.0 : 3.8;
    groupRef.current.position.lerp(targetVecRef.current, Math.min(1, delta * speed));

    const t = clock.elapsedTime;

    if (isMoving || dist > 0.25) {
      const moveAngle = Math.atan2(dx, dz);
      bodyRef.current.rotation.y = THREE.MathUtils.lerp(bodyRef.current.rotation.y, moveAngle, delta * 10);
      bodyRef.current.rotation.x = THREE.MathUtils.lerp(bodyRef.current.rotation.x, 0.2, delta * 8);
      groupRef.current.position.y = Math.abs(Math.sin(t * 14)) * 0.08;

      if (leftArmRef.current && rightArmRef.current) {
        leftArmRef.current.rotation.x = Math.sin(t * 14) * 0.6;
        rightArmRef.current.rotation.x = -Math.sin(t * 14) * 0.6;
      }
    } else if (isWorking) {
      bodyRef.current.rotation.y = THREE.MathUtils.lerp(bodyRef.current.rotation.y, Math.PI, delta * 8);
      bodyRef.current.rotation.x = THREE.MathUtils.lerp(bodyRef.current.rotation.x, 0.06, delta * 8);
      groupRef.current.position.y = 0;

      if (leftArmRef.current && rightArmRef.current) {
        leftArmRef.current.rotation.x = -0.82 + Math.sin(t * 16) * 0.2;
        rightArmRef.current.rotation.x = -0.82 + Math.cos(t * 16) * 0.2;
      }
    } else {
      bodyRef.current.rotation.y = THREE.MathUtils.lerp(bodyRef.current.rotation.y, 0, delta * 6);
      bodyRef.current.rotation.x = THREE.MathUtils.lerp(bodyRef.current.rotation.x, 0, delta * 6);
      groupRef.current.position.y = Math.sin(t * 2.0) * 0.015;

      if (leftArmRef.current && rightArmRef.current) {
        leftArmRef.current.rotation.x = THREE.MathUtils.lerp(leftArmRef.current.rotation.x, 0, delta * 8);
        rightArmRef.current.rotation.x = THREE.MathUtils.lerp(rightArmRef.current.rotation.x, 0, delta * 8);
      }
    }
  });

  const statusText = isMoving
    ? 'Bàn giao'
    : isWorking
      ? 'Đang chạy'
      : isWaiting
        ? 'Chờ duyệt'
        : 'Sẵn sàng';

  return (
    <group
      ref={groupRef}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(id);
      }}
    >
      <group ref={bodyRef}>
        {/* Trousers / Legs */}
        <mesh position={[-0.09, 0.22, 0]} castShadow>
          <capsuleGeometry args={[0.07, 0.22, 6, 12]} />
          <meshStandardMaterial color="#1e293b" roughness={0.65} />
        </mesh>
        <mesh position={[0.09, 0.22, 0]} castShadow>
          <capsuleGeometry args={[0.07, 0.22, 6, 12]} />
          <meshStandardMaterial color="#1e293b" roughness={0.65} />
        </mesh>

        {/* Cobalt Blue Office Polo / Blazer */}
        <RoundedBox args={[0.38, 0.44, 0.22]} radius={0.07} position={[0, 0.64, 0]} castShadow>
          <meshStandardMaterial color={meta.shirtColor} roughness={0.5} />
        </RoundedBox>
        {/* White Collar Detail */}
        <mesh position={[0, 0.85, 0.05]}>
          <boxGeometry args={[0.16, 0.04, 0.14]} />
          <meshStandardMaterial color="#f8fafc" />
        </mesh>

        {/* Arms */}
        <group ref={leftArmRef} position={[-0.25, 0.8, 0]}>
          <mesh position={[0, -0.15, 0]} castShadow>
            <capsuleGeometry args={[0.055, 0.21, 6, 12]} />
            <meshStandardMaterial color={meta.shirtColor} roughness={0.5} />
          </mesh>
          <mesh position={[0, -0.3, 0]}>
            <sphereGeometry args={[0.052, 10, 10]} />
            <meshStandardMaterial color="#f5cba7" />
          </mesh>
        </group>

        <group ref={rightArmRef} position={[0.25, 0.8, 0]}>
          <mesh position={[0, -0.15, 0]} castShadow>
            <capsuleGeometry args={[0.055, 0.21, 6, 12]} />
            <meshStandardMaterial color={meta.shirtColor} roughness={0.5} />
          </mesh>
          <mesh position={[0, -0.3, 0]}>
            <sphereGeometry args={[0.052, 10, 10]} />
            <meshStandardMaterial color="#f5cba7" />
          </mesh>
        </group>

        {/* Cute Stylized Head */}
        <mesh position={[0, 1.09, 0]} castShadow>
          <sphereGeometry args={[0.175, 18, 18]} />
          <meshStandardMaterial color="#f5cba7" roughness={0.55} />
        </mesh>

        {/* Hair Cap */}
        <mesh position={[0, 1.15, -0.02]} castShadow>
          <sphereGeometry args={[0.182, 16, 16, 0, Math.PI * 2, 0, Math.PI * 0.56]} />
          <meshStandardMaterial color={meta.hairColor} roughness={0.65} />
        </mesh>

        {/* Eyes */}
        <mesh position={[-0.06, 1.09, 0.16]}>
          <sphereGeometry args={[0.02, 8, 8]} />
          <meshStandardMaterial color="#0f172a" />
        </mesh>
        <mesh position={[0.06, 1.09, 0.16]}>
          <sphereGeometry args={[0.02, 8, 8]} />
          <meshStandardMaterial color="#0f172a" />
        </mesh>

        <RoleProp id={id} />

        {/* Carried Artifact Dossier while walking */}
        {isMoving && (
          <mesh position={[0, 0.65, 0.28]} castShadow>
            <boxGeometry args={[0.24, 0.16, 0.14]} />
            <meshStandardMaterial color="#38bdf8" emissive="#0284c7" emissiveIntensity={0.6} />
          </mesh>
        )}
      </group>

      {/* Selection / Status Ground Ring */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]}>
        <ringGeometry args={[0.34, isSelected ? 0.5 : 0.42, 32]} />
        <meshBasicMaterial color={isSelected ? '#2563eb' : statusColor} transparent opacity={isSelected ? 0.95 : 0.65} side={THREE.DoubleSide} />
      </mesh>

      {/* Compact Floating Pill Nametag */}
      <Html position={[0, 1.54, 0]} center distanceFactor={9.2} zIndexRange={[10, 0]}>
        <div
          style={{
            background: 'rgba(255, 255, 255, 0.96)',
            border: isSelected ? '2px solid #2563eb' : `1px solid ${statusColor}`,
            borderRadius: '999px',
            padding: '2px 7px',
            color: '#0f172a',
            fontSize: '9.5px',
            whiteSpace: 'nowrap',
            pointerEvents: 'none',
            display: 'flex',
            alignItems: 'center',
            gap: '4px',
            boxShadow: '0 2px 8px rgba(15, 23, 42, 0.12)',
          }}
        >
          <span
            style={{
              width: '7px',
              height: '7px',
              borderRadius: '999px',
              background: statusColor,
              display: 'inline-block',
            }}
          />
          <span style={{ fontWeight: 700 }}>{label}</span>
          {(isWorking || isMoving || isWaiting) && (
            <span style={{ fontSize: '9.5px', color: statusColor, fontWeight: 700 }}>
              • {statusText}
            </span>
          )}
        </div>
      </Html>
    </group>
  );
};
