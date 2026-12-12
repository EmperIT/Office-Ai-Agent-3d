import React, { useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls, RoundedBox, Text } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { type AgentState, type DevTask } from '../../types/office';
import { DepartmentRoom } from '../../components/scene3d/DepartmentRoom';
import { AgentAvatar } from '../../components/scene3d/AgentAvatar';
import { DEV_AGENT_META, DEV_ZONE_COORDS } from './DevFloorConfig';

interface Props {
  agents: Record<string, AgentState>;
  devTasks: DevTask[];
  onUpdateDevTaskStatus: (taskId: string, status: string) => void;
  selectedAgent: string | null;
  onSelectAgent: (id: string | null) => void;
  isLiteMode: boolean;
  onToggleLiteMode: () => void;
  onSwitchToVideoFloor: () => void;
}

const ServerRack: React.FC<{ position: [number, number, number] }> = ({ position }) => (
  <group position={position}>
    <RoundedBox args={[0.58, 1.55, 0.52]} radius={0.03} position={[0, 0.78, 0]} castShadow>
      <meshStandardMaterial color="#1e293b" metalness={0.55} roughness={0.35} />
    </RoundedBox>
    {[0.32, 0.58, 0.84, 1.1, 1.32].map((y, idx) => (
      <group key={idx} position={[0, y, 0.265]}>
        <mesh>
          <planeGeometry args={[0.46, 0.1]} />
          <meshStandardMaterial color="#0f172a" />
        </mesh>
        <mesh position={[-0.17, 0, 0.005]}>
          <sphereGeometry args={[0.02, 8, 8]} />
          <meshStandardMaterial
            color={idx % 2 === 0 ? '#10b981' : '#38bdf8'}
            emissive={idx % 2 === 0 ? '#10b981' : '#38bdf8'}
            emissiveIntensity={1.6}
          />
        </mesh>
      </group>
    ))}
  </group>
);

const DevWallMonitor: React.FC<{ queuedCount: number }> = ({ queuedCount }) => {
  const nodes = [
    { x: -5.4, title: '1. TECH SPEC', sub: 'Tech Lead', color: '#10b981' },
    { x: -2.7, title: '2. MULTI-FILE CODE', sub: 'Fullstack Dev', color: '#3b82f6' },
    { x: 0.0, title: '3. SANDBOX TEST', sub: 'QA Loop', color: '#f59e0b' },
    { x: 2.7, title: '4. HUMAN GATE', sub: 'Duyet Tool', color: '#ec4899' },
    { x: 5.4, title: '5. MOUNT SKILL', sub: 'Tang 1 / App', color: '#8b5cf6' },
  ];

  return (
    <group position={[0, 2.65, -4.85]} rotation={[0.04, 0, 0]}>
      <RoundedBox args={[15.4, 3.7, 0.2]} radius={0.07} castShadow>
        <meshStandardMaterial color="#1e293b" metalness={0.55} roughness={0.3} />
      </RoundedBox>
      <mesh position={[0, 1.87, 0.03]}>
        <boxGeometry args={[15.4, 0.055, 0.14]} />
        <meshStandardMaterial color="#10b981" emissive="#10b981" emissiveIntensity={1.1} />
      </mesh>
      <mesh position={[0, 0, 0.105]}>
        <planeGeometry args={[14.95, 3.3]} />
        <meshStandardMaterial color="#07151a" emissive="#0a2026" emissiveIntensity={0.4} roughness={0.3} />
      </mesh>

      <Text position={[-7.1, 1.38, 0.15]} anchorX="left" fontSize={0.21} color="#34d399">
        TANG 2: DEV & TOOL FORGE // KHUNG PHAM VI KY THUAT
      </Text>
      <Text position={[7.1, 1.38, 0.15]} anchorX="right" fontSize={0.15} color="#fde047">
        {`NHIEM VU CHO: ${queuedCount}  |  SANDBOX READY`}
      </Text>

      {nodes.map((n, idx) => (
        <group key={n.title}>
          <group position={[n.x, 0.4, 0.14]}>
            <RoundedBox args={[2.15, 0.92, 0.025]} radius={0.05}>
              <meshStandardMaterial color="#0f2930" />
            </RoundedBox>
            <mesh position={[-0.85, 0.26, 0.018]}>
              <sphereGeometry args={[0.05, 10, 10]} />
              <meshStandardMaterial color={n.color} emissive={n.color} emissiveIntensity={1.4} />
            </mesh>
            <Text position={[-0.72, 0.26, 0.02]} anchorX="left" fontSize={0.13} color="#f8fafc" maxWidth={1.6}>
              {n.title}
            </Text>
            <Text position={[0, -0.14, 0.02]} fontSize={0.11} color={n.color}>
              {n.sub}
            </Text>
          </group>
          {idx < nodes.length - 1 && (
            <mesh position={[n.x + 1.35, 0.4, 0.145]} rotation={[0, 0, -Math.PI / 2]}>
              <coneGeometry args={[0.06, 0.18, 8]} />
              <meshStandardMaterial color="#34d399" emissive="#10b981" emissiveIntensity={0.8} />
            </mesh>
          )}
        </group>
      ))}

      <RoundedBox args={[14.3, 0.72, 0.02]} radius={0.04} position={[0, -1.05, 0.13]}>
        <meshStandardMaterial color="#0b1f24" />
      </RoundedBox>
      <Text position={[-6.9, -0.92, 0.15]} anchorX="left" fontSize={0.15} color="#fde047" maxWidth={13.8}>
        PHAM VI TEAM KY THUAT: frontend/src/departments/dev_studio/ & backend/departments/dev_studio/
      </Text>
      <Text position={[-6.9, -1.18, 0.15]} anchorX="left" fontSize={0.125} color="#cbd5e1" maxWidth={13.8}>
        {'> Cac nhiem vu duoc Tong Dieu Phoi chot giao cho Tang 2 se tu dong hien trong Hop thu Nhiem vu.'}
      </Text>
    </group>
  );
};

export const DevFloorScene: React.FC<Props> = ({
  agents,
  devTasks,
  onUpdateDevTaskStatus,
  selectedAgent,
  onSelectAgent,
  isLiteMode,
  onToggleLiteMode,
  onSwitchToVideoFloor,
}) => {
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const [showScopeGuide, setShowScopeGuide] = useState(false);
  const [showInbox, setShowInbox] = useState(false);

  const queuedCount = devTasks.filter((t) => t.status !== 'DONE').length;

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
        <color attach="background" args={['#e6f0ec']} />
        <fog attach="fog" args={['#e6f0ec', 28, 52]} />

        <ambientLight intensity={0.78} />
        <hemisphereLight args={['#ffffff', '#cbd5e1', 0.65]} />
        <directionalLight position={[9, 16, 11]} intensity={1.25} castShadow shadow-mapSize-width={1024} shadow-mapSize-height={1024} />

        <mesh position={[0, -0.18, 0]} receiveShadow>
          <boxGeometry args={[17.6, 0.36, 10.8]} />
          <meshStandardMaterial color="#94a3b8" roughness={0.6} />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.005, 0]} receiveShadow>
          <planeGeometry args={[17.2, 10.4]} />
          <meshStandardMaterial color="#e2e8f0" roughness={0.6} metalness={0.08} />
        </mesh>
        <gridHelper args={[17.2, 18, '#94a3b8', '#cbd5e1']} position={[0, 0.008, 0]} />

        <mesh position={[0, 2.35, -5.12]} receiveShadow>
          <boxGeometry args={[17.4, 4.7, 0.24]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.5} />
        </mesh>
        <mesh position={[-8.6, 2.35, 0]} receiveShadow>
          <boxGeometry args={[0.24, 4.7, 10.4]} />
          <meshStandardMaterial color="#f1f5f9" roughness={0.5} />
        </mesh>

        <DevWallMonitor queuedCount={queuedCount} />

        <DepartmentRoom
          position={[-4.8, 0, -2.3]}
          size={[5.2, 3.8]}
          floorColor="#ecfdf5"
          accentColor="#059669"
          title="Kiến trúc & Spec"
          metricText="Tầng 2"
          desks={[[0, -0.2]]}
        />

        <DepartmentRoom
          position={[0.4, 0, -2.3]}
          size={[4.8, 3.8]}
          floorColor="#eff6ff"
          accentColor="#2563eb"
          title="Khu Lập trình"
          metricText="Multi-file"
          desks={[[0, -0.2]]}
        />

        <DepartmentRoom
          position={[5.1, 0, -2.3]}
          size={[4.4, 3.8]}
          floorColor="#fffbeb"
          accentColor="#d97706"
          title="Sandbox & QA Test"
          metricText="Auto-Check"
          desks={[[0, -0.2]]}
        />

        <DepartmentRoom
          position={[-4.8, 0, 2.2]}
          size={[5.2, 4.0]}
          floorColor="#e2e8f0"
          accentColor="#0d9488"
          title="Trung tâm Dev Core"
          metricText={`${queuedCount} việc chờ`}
          desks={[[1.15, -0.65]]}
          variant="hologram"
        />

        <DepartmentRoom
          position={[4.2, 0, 2.2]}
          size={[6.0, 4.0]}
          floorColor="#f5f3ff"
          accentColor="#7c3aed"
          title="Đóng gói & Cầu nối Skill"
          metricText="-> Tầng 1"
          desks={[[-0.8, -0.2]]}
        />

        <ServerRack position={[5.9, 0, 1.5]} />
        <ServerRack position={[5.9, 0, 2.3]} />

        {Object.entries(agents).map(([id, data]) => (
          <AgentAvatar
            key={id}
            id={id}
            label={DEV_AGENT_META[id]?.name || id}
            data={data}
            isSelected={selectedAgent === id}
            onSelect={onSelectAgent}
            zoneCoords={DEV_ZONE_COORDS}
            agentMeta={DEV_AGENT_META[id]}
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

      {/* Top-Left Buttons: Dev Task Inbox + Scope Guide + Floor 1 */}
      <div style={{ position: 'absolute', top: 14, left: 16, display: 'flex', gap: '8px', zIndex: 18, flexWrap: 'wrap' }}>
        <button
          onClick={() => {
            setShowInbox((v) => !v);
            setShowScopeGuide(false);
          }}
          style={{
            background: showInbox ? '#0284c7' : 'rgba(255, 255, 255, 0.95)',
            border: '1px solid #7dd3fc',
            color: showInbox ? '#ffffff' : '#0369a1',
            borderRadius: '999px',
            padding: '6px 14px',
            fontSize: '11.5px',
            fontWeight: 800,
            cursor: 'pointer',
            boxShadow: '0 4px 12px rgba(15, 23, 42, 0.1)',
          }}
        >
          📥 Nhiệm vụ từ Điều phối ({devTasks.length})
        </button>

        <button
          onClick={() => {
            setShowScopeGuide((v) => !v);
            setShowInbox(false);
          }}
          style={{
            background: showScopeGuide ? '#059669' : 'rgba(255, 255, 255, 0.94)',
            border: '1px solid #a7f3d0',
            color: showScopeGuide ? '#ffffff' : '#047857',
            borderRadius: '999px',
            padding: '6px 12px',
            fontSize: '11.5px',
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          📋 Phạm vi Tầng 2
        </button>

        <button
          onClick={onSwitchToVideoFloor}
          style={{
            background: 'rgba(255, 255, 255, 0.94)',
            border: '1px solid #bfdbfe',
            color: '#1d4ed8',
            borderRadius: '999px',
            padding: '6px 12px',
            fontSize: '11.5px',
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          ⬇ Tầng 1: Xưởng Video
        </button>
      </div>

      {/* Top-Right Controls */}
      <div style={{ position: 'absolute', top: 14, right: 16, display: 'flex', gap: '8px', zIndex: 18 }}>
        <button
          onClick={resetCamera}
          style={{
            background: 'rgba(255, 255, 255, 0.92)',
            border: '1px solid #cbd5e1',
            color: '#0f172a',
            borderRadius: '999px',
            padding: '6px 12px',
            fontSize: '11.5px',
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          ↺ Góc nhìn chuẩn
        </button>
        <button
          onClick={onToggleLiteMode}
          style={{
            background: 'rgba(255, 255, 255, 0.92)',
            border: '1px solid #cbd5e1',
            color: '#047857',
            borderRadius: '999px',
            padding: '6px 12px',
            fontSize: '11.5px',
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          {isLiteMode ? '🖥️ Chế độ 3D' : '⚡ Chế độ 2D Lite'}
        </button>
      </div>

      {/* Floor 2 Dispatched Tasks Inbox */}
      {showInbox && (
        <div
          style={{
            position: 'absolute',
            top: 56,
            left: 16,
            width: 'min(640px, 92vw)',
            maxHeight: '62vh',
            overflowY: 'auto',
            background: 'rgba(255, 255, 255, 0.98)',
            border: '1.5px solid #0284c7',
            borderRadius: '16px',
            padding: '16px',
            zIndex: 25,
            boxShadow: '0 18px 44px rgba(15, 23, 42, 0.18)',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <strong style={{ fontSize: '14px', color: '#0369a1' }}>
              📥 Đầu vào từ Tổng Điều Phối gửi lên Tầng 2 ({devTasks.length})
            </strong>
            <button
              onClick={() => setShowInbox(false)}
              style={{ background: '#f1f5f9', border: '1px solid #cbd5e1', borderRadius: '6px', padding: '3px 8px', cursor: 'pointer', fontSize: '12px' }}
            >
              ✕
            </button>
          </div>
          {devTasks.length === 0 ? (
            <div style={{ fontSize: '12.5px', color: '#64748b', lineHeight: 1.5 }}>
              Chưa có nhiệm vụ nào được Tổng Điều Phối gửi lên Tầng 2. Khi bạn chốt giao việc có chọn <strong>💻 Tầng 2: Phòng Dev</strong>, nhiệm vụ sẽ tự động xuất hiện ở đây.
            </div>
          ) : (
            devTasks.map((t) => (
              <div
                key={t.task_id}
                style={{
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: '10px',
                  padding: '12px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                  <span style={{ fontSize: '12.5px', fontWeight: 800, color: '#0f172a' }}>{t.title}</span>
                  <select
                    value={t.status}
                    onChange={(e) => onUpdateDevTaskStatus(t.task_id, e.target.value)}
                    style={{
                      background: t.status === 'DONE' ? '#ecfdf5' : t.status === 'IN_PROGRESS' ? '#eff6ff' : '#fffbeb',
                      color: t.status === 'DONE' ? '#047857' : t.status === 'IN_PROGRESS' ? '#1d4ed8' : '#b45309',
                      border: '1px solid #cbd5e1',
                      borderRadius: '6px',
                      padding: '3px 7px',
                      fontSize: '11px',
                      fontWeight: 700,
                    }}
                  >
                    <option value="QUEUED">CHỜ XỬ LÝ</option>
                    <option value="IN_PROGRESS">ĐANG LÀM</option>
                    <option value="DONE">HOÀN TẤT</option>
                  </select>
                </div>
                <div style={{ fontSize: '12px', color: '#334155', lineHeight: 1.5 }}>{t.dev_brief}</div>
                <div style={{ fontSize: '10.5px', color: '#64748b' }}>
                  Mission ID: {t.mission_id} • {new Date(t.created_at).toLocaleString('vi-VN')}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Scope Handoff Modal */}
      {showScopeGuide && (
        <div
          style={{
            position: 'absolute',
            top: 56,
            left: 16,
            width: 'min(620px, 92vw)',
            background: 'rgba(255, 255, 255, 0.98)',
            border: '1.5px solid #10b981',
            borderRadius: '16px',
            padding: '16px 18px',
            zIndex: 25,
            boxShadow: '0 18px 44px rgba(15, 23, 42, 0.18)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
            <strong style={{ fontSize: '14px', color: '#047857' }}>
              💻 Không gian Tầng 2 — Phạm vi phát triển riêng cho Team Kỹ thuật
            </strong>
            <button
              onClick={() => setShowScopeGuide(false)}
              style={{ background: '#f1f5f9', border: '1px solid #cbd5e1', borderRadius: '6px', padding: '3px 8px', cursor: 'pointer', fontSize: '12px' }}
            >
              ✕
            </button>
          </div>
          <div style={{ fontSize: '12.5px', color: '#334155', lineHeight: 1.6, display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div>
              Tầng 2 được tách lập hoàn toàn để người phụ trách kỹ thuật tự thiết kế phòng ban, luồng code và tool mới mà <strong>không ảnh hưởng Tầng 1 (Xưởng Video)</strong>:
            </div>
            <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '10px', fontFamily: 'monospace', fontSize: '11.5px' }}>
              <div>• Giao diện 3D & Phòng ban: frontend/src/departments/dev_studio/DevFloorScene.tsx</div>
              <div>• Danh sách Agent & Tọa độ: frontend/src/departments/dev_studio/DevFloorConfig.ts</div>
              <div>• Tab xem kết quả Code/Web: frontend/src/departments/dev_studio/DevPreviewTab.tsx</div>
              <div>• Logic Agent Backend: backend/departments/dev_studio/</div>
            </div>
            <div style={{ color: '#475569' }}>
              Xem chi tiết hướng dẫn bàn giao trong file <code>frontend/src/departments/dev_studio/README.md</code>.
            </div>
          </div>
        </div>
      )}

      <div
        style={{
          position: 'absolute',
          bottom: 78,
          left: 16,
          background: 'rgba(255, 255, 255, 0.94)',
          border: '1px solid #a7f3d0',
          borderRadius: '999px',
          padding: '6px 14px',
          fontSize: '12px',
          fontWeight: 600,
          color: '#047857',
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          boxShadow: '0 6px 18px rgba(15, 23, 42, 0.1)',
          zIndex: 18,
          pointerEvents: 'none',
        }}
      >
        <span style={{ width: '8px', height: '8px', borderRadius: '999px', background: '#10b981' }} />
        <span>Tầng 2 (Dev Studio) • {queuedCount} nhiệm vụ đang chờ trong hàng đợi</span>
      </div>
    </div>
  );
};
