import React, { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { type AgentState, ZONE_COORDS } from '../../types/office';

interface Props {
  id: string;
  label: string;
  data: AgentState;
  isSelected: boolean;
  onSelect: (id: string) => void;
}

export const AgentAvatar: React.FC<Props> = ({ id, label, data, isSelected, onSelect }) => {
  const groupRef = useRef<THREE.Group>(null);
  const tokenRatio = (data.context_tokens || 0) / 16000;
  const auraColor = tokenRatio > 0.75 ? '#ef4444' : tokenRatio > 0.4 ? '#eab308' : '#22c55e';
  const isWorking = data.status === 'WORKING';
  const isWaiting = data.status === 'WAITING_APPROVAL';
  const statusColor = isWorking ? '#eab308' : isWaiting ? '#f97316' : '#38bdf8';

  useFrame((_, delta) => {
    if (!groupRef.current) return;
    const base = ZONE_COORDS[data.zone] || [0, 0, 0];
    groupRef.current.position.lerp(new THREE.Vector3(base[0], 0, base[2] + 0.55), delta * 3.5);
  });

  return (
    <group ref={groupRef} onClick={(e) => { e.stopPropagation(); onSelect(id); }}>
      <mesh position={[0, 0.65, 0]} castShadow>
        <capsuleGeometry args={[0.24, 0.55, 8, 16]} />
        <meshStandardMaterial color={isWorking ? '#f59e0b' : isWaiting ? '#ef4444' : '#64748b'} />
      </mesh>
      <mesh position={[0, 1.25, 0]} castShadow>
        <sphereGeometry args={[0.2, 16, 16]} />
        <meshStandardMaterial color="#fde68a" />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]}>
        <ringGeometry args={[0.38, isSelected ? 0.62 : 0.5, 32]} />
        <meshBasicMaterial color={isSelected ? '#38bdf8' : auraColor} side={THREE.DoubleSide} />
      </mesh>
      <Html position={[0, 1.75, 0]} center distanceFactor={13}>
        <div style={{
          background: 'rgba(10, 15, 28, 0.92)', border: `1.5px solid ${isSelected ? '#38bdf8' : statusColor}`,
          borderRadius: '6px', padding: '3px 8px', color: '#f8fafc', fontSize: '11px',
          whiteSpace: 'nowrap', pointerEvents: 'none', textAlign: 'center'
        }}>
          <div style={{ fontWeight: 700, color: statusColor }}>{label}</div>
          <div style={{ fontSize: '9px', color: '#94a3b8' }}>
            {isWorking ? '⚡ Đang làm' : isWaiting ? '⏸ Chờ duyệt' : '● Sẵn sàng'} • {data.context_tokens}t
          </div>
        </div>
      </Html>
    </group>
  );
};