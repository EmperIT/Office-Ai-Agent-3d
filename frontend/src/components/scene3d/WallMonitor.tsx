import React, { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Line, RoundedBox, Text } from '@react-three/drei';
import * as THREE from 'three';
import { type AgentState, type ControlMode } from '../../types/office';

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
}

type NodeState = 'READY' | 'WORKING' | 'WAITING' | 'DONE' | 'SKIPPED';

const FlowParticles: React.FC<{
  from: [number, number, number];
  to: [number, number, number];
  color: string;
}> = ({ from, to, color }) => {
  const refs = useRef<Array<THREE.Mesh | null>>([null, null]);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime * 1.1;
    refs.current.forEach((mesh, idx) => {
      if (!mesh) return;
      const p = (t + idx * 0.5) % 1;
      mesh.position.set(
        THREE.MathUtils.lerp(from[0], to[0], p),
        THREE.MathUtils.lerp(from[1], to[1], p),
        from[2] + 0.02
      );
    });
  });

  return (
    <group>
      {[0, 1].map((idx) => (
        <mesh
          key={idx}
          ref={(el) => {
            refs.current[idx] = el;
          }}
        >
          <sphereGeometry args={[0.055, 10, 10]} />
          <meshStandardMaterial color={color} emissive={color} emissiveIntensity={2.2} />
        </mesh>
      ))}
    </group>
  );
};

function getAgentNodeState(ag?: AgentState, skipped = false): NodeState {
  if (skipped) return 'SKIPPED';
  if (!ag) return 'READY';
  if (ag.status === 'WORKING' || ag.status === 'MOVING') return 'WORKING';
  if (ag.status === 'WAITING_APPROVAL') return 'WAITING';
  if ((ag.active_artifacts?.length || 0) > 0 || (ag.context_tokens || 0) > 0) return 'DONE';
  return 'READY';
}

function getStateColor(st: NodeState, accent: string): string {
  if (st === 'WORKING') return '#22d3ee';
  if (st === 'WAITING') return '#fb923c';
  if (st === 'DONE') return '#4ade80';
  if (st === 'SKIPPED') return '#475569';
  return accent;
}

const FlowNodeCard: React.FC<{
  x: number;
  y: number;
  w?: number;
  h?: number;
  title: string;
  subtitle: string;
  state: NodeState;
  accent: string;
  gateLabel?: string;
}> = ({ x, y, w = 1.95, h = 0.78, title, subtitle, state, accent, gateLabel }) => {
  const borderColor = getStateColor(state, accent);
  const isLit = state === 'WORKING' || state === 'WAITING' || state === 'DONE';
  const bg =
    state === 'DONE'
      ? '#062619'
      : state === 'WORKING'
        ? '#0c2340'
        : state === 'WAITING'
          ? '#331a08'
          : '#0f1c33';
  const opacity = state === 'SKIPPED' ? 0.35 : 1;

  return (
    <group position={[x, y, 0.14]}>
      <RoundedBox args={[w + 0.06, h + 0.06, 0.02]} radius={0.05} position={[0, 0, -0.005]}>
        <meshStandardMaterial
          color={borderColor}
          emissive={isLit ? borderColor : '#000000'}
          emissiveIntensity={state === 'WORKING' ? 1.7 : state === 'WAITING' ? 1.3 : 0.65}
          transparent
          opacity={opacity}
        />
      </RoundedBox>
      <RoundedBox args={[w, h, 0.024]} radius={0.04}>
        <meshStandardMaterial color={bg} transparent opacity={opacity} />
      </RoundedBox>

      {/* Status LED */}
      <mesh position={[-w / 2 + 0.16, h / 2 - 0.18, 0.018]}>
        <sphereGeometry args={[0.048, 10, 10]} />
        <meshStandardMaterial
          color={borderColor}
          emissive={borderColor}
          emissiveIntensity={1.6}
        />
      </mesh>

      <Text
        position={[-w / 2 + 0.27, h / 2 - 0.18, 0.02]}
        anchorX="left"
        anchorY="middle"
        fontSize={0.125}
        color="#f8fafc"
        maxWidth={w - 0.34}
      >
        {title}
      </Text>

      <Text
        position={[0, -0.14, 0.02]}
        anchorX="center"
        anchorY="middle"
        fontSize={0.1}
        color={state === 'READY' ? '#94a3b8' : borderColor}
        maxWidth={w - 0.16}
      >
        {subtitle}
      </Text>

      {gateLabel && (
        <group position={[0, -h / 2 - 0.12, 0.02]}>
          <RoundedBox args={[1.15, 0.2, 0.015]} radius={0.03}>
            <meshStandardMaterial
              color={state === 'WAITING' ? '#ea580c' : '#92400e'}
              emissive={state === 'WAITING' ? '#f97316' : '#000000'}
              emissiveIntensity={0.8}
            />
          </RoundedBox>
          <Text position={[0, 0, 0.012]} fontSize={0.085} color="#fef3c7">
            {gateLabel}
          </Text>
        </group>
      )}
    </group>
  );
};

export const WallMonitor: React.FC<Props> = ({
  agents,
  pipeline,
  controlMode,
  totalTokens,
  costUsd,
  qaScore,
  warningsCount,
  completedMissions,
  logs,
}) => {
  const skippedRnd = pipeline.length > 0 && !pipeline.includes('rnd_research');

  const stCeo = getAgentNodeState(agents.ceo);
  const stRnd = getAgentNodeState(agents.trend_hunter, skippedRnd);
  const stMedia = getAgentNodeState(agents.media_director);
  const stVoice = getAgentNodeState(agents.voice_producer);
  const stArtist = getAgentNodeState(agents.visual_artist);
  const stEditor = getAgentNodeState(agents.video_editor);
  const stCapcut = getAgentNodeState(agents.capcut_producer);
  const stPublish = stCapcut === 'WORKING' ? 'WORKING' : stEditor === 'WORKING' ? 'WORKING' : stCapcut === 'DONE' ? 'DONE' : stEditor;
  const stQa = getAgentNodeState(agents.qa_publisher);

  const activeCount = Object.values(agents).filter((a) => a.status !== 'IDLE').length;
  const activeAgentEntry = Object.entries(agents).find(
    ([, ag]) => ag.status === 'WORKING' || ag.status === 'MOVING' || ag.status === 'WAITING_APPROVAL'
  );
  const liveHeadline = activeAgentEntry
    ? `[${activeAgentEntry[0].toUpperCase()}] ${activeAgentEntry[1].current_task}`
    : pipeline.length > 0
      ? `QUY TRINH: ${pipeline.join(' -> ')}`
      : 'SAN SANG NHAN LENH SAN XUAT VIDEO';
  const latestLog = logs[logs.length - 1] || '[He thong] San sang.';

  const budgetMax = Math.max(25000, Math.ceil(totalTokens / 10000) * 10000);
  const budgetRatio = Math.min(1, totalTokens / budgetMax);
  const budgetFillW = Math.max(0.08, 7.2 * budgetRatio);

  const zLine = 0.145;

  return (
    <group position={[0, 2.65, -4.85]} rotation={[0.04, 0, 0]}>
      {/* Wide Architectural Display Housing */}
      <RoundedBox args={[15.8, 3.85, 0.2]} radius={0.07} castShadow>
        <meshStandardMaterial color="#1e293b" metalness={0.55} roughness={0.3} />
      </RoundedBox>

      {/* Top Accent Light Bar */}
      <mesh position={[0, 1.94, 0.03]}>
        <boxGeometry args={[15.8, 0.055, 0.14]} />
        <meshStandardMaterial color="#2563eb" emissive="#3b82f6" emissiveIntensity={1.2} />
      </mesh>

      {/* High-Contrast Dark Blue Display Canvas */}
      <mesh position={[0, 0, 0.105]}>
        <planeGeometry args={[15.35, 3.45]} />
        <meshStandardMaterial color="#071022" emissive="#0a1630" emissiveIntensity={0.45} roughness={0.3} />
      </mesh>

      {/* Header Row */}
      <Text position={[-7.35, 1.46, 0.15]} anchorX="left" fontSize={0.21} color="#60a5fa">
        SO DO QUY TRINH SAN XUAT VIDEO // LIVE WORKFLOW MONITOR
      </Text>
      <Text
        position={[7.35, 1.46, 0.15]}
        anchorX="right"
        fontSize={0.16}
        color={controlMode === 'strict' ? '#fbbf24' : '#38bdf8'}
      >
        {`${controlMode === 'strict' ? 'CHE DO: DUYET TUNG BUOC (2 GATE)' : 'CHE DO: 1 CONG KICH BAN'}  |  ACTIVE: ${activeCount}/7`}
      </Text>

      {/* Connector Lines: 1 -> 2 -> 3 -> (4A || 4B) -> 5 -> 6 */}
      <Line points={[[-5.25, 0.56, zLine], [-4.8, 0.56, zLine]]} color={stRnd === 'WORKING' ? '#22d3ee' : '#475569'} lineWidth={2.5} />
      <Line points={[[-2.8, 0.56, zLine], [-2.35, 0.56, zLine]]} color={stMedia === 'WORKING' ? '#c084fc' : '#475569'} lineWidth={2.5} />

      {/* Parallel Split from Node 3 (-0.35, 0.56) into 4A (0.35, 0.98) & 4B (0.35, 0.14) */}
      <Line points={[[-0.35, 0.56, zLine], [0.0, 0.56, zLine], [0.0, 0.98, zLine], [0.38, 0.98, zLine]]} color={stVoice === 'WORKING' ? '#22d3ee' : '#475569'} lineWidth={2.5} />
      <Line points={[[-0.35, 0.56, zLine], [0.0, 0.56, zLine], [0.0, 0.14, zLine], [0.38, 0.14, zLine]]} color={stArtist === 'WORKING' ? '#f472b6' : '#475569'} lineWidth={2.5} />

      {/* Parallel Merge from 4A (2.35, 0.98) & 4B (2.35, 0.14) into Node 5 (3.08, 0.56) */}
      <Line points={[[2.32, 0.98, zLine], [2.72, 0.98, zLine], [2.72, 0.56, zLine], [3.08, 0.56, zLine]]} color={stPublish === 'WORKING' ? '#34d399' : '#475569'} lineWidth={2.5} />
      <Line points={[[2.32, 0.14, zLine], [2.72, 0.14, zLine], [2.72, 0.56, zLine], [3.08, 0.56, zLine]]} color={stPublish === 'WORKING' ? '#34d399' : '#475569'} lineWidth={2.5} />

      {/* 5 -> 6 */}
      <Line points={[[5.05, 0.56, zLine], [5.48, 0.56, zLine]]} color={stQa === 'WORKING' ? '#fbbf24' : '#475569'} lineWidth={2.5} />

      {/* Animated Energy Particles */}
      {stRnd === 'WORKING' && <FlowParticles from={[-5.25, 0.56, zLine]} to={[-4.8, 0.56, zLine]} color="#22d3ee" />}
      {stMedia === 'WORKING' && <FlowParticles from={[-2.8, 0.56, zLine]} to={[-2.35, 0.56, zLine]} color="#c084fc" />}
      {stVoice === 'WORKING' && <FlowParticles from={[0.0, 0.98, zLine]} to={[0.38, 0.98, zLine]} color="#22d3ee" />}
      {stArtist === 'WORKING' && <FlowParticles from={[0.0, 0.14, zLine]} to={[0.38, 0.14, zLine]} color="#f472b6" />}
      {stPublish === 'WORKING' && (
        <>
          <FlowParticles from={[2.32, 0.98, zLine]} to={[3.08, 0.56, zLine]} color="#34d399" />
          <FlowParticles from={[2.32, 0.14, zLine]} to={[3.08, 0.56, zLine]} color="#34d399" />
        </>
      )}
      {stQa === 'WORKING' && <FlowParticles from={[5.05, 0.56, zLine]} to={[5.48, 0.56, zLine]} color="#fbbf24" />}

      {/* 7 Flowchart Stage Nodes */}
      <FlowNodeCard
        x={-6.25}
        y={0.56}
        title="1. DIEU PHOI AI"
        subtitle={stCeo}
        state={stCeo}
        accent="#38bdf8"
      />

      <FlowNodeCard
        x={-3.8}
        y={0.56}
        title="2. CHIEN LUOC"
        subtitle={skippedRnd ? 'SKIPPED' : stRnd}
        state={stRnd}
        accent="#3b82f6"
        gateLabel={controlMode === 'strict' ? 'GATE 1: DUYET' : undefined}
      />

      <FlowNodeCard
        x={-1.35}
        y={0.56}
        title="3. KICH BAN"
        subtitle={stMedia}
        state={stMedia}
        accent="#a855f7"
        gateLabel="GATE: DUYET"
      />

      {/* Parallel Branch Label */}
      <Text position={[1.35, 1.48, 0.15]} fontSize={0.1} color="#67e8f9">
        SONG SONG (PARALLEL)
      </Text>

      <FlowNodeCard
        x={1.35}
        y={0.98}
        h={0.68}
        title="4A. VOICE TTS"
        subtitle={stVoice}
        state={stVoice}
        accent="#06b6d4"
      />

      <FlowNodeCard
        x={1.35}
        y={0.14}
        h={0.68}
        title="4B. HOA SI AI"
        subtitle={stArtist}
        state={stArtist}
        accent="#ec4899"
      />

      <FlowNodeCard
        x={4.06}
        y={0.56}
        title="5. MP4 & CAPCUT PC"
        subtitle={stCapcut === 'WORKING' ? 'CAPCUT SYNC' : stPublish}
        state={stPublish}
        accent="#10b981"
      />

      <FlowNodeCard
        x={6.45}
        y={0.56}
        w={1.9}
        title="6. QA & SEO"
        subtitle={qaScore > 0 ? `${qaScore}/100` : stQa}
        state={stQa}
        accent="#f59e0b"
      />

      {/* Divider */}
      <mesh position={[0, -0.46, 0.12]}>
        <planeGeometry args={[14.7, 0.02]} />
        <meshBasicMaterial color="#1e293b" />
      </mesh>

      {/* Bottom Telemetry & Live Log Strip */}
      <Text position={[-7.35, -0.72, 0.15]} anchorX="left" fontSize={0.14} color="#94a3b8">
        {`TOKEN: ${totalTokens.toLocaleString()} ($${costUsd})`}
      </Text>
      <mesh position={[-3.7, -0.96, 0.13]}>
        <planeGeometry args={[7.2, 0.16]} />
        <meshBasicMaterial color="#0f172a" />
      </mesh>
      <mesh position={[-7.3 + budgetFillW / 2, -0.96, 0.14]}>
        <planeGeometry args={[budgetFillW, 0.12]} />
        <meshStandardMaterial color="#38bdf8" emissive="#0284c7" emissiveIntensity={0.8} />
      </mesh>

      <Text position={[1.3, -0.82, 0.15]} anchorX="left" fontSize={0.17} color="#4ade80">
        {`VIDEO XONG: ${completedMissions}`}
      </Text>
      <Text position={[3.8, -0.82, 0.15]} anchorX="left" fontSize={0.17} color="#38bdf8">
        {`QA: ${qaScore > 0 ? `${qaScore}%` : '--'}`}
      </Text>
      <Text
        position={[5.4, -0.82, 0.15]}
        anchorX="left"
        fontSize={0.17}
        color={warningsCount > 0 ? '#fde047' : '#86efac'}
      >
        {`CANH BAO: ${warningsCount}`}
      </Text>

      {/* Live Headline + Log */}
      <RoundedBox args={[14.7, 0.56, 0.02]} radius={0.04} position={[0, -1.36, 0.125]}>
        <meshStandardMaterial color="#0c182e" />
      </RoundedBox>
      <Text position={[-7.15, -1.25, 0.15]} anchorX="left" fontSize={0.145} color="#facc15" maxWidth={14.2}>
        {liveHeadline}
      </Text>
      <Text position={[-7.15, -1.48, 0.15]} anchorX="left" fontSize={0.12} color="#cbd5e1" maxWidth={14.2}>
        {`> ${latestLog}`}
      </Text>
    </group>
  );
};
