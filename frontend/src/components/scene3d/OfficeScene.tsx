import React, { useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls, RoundedBox } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { type AgentState, type ControlMode, AGENT_META } from '../../types/office';
import { DepartmentRoom } from './DepartmentRoom';
import { AgentAvatar } from './AgentAvatar';
import { WallMonitor } from './WallMonitor';

interface Props {
  agents: Record<string, AgentState>;
  pipeline: string[];
  controlMode: ControlMode;
  totalTokens: number;
  costUsd: number;
  qaScore: number;
  warningsCount: number;
  completedMissions: number;
  logs: string[];
  selectedAgent: string | null;
  onSelectAgent: (id: string | null) => void;
  isLiteMode: boolean;
  onToggleLiteMode: () => void;
}

const PottedPlant: React.FC<{ position: [number, number, number]; scale?: number }> = ({
  position,
  scale = 1,
}) => (
  <group position={position} scale={scale}>
    <mesh position={[0, 0.16, 0]} castShadow>
      <cylinderGeometry args={[0.16, 0.12, 0.32, 12]} />
      <meshStandardMaterial color="#f8fafc" roughness={0.5} />
    </mesh>
    <mesh position={[0, 0.42, 0]}>
      <cylinderGeometry args={[0.03, 0.04, 0.3, 8]} />
      <meshStandardMaterial color="#78350f" />
    </mesh>
    <mesh position={[0, 0.66, 0]} castShadow>
      <sphereGeometry args={[0.24, 14, 14]} />
      <meshStandardMaterial color="#4ade80" roughness={0.7} />
    </mesh>
    <mesh position={[0.12, 0.56, 0.08]} castShadow>
      <sphereGeometry args={[0.15, 12, 12]} />
      <meshStandardMaterial color="#22c55e" roughness={0.7} />
    </mesh>
  </group>
);

const LoungeArea: React.FC = () => (
  <group position={[-2.2, 0, 2.3]}>
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015, 0]} receiveShadow>
      <planeGeometry args={[2.0, 2.1]} />
      <meshStandardMaterial color="#e2e8f0" roughness={0.85} />
    </mesh>
    <RoundedBox args={[1.35, 0.34, 0.56]} radius={0.05} position={[0, 0.19, -0.56]} castShadow>
      <meshStandardMaterial color="#94a3b8" roughness={0.7} />
    </RoundedBox>
    <RoundedBox args={[1.35, 0.36, 0.14]} radius={0.04} position={[0, 0.44, -0.78]} castShadow>
      <meshStandardMaterial color="#64748b" roughness={0.7} />
    </RoundedBox>
    <mesh position={[0, 0.25, 0.1]} castShadow>
      <cylinderGeometry args={[0.3, 0.3, 0.04, 20]} />
      <meshStandardMaterial color="#f8fafc" roughness={0.3} />
    </mesh>
    <mesh position={[0, 0.13, 0.1]}>
      <cylinderGeometry args={[0.04, 0.04, 0.24, 8]} />
      <meshStandardMaterial color="#475569" />
    </mesh>
    <mesh position={[-0.42, 0.15, 0.66]} castShadow>
      <cylinderGeometry args={[0.19, 0.19, 0.28, 16]} />
      <meshStandardMaterial color="#f97316" roughness={0.65} />
    </mesh>
    <mesh position={[0.42, 0.15, 0.66]} castShadow>
      <cylinderGeometry args={[0.19, 0.19, 0.28, 16]} />
      <meshStandardMaterial color="#fb923c" roughness={0.65} />
    </mesh>
  </group>
);

function getBadgeStyle(status?: AgentState['status']) {
  if (status === 'WORKING' || status === 'MOVING') {
    return { bg: '#ecfeff', border: '#0891b2', text: '#0e7490', label: 'Đang chạy' };
  }
  if (status === 'WAITING_APPROVAL') {
    return { bg: '#fff7ed', border: '#ea580c', text: '#c2410c', label: 'Chờ duyệt' };
  }
  return { bg: '#f8fafc', border: '#cbd5e1', text: '#475569', label: 'Sẵn sàng' };
}

export const OfficeScene: React.FC<Props> = ({
  agents,
  pipeline,
  controlMode,
  totalTokens,
  costUsd,
  qaScore,
  warningsCount,
  completedMissions,
  logs,
  selectedAgent,
  onSelectAgent,
  isLiteMode,
  onToggleLiteMode,
}) => {
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const [showFlowModal, setShowFlowModal] = useState(false);

  const isDeptActive = (id: string) =>
    agents[id]?.status === 'WORKING' || agents[id]?.status === 'MOVING';
  const isDeptWaiting = (id: string) => agents[id]?.status === 'WAITING_APPROVAL';

  const workingCount = Object.values(agents).filter((a) => a.status !== 'IDLE').length;
  const totalAgents = Object.keys(agents).length;

  const resetCamera = () => {
    if (controlsRef.current) {
      controlsRef.current.object.position.set(0.5, 10.6, 13.8);
      controlsRef.current.target.set(0, 0.6, -0.4);
      controlsRef.current.update();
    }
  };

  return (
    <div style={{ width: '100%', height: '100%', position: 'relative', zIndex: 1, isolation: 'isolate' }}>
      <Canvas
        shadows
        camera={{ position: [0.5, 10.6, 13.8], fov: 39 }}
        onPointerMissed={() => onSelectAgent(null)}
      >
        <color attach="background" args={['#e8eef5']} />
        <fog attach="fog" args={['#e8eef5', 28, 52]} />

        <ambientLight intensity={0.78} />
        <hemisphereLight args={['#ffffff', '#cbd5e1', 0.65]} />
        <directionalLight
          position={[9, 16, 11]}
          intensity={1.25}
          castShadow
          shadow-mapSize-width={1024}
          shadow-mapSize-height={1024}
        />

        {/* Floor Slab + Light Oak Flooring */}
        <mesh position={[0, -0.18, 0]} receiveShadow>
          <boxGeometry args={[17.6, 0.36, 10.8]} />
          <meshStandardMaterial color="#cbd5e1" roughness={0.6} />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.005, 0]} receiveShadow>
          <planeGeometry args={[17.2, 10.4]} />
          <meshStandardMaterial color="#ead9c1" roughness={0.65} metalness={0.05} />
        </mesh>
        <gridHelper args={[17.2, 18, '#d6c1a3', '#dfd0b8']} position={[0, 0.008, 0]} />

        {/* Clean Architectural Walls (No z-fighting windows!) */}
        <mesh position={[0, 2.35, -5.12]} receiveShadow>
          <boxGeometry args={[17.4, 4.7, 0.24]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.5} />
        </mesh>
        <mesh position={[-8.6, 2.35, 0]} receiveShadow>
          <boxGeometry args={[0.24, 4.7, 10.4]} />
          <meshStandardMaterial color="#f1f5f9" roughness={0.5} />
        </mesh>

        {/* ONE Large Wide Workflow Flowchart Monitor across the Back Wall */}
        <WallMonitor
          agents={agents}
          pipeline={pipeline}
          controlMode={controlMode}
          totalTokens={totalTokens}
          costUsd={costUsd}
          qaScore={qaScore}
          warningsCount={warningsCount}
          completedMissions={completedMissions}
          logs={logs}
        />

        {/* Back Row Rooms */}
        <DepartmentRoom
          position={[-5.1, 0, -2.5]}
          size={[5.0, 3.8]}
          floorColor="#f5ebe0"
          accentColor="#2563eb"
          title="Phòng chiến lược"
          metricText={isDeptActive('trend_hunter') ? 'Đang quét' : 'R&D'}
          desks={[[0, -0.2]]}
          isActive={isDeptActive('trend_hunter')}
          isWaiting={isDeptWaiting('trend_hunter')}
        />

        <DepartmentRoom
          position={[-0.2, 0, -2.5]}
          size={[4.3, 3.8]}
          floorColor="#f1f5f9"
          accentColor="#d97706"
          title="Trạm QA"
          metricText={warningsCount > 0 ? `${warningsCount} lỗi` : qaScore > 0 ? `${qaScore}%` : 'Sẵn sàng'}
          desks={[[0, -0.2]]}
          isActive={isDeptActive('qa_publisher')}
          hasWarning={warningsCount > 0}
        />

        <DepartmentRoom
          position={[5.0, 0, -2.5]}
          size={[5.4, 3.8]}
          floorColor="#eff6ff"
          accentColor="#059669"
          title="Dựng & CapCut PC"
          metricText={isDeptActive('capcut_producer') ? 'Đẩy CapCut' : `${completedMissions} xong`}
          desks={[
            [-1.35, -0.2],
            [1.35, -0.2],
          ]}
          isActive={isDeptActive('video_editor') || isDeptActive('capcut_producer')}
        />

        {/* Front Row Rooms */}
        <DepartmentRoom
          position={[-5.1, 0, 2.5]}
          size={[5.0, 4.2]}
          floorColor="#e2e8f0"
          accentColor="#06b6d4"
          title="Điều phối AI"
          metricText={isDeptActive('ceo') ? 'Đang chia việc' : 'Hub'}
          desks={[[1.15, -0.7]]}
          isActive={isDeptActive('ceo')}
          variant="hologram"
        />

        <DepartmentRoom
          position={[0.4, 0, 2.3]}
          size={[4.7, 4.2]}
          floorColor="#dbeafe"
          accentColor="#7c3aed"
          title="Studio sáng tạo"
          metricText={isDeptWaiting('media_director') ? 'Chờ duyệt' : 'Kịch bản & Ảnh'}
          desks={[
            [-1.2, -0.15],
            [1.2, -0.15],
          ]}
          isActive={isDeptActive('media_director') || isDeptActive('visual_artist')}
          isWaiting={isDeptWaiting('media_director')}
        />

        <DepartmentRoom
          position={[5.2, 0, 2.5]}
          size={[4.5, 4.2]}
          floorColor="#f0f9ff"
          accentColor="#0891b2"
          title="Phòng thu Voice"
          metricText={isDeptActive('voice_producer') ? 'Đang thu' : 'Edge-TTS'}
          desks={[[-0.65, -0.75]]}
          isActive={isDeptActive('voice_producer')}
          variant="booths"
        />

        <LoungeArea />
        <PottedPlant position={[-8.0, 0, -4.3]} />
        <PottedPlant position={[8.0, 0, -4.3]} />
        <PottedPlant position={[-8.0, 0, 4.4]} scale={1.1} />
        <PottedPlant position={[7.9, 0, 4.3]} scale={0.95} />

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
          ref={controlsRef}
          target={[0, 0.6, -0.4]}
          maxPolarAngle={Math.PI / 2.15}
          minDistance={6.5}
          maxDistance={26}
        />
      </Canvas>

      {/* Top-Left Floating Flow Inspector Button */}
      <div
        style={{
          position: 'absolute',
          top: 14,
          left: 16,
          display: 'flex',
          gap: '8px',
          zIndex: 18,
        }}
      >
        <button
          onClick={() => setShowFlowModal((v) => !v)}
          style={{
            background: showFlowModal ? '#2563eb' : 'rgba(255, 255, 255, 0.94)',
            backdropFilter: 'blur(8px)',
            border: '1px solid #bfdbfe',
            color: showFlowModal ? '#ffffff' : '#1d4ed8',
            borderRadius: '999px',
            padding: '6px 14px',
            fontSize: '11.5px',
            fontWeight: 800,
            cursor: 'pointer',
            boxShadow: '0 4px 12px rgba(15, 23, 42, 0.1)',
          }}
        >
          🗺️ Sơ đồ Quy trình (Live)
        </button>
      </div>

      {/* Top-Right Controls */}
      <div
        style={{
          position: 'absolute',
          top: 14,
          right: 16,
          display: 'flex',
          gap: '8px',
          zIndex: 18,
        }}
      >
        <button
          onClick={resetCamera}
          style={{
            background: 'rgba(255, 255, 255, 0.92)',
            backdropFilter: 'blur(8px)',
            border: '1px solid #cbd5e1',
            color: '#0f172a',
            borderRadius: '999px',
            padding: '6px 12px',
            fontSize: '11.5px',
            fontWeight: 700,
            cursor: 'pointer',
            boxShadow: '0 4px 12px rgba(15, 23, 42, 0.08)',
          }}
        >
          ↺ Góc nhìn chuẩn
        </button>
        <button
          onClick={onToggleLiteMode}
          style={{
            background: 'rgba(255, 255, 255, 0.92)',
            backdropFilter: 'blur(8px)',
            border: '1px solid #cbd5e1',
            color: '#1d4ed8',
            borderRadius: '999px',
            padding: '6px 12px',
            fontSize: '11.5px',
            fontWeight: 700,
            cursor: 'pointer',
            boxShadow: '0 4px 12px rgba(15, 23, 42, 0.08)',
          }}
        >
          {isLiteMode ? '🖥️ Chế độ 3D' : '⚡ Chế độ 2D Lite'}
        </button>
      </div>

      {/* Interactive 2D Live Flowchart Overlay */}
      {showFlowModal && (
        <div
          style={{
            position: 'absolute',
            top: 56,
            left: 16,
            right: 16,
            maxWidth: '940px',
            background: 'rgba(255, 255, 255, 0.97)',
            backdropFilter: 'blur(12px)',
            border: '1px solid #bfdbfe',
            borderRadius: '16px',
            padding: '16px',
            zIndex: 24,
            boxShadow: '0 18px 44px rgba(15, 23, 42, 0.18)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
            <div>
              <div style={{ fontSize: '13.5px', fontWeight: 800, color: '#0f172a' }}>
                🗺️ Sơ đồ Quy trình & Kiểm soát Agent ({controlMode === 'strict' ? '🔒 Duyệt từng bước (2 Cổng)' : '⚡ 1 Cổng Kịch bản'})
              </div>
              <div style={{ fontSize: '11.5px', color: '#64748b' }}>
                Click vào từng ô Agent để mở chi tiết / chỉnh sửa cục bộ. Agent sẽ dừng tại các Cổng 🔒 chờ bạn duyệt, không tự quyết.
              </div>
            </div>
            <button
              onClick={() => setShowFlowModal(false)}
              style={{
                background: '#f1f5f9',
                border: '1px solid #cbd5e1',
                borderRadius: '8px',
                padding: '4px 10px',
                fontSize: '12px',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              ✕ Đóng
            </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', overflowX: 'auto', paddingBottom: '4px' }}>
            {[
              { id: 'ceo', step: '1. Điều phối', gate: '' },
              { id: 'trend_hunter', step: '2. Chiến lược', gate: controlMode === 'strict' ? '🔒 Gate 1' : '' },
              { id: 'media_director', step: '3. Kịch bản', gate: '🔒 Gate 2' },
            ].map((node) => {
              const st = getBadgeStyle(agents[node.id]?.status);
              return (
                <React.Fragment key={node.id}>
                  <div
                    onClick={() => onSelectAgent(node.id)}
                    style={{
                      minWidth: '132px',
                      background: st.bg,
                      border: `1.5px solid ${st.border}`,
                      borderRadius: '10px',
                      padding: '8px 10px',
                      cursor: 'pointer',
                    }}
                  >
                    <div style={{ fontSize: '11px', fontWeight: 800, color: '#0f172a' }}>{node.step}</div>
                    <div style={{ fontSize: '10.5px', color: st.text, fontWeight: 700, marginTop: '2px' }}>
                      ● {st.label}
                    </div>
                    <div style={{ fontSize: '10px', color: '#64748b', marginTop: '3px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {agents[node.id]?.current_task}
                    </div>
                    {node.gate && (
                      <div style={{ marginTop: '4px', fontSize: '9.5px', fontWeight: 800, color: '#b45309', background: '#fef3c7', padding: '1px 6px', borderRadius: '4px', display: 'inline-block' }}>
                        {node.gate}
                      </div>
                    )}
                  </div>
                  <span style={{ color: '#94a3b8', fontWeight: 800 }}>➔</span>
                </React.Fragment>
              );
            })}

            {/* Parallel Column */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', minWidth: '150px' }}>
              <div style={{ fontSize: '9px', fontWeight: 800, color: '#0891b2', textAlign: 'center' }}>
                ⚡ CHẠY SONG SONG
              </div>
              {[
                { id: 'voice_producer', step: '4A. Voice Edge-TTS' },
                { id: 'visual_artist', step: '4B. Họa sĩ AI' },
              ].map((node) => {
                const st = getBadgeStyle(agents[node.id]?.status);
                return (
                  <div
                    key={node.id}
                    onClick={() => onSelectAgent(node.id)}
                    style={{
                      background: st.bg,
                      border: `1.5px solid ${st.border}`,
                      borderRadius: '10px',
                      padding: '6px 10px',
                      cursor: 'pointer',
                    }}
                  >
                    <div style={{ fontSize: '11px', fontWeight: 800, color: '#0f172a' }}>{node.step}</div>
                    <div style={{ fontSize: '10px', color: st.text, fontWeight: 700 }}>
                      ● {st.label}
                    </div>
                  </div>
                );
              })}
            </div>

            <span style={{ color: '#94a3b8', fontWeight: 800 }}>➔</span>

            {[
              { id: 'video_editor', step: '5A. FFmpeg MP4' },
              { id: 'capcut_producer', step: '5B. CapCut PC' },
              { id: 'qa_publisher', step: '6. QA & SEO' },
            ].map((node, idx) => {
              const st = getBadgeStyle(agents[node.id]?.status);
              return (
                <React.Fragment key={node.id}>
                  <div
                    onClick={() => onSelectAgent(node.id)}
                    style={{
                      minWidth: '132px',
                      background: st.bg,
                      border: `1.5px solid ${st.border}`,
                      borderRadius: '10px',
                      padding: '8px 10px',
                      cursor: 'pointer',
                    }}
                  >
                    <div style={{ fontSize: '11px', fontWeight: 800, color: '#0f172a' }}>{node.step}</div>
                    <div style={{ fontSize: '10.5px', color: st.text, fontWeight: 700, marginTop: '2px' }}>
                      ● {st.label}
                    </div>
                    <div style={{ fontSize: '10px', color: '#64748b', marginTop: '3px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {agents[node.id]?.current_task}
                    </div>
                  </div>
                  {idx < 2 && <span style={{ color: '#94a3b8', fontWeight: 800 }}>➔</span>}
                </React.Fragment>
              );
            })}
          </div>
        </div>
      )}

      {/* Bottom-Left Floating Status Pill */}
      <div
        style={{
          position: 'absolute',
          bottom: 78,
          left: 16,
          background: 'rgba(255, 255, 255, 0.92)',
          backdropFilter: 'blur(8px)',
          border: '1px solid #cbd5e1',
          borderRadius: '999px',
          padding: '6px 14px',
          fontSize: '12px',
          fontWeight: 600,
          color: '#334155',
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          boxShadow: '0 6px 18px rgba(15, 23, 42, 0.1)',
          zIndex: 18,
          pointerEvents: 'none',
        }}
      >
        <span
          style={{
            width: '8px',
            height: '8px',
            borderRadius: '999px',
            background: workingCount > 0 ? '#22c55e' : '#3b82f6',
          }}
        />
        <span>
          {workingCount > 0
            ? `${workingCount}/${totalAgents} agent đang chạy...`
            : `${totalAgents} nhân sự Video Studio sẵn sàng`}
        </span>
      </div>
    </div>
  );
};
