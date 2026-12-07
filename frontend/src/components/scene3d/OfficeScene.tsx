import React from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { type AgentState, AGENT_META } from '../../types/office';
import { DepartmentRoom } from './DepartmentRoom';
import { AgentAvatar } from './AgentAvatar';
import { WallMonitor } from './WallMonitor';

interface Props {
  agents: Record<string, AgentState>;
  logs: string[];
  totalTokens: number;
  selectedAgent: string | null;
  onSelectAgent: (id: string | null) => void;
}

export const OfficeScene: React.FC<Props> = ({ agents, logs, totalTokens, selectedAgent, onSelectAgent }) => (
  <Canvas shadows camera={{ position: [0, 9.5, 11.5], fov: 42 }} onPointerMissed={() => onSelectAgent(null)}>
    <color attach="background" args={['#070b14']} />
    <fog attach="fog" args={['#070b14', 18, 35]} />
    <ambientLight intensity={0.75} />
    <directionalLight position={[8, 14, 10]} intensity={1.3} castShadow />

    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]} receiveShadow>
      <planeGeometry args={[18, 11]} />
      <meshStandardMaterial color="#111827" />
    </mesh>
    <mesh position={[0, 0.4, -5.5]}><boxGeometry args={[18, 0.8, 0.2]} /><meshStandardMaterial color="#1e293b" /></mesh>

    <WallMonitor agents={agents} logs={logs} totalTokens={totalTokens} />

    <DepartmentRoom position={[-5.5, 0, -2.2]} size={[3.4, 3.2]} floorColor="#2e261f" borderColor="#d97706" title="PHÒNG GIÁM ĐỐC" desks={[[0, -0.2]]} />
    <DepartmentRoom position={[-1.8, 0, -2.2]} size={[3.6, 3.2]} floorColor="#1e293b" borderColor="#0284c7" title="PHÒNG R&D / XU HƯỚNG" desks={[[0, -0.2]]} />
    <DepartmentRoom position={[3.2, 0, -2.2]} size={[5.8, 3.2]} floorColor="#172554" borderColor="#2563eb" title="PHÒNG KỸ THUẬT & DEV" desks={[[0, -0.2], [1.8, -0.2]]} />
    <DepartmentRoom position={[-3.5, 0, 2.0]} size={[7.4, 3.6]} floorColor="#2e1065" borderColor="#9333ea" title="XƯỞNG SẢN XUẤT VIDEO AI" desks={[[0, -0.3], [2.1, -0.3]]} />
    <DepartmentRoom position={[3.2, 0, 2.0]} size={[5.8, 3.6]} floorColor="#1f2937" borderColor="#4b5563" title="KHU THƯ GIÃN & HỌP" desks={[]} />

    {Object.entries(agents).map(([id, data]) => (
      <AgentAvatar key={id} id={id} label={AGENT_META[id]?.name || id} data={data} isSelected={selectedAgent === id} onSelect={onSelectAgent} />
    ))}

    <OrbitControls target={[0, 0.5, -0.5]} maxPolarAngle={Math.PI / 2.25} minDistance={6} maxDistance={22} />
  </Canvas>
);