import React from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { type AgentState, AGENT_META } from '../../types/office';
import { DepartmentRoom } from './DepartmentRoom';
import { AgentAvatar } from './AgentAvatar';
import { WallMonitor } from './WallMonitor';

interface Props {
  agents: Record<string, AgentState>;
  pipeline: string[];
  totalTokens: number;
  costUsd: number;
  logs: string[];
  selectedAgent: string | null;
  onSelectAgent: (id: string | null) => void;
}

export const OfficeScene: React.FC<Props> = ({
  agents,
  pipeline,
  totalTokens,
  costUsd,
  logs,
  selectedAgent,
  onSelectAgent,
}) => {
  const isDeptActive = (id: string) =>
    agents[id]?.status === 'WORKING' || agents[id]?.status === 'MOVING';
  const isDeptWaiting = (id: string) => agents[id]?.status === 'WAITING_APPROVAL';

  return (
    <div style={{ width: '100%', height: '100%', position: 'relative', zIndex: 1, isolation: 'isolate' }}>
      <Canvas
        shadows
        camera={{ position: [0, 8.4, 12.2], fov: 40 }}
        onPointerMissed={() => onSelectAgent(null)}
      >
      <color attach="background" args={['#050811']} />
      <fog attach="fog" args={['#050811', 20, 38]} />

      {/* Crisp Tech Studio Lighting */}
      <ambientLight intensity={0.45} />
      <hemisphereLight args={['#38bdf8', '#0f172a', 0.45]} />
      <directionalLight
        position={[7, 13, 9]}
        intensity={1.35}
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
      />

      {/* Dark Semi-Reflective Floor + Tech Grid */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <planeGeometry args={[24, 16]} />
        <meshStandardMaterial color="#070d1a" metalness={0.35} roughness={0.45} />
      </mesh>
      <gridHelper args={[24, 24, '#1d4ed8', '#0f1b33']} position={[0, 0.006, 0]} />

      {/* Back Studio Wall */}
      <mesh position={[0, 0.45, -5.5]} receiveShadow>
        <boxGeometry args={[18, 0.9, 0.2]} />
        <meshStandardMaterial color="#111827" metalness={0.3} roughness={0.5} />
      </mesh>

      <WallMonitor
        agents={agents}
        pipeline={pipeline}
        totalTokens={totalTokens}
        costUsd={costUsd}
        logs={logs}
      />

      <DepartmentRoom
        position={[-5.5, 0, -2.2]}
        size={[3.4, 3.2]}
        floorColor="#211a14"
        borderColor="#d97706"
        title="PHÒNG GIÁM ĐỐC"
        desks={[[0, -0.2]]}
        isActive={isDeptActive('ceo')}
        isWaiting={isDeptWaiting('ceo')}
      />
      <DepartmentRoom
        position={[-1.8, 0, -2.2]}
        size={[3.6, 3.2]}
        floorColor="#111d2e"
        borderColor="#0284c7"
        title="PHÒNG R&D / XU HƯỚNG"
        desks={[[0, -0.2]]}
        isActive={isDeptActive('trend_hunter')}
        isWaiting={isDeptWaiting('trend_hunter')}
      />
      <DepartmentRoom
        position={[3.2, 0, -2.2]}
        size={[5.8, 3.2]}
        floorColor="#0f1b38"
        borderColor="#2563eb"
        title="PHÒNG KỸ THUẬT & DEV"
        desks={[
          [0, -0.2],
          [1.8, -0.2],
        ]}
        isActive={isDeptActive('fullstack_dev')}
        isWaiting={isDeptWaiting('fullstack_dev')}
      />
      <DepartmentRoom
        position={[-3.5, 0, 2.0]}
        size={[7.4, 3.6]}
        floorColor="#1e0d3b"
        borderColor="#9333ea"
        title="XƯỞNG SẢN XUẤT VIDEO AI"
        desks={[
          [0, -0.3],
          [2.1, -0.3],
        ]}
        isActive={isDeptActive('media_director') || isDeptActive('visual_artist')}
        isWaiting={isDeptWaiting('media_director') || isDeptWaiting('visual_artist')}
      />
      <DepartmentRoom
        position={[3.2, 0, 2.0]}
        size={[5.8, 3.6]}
        floorColor="#141b26"
        borderColor="#4b5563"
        title="KHU THƯ GIÃN & HỌP"
        desks={[]}
      />

      {Object.entries(agents).map(([id, data]) => (
        <AgentAvatar
          key={id}
          id={id}
          label={AGENT_META[id]?.name || id}
          data={data}
          isSelected={selectedAgent === id}
          onSelect={onSelectAgent}
        />
      ))}

      <OrbitControls
        target={[0, 0.6, -0.4]}
        maxPolarAngle={Math.PI / 2.2}
        minDistance={6}
        maxDistance={22}
      />
      </Canvas>
    </div>
  );
};
