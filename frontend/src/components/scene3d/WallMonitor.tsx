import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Line, RoundedBox, Text } from '@react-three/drei';
import * as THREE from 'three';
import { type AgentState } from '../../types/office';

interface Props {
  agents: Record<string, AgentState>;
  pipeline: string[];
  totalTokens: number;
  costUsd: number;
  logs: string[];
}

interface StationDef {
  id: string;
  stepKey: string;
  label: string;
  color: string;
  x: number;
}

const STATIONS: StationDef[] = [
  { id: 'ceo', stepKey: 'ceo', label: 'CEO', color: '#f59e0b', x: -4.95 },
  { id: 'trend_hunter', stepKey: 'rnd_research', label: 'R&D LAB', color: '#38bdf8', x: -1.65 },
  { id: 'media_director', stepKey: 'media_storyboard', label: 'MEDIA STUDIO', color: '#c084fc', x: 1.65 },
  { id: 'fullstack_dev', stepKey: 'dev_studio', label: 'DEV STUDIO', color: '#4ade80', x: 4.95 },
];

const CARD_W = 2.24;
const CARD_H = 1.06;
const FLOW_Y = 0.72;

type FlowNodeState = 'SKIPPED' | 'WORKING' | 'WAITING' | 'DONE' | 'READY';

const FlowParticles: React.FC<{
  fromX: number;
  toX: number;
  isBypass: boolean;
  color: string;
}> = ({ fromX, toX, isBypass, color }) => {
  const particleRefs = useRef<Array<THREE.Mesh | null>>([null, null, null]);

  useFrame(({ clock }) => {
    const tBase = clock.elapsedTime * 0.95;
    particleRefs.current.forEach((mesh, idx) => {
      if (!mesh) return;
      const progress = (tBase + idx / 3) % 1;
      const x = THREE.MathUtils.lerp(fromX, toX, progress);
      const y = isBypass ? FLOW_Y + Math.sin(progress * Math.PI) * 0.68 : FLOW_Y;
      mesh.position.set(x, y, 0.185);
    });
  });

  return (
    <group>
      {[0, 1, 2].map((idx) => (
        <mesh
          key={idx}
          ref={(el) => {
            particleRefs.current[idx] = el;
          }}
        >
          <sphereGeometry args={[0.065, 12, 12]} />
          <meshStandardMaterial color={color} emissive={color} emissiveIntensity={2.4} />
        </mesh>
      ))}
    </group>
  );
};

export const WallMonitor: React.FC<Props> = ({
  agents,
  pipeline,
  totalTokens,
  costUsd,
  logs,
}) => {
  const stationStates: FlowNodeState[] = useMemo(() => {
    const raw = STATIONS.map((st) => {
      const ag = agents[st.id];
      const artist = st.id === 'media_director' ? agents['visual_artist'] : undefined;
      const isSkipped =
        pipeline.length > 0 && st.stepKey !== 'ceo' && !pipeline.includes(st.stepKey);
      if (isSkipped) return 'SKIPPED' as FlowNodeState;
      if (
        ag?.status === 'WORKING' ||
        ag?.status === 'MOVING' ||
        artist?.status === 'WORKING' ||
        artist?.status === 'MOVING'
      ) {
        return 'WORKING' as FlowNodeState;
      }
      if (ag?.status === 'WAITING_APPROVAL' || artist?.status === 'WAITING_APPROVAL') {
        return 'WAITING' as FlowNodeState;
      }
      if (
        (ag?.context_tokens || 0) > 0 ||
        (ag?.active_artifacts?.length || 0) > 0 ||
        (artist?.context_tokens || 0) > 0 ||
        (artist?.active_artifacts?.length || 0) > 0
      ) {
        return 'DONE' as FlowNodeState;
      }
      return 'READY' as FlowNodeState;
    });

    // If a later non-skipped station is already WORKING/WAITING/DONE, earlier non-skipped READY stations are DONE
    let seenLaterProgress = false;
    for (let i = raw.length - 1; i >= 0; i--) {
      if (raw[i] === 'WORKING' || raw[i] === 'WAITING' || raw[i] === 'DONE') {
        seenLaterProgress = true;
      } else if (raw[i] === 'READY' && seenLaterProgress) {
        raw[i] = 'DONE';
      }
    }
    return raw;
  }, [agents, pipeline]);

  const activeIdx = stationStates.findIndex((s) => s === 'WORKING');
  let prevActiveIdx = -1;
  if (activeIdx > 0) {
    for (let i = activeIdx - 1; i >= 0; i--) {
      if (stationStates[i] !== 'SKIPPED') {
        prevActiveIdx = i;
        break;
      }
    }
  }

  const isBypassActive = activeIdx > 0 && prevActiveIdx >= 0 && activeIdx - prevActiveIdx > 1;
  const bypassPoints = useMemo(() => {
    if (!isBypassActive) return [];
    const x1 = STATIONS[prevActiveIdx].x;
    const x2 = STATIONS[activeIdx].x;
    const pts: Array<[number, number, number]> = [];
    for (let i = 0; i <= 16; i++) {
      const p = i / 16;
      pts.push([
        THREE.MathUtils.lerp(x1, x2, p),
        FLOW_Y + Math.sin(p * Math.PI) * 0.68,
        0.165,
      ]);
    }
    return pts;
  }, [isBypassActive, prevActiveIdx, activeIdx]);

  const budgetMax = Math.max(25000, Math.ceil(totalTokens / 10000) * 10000);
  const budgetRatio = Math.min(1, totalTokens / budgetMax);
  const budgetFillW = Math.max(0.08, 13.0 * budgetRatio);
  const budgetColor =
    budgetRatio > 0.8 ? '#f43f5e' : budgetRatio > 0.5 ? '#eab308' : '#22c55e';

  const activeAgentEntry = Object.entries(agents).find(
    ([, ag]) => ag.status === 'WORKING' || ag.status === 'MOVING' || ag.status === 'WAITING_APPROVAL'
  );
  const liveHeadline = activeAgentEntry
    ? `[${activeAgentEntry[0].toUpperCase()}] ${activeAgentEntry[1].current_task}`
    : pipeline.length > 0
      ? `PIPELINE: ${pipeline.join(' -> ')}`
      : 'STATUS: STANDBY - READY FOR DIRECTIVE';
  const latestLog = logs[logs.length - 1] || '[System] Ready.';
  const prevLog = logs[logs.length - 2] || '';

  return (
    <group position={[0, 3.15, -5.2]} rotation={[0.06, 0, 0]}>
      {/* Outer metallic LED wall housing */}
      <RoundedBox args={[14.6, 4.45, 0.24]} radius={0.08} castShadow>
        <meshStandardMaterial color="#0f172a" metalness={0.75} roughness={0.25} />
      </RoundedBox>

      {/* Top neon accent bar */}
      <mesh position={[0, 2.24, 0.04]}>
        <boxGeometry args={[14.6, 0.07, 0.16]} />
        <meshStandardMaterial color="#d946ef" emissive="#d946ef" emissiveIntensity={1.6} />
      </mesh>

      {/* Inner LED screen surface */}
      <mesh position={[0, 0, 0.125]}>
        <planeGeometry args={[14.1, 4.0]} />
        <meshStandardMaterial
          color="#050914"
          emissive="#081122"
          emissiveIntensity={0.35}
          roughness={0.35}
        />
      </mesh>

      {/* Top Title Row */}
      <Text
        position={[-6.5, 1.66, 0.145]}
        anchorX="left"
        anchorY="middle"
        fontSize={0.25}
        color="#f472b6"
      >
        AGENT HQ // DYNAMIC FLOW MONITOR
      </Text>
      <Text
        position={[6.5, 1.66, 0.145]}
        anchorX="right"
        anchorY="middle"
        fontSize={0.22}
        color="#38bdf8"
      >
        {pipeline.length > 0 ? `ACTIVE ROUTE: ${pipeline.length} STAGES` : 'ROUTER: IDLE'}
      </Text>

      {/* Horizontal Connectors between the 4 station blocks */}
      {[0, 1, 2].map((idx) => {
        const leftState = stationStates[idx];
        const rightState = stationStates[idx + 1];
        const startX = STATIONS[idx].x + CARD_W / 2 + 0.04;
        const endX = STATIONS[idx + 1].x - CARD_W / 2 - 0.14;
        const isDimmed = leftState === 'SKIPPED' || rightState === 'SKIPPED';
        const isFlowDone =
          !isDimmed &&
          leftState === 'DONE' &&
          (rightState === 'DONE' || rightState === 'WORKING' || rightState === 'WAITING');
        const lineColor = isDimmed
          ? '#334155'
          : rightState === 'WORKING'
            ? STATIONS[idx + 1].color
            : isFlowDone
              ? '#22c55e'
              : '#475569';

        return (
          <group key={idx}>
            <Line
              points={[
                [startX, FLOW_Y, 0.15],
                [endX, FLOW_Y, 0.15],
              ]}
              color={lineColor}
              lineWidth={isDimmed ? 1.5 : 3}
              transparent
              opacity={isDimmed ? 0.25 : 0.95}
            />
            <mesh position={[endX + 0.06, FLOW_Y, 0.15]} rotation={[0, 0, -Math.PI / 2]}>
              <coneGeometry args={[0.075, 0.15, 8]} />
              <meshStandardMaterial
                color={lineColor}
                emissive={isFlowDone || rightState === 'WORKING' ? lineColor : '#000000'}
                emissiveIntensity={0.8}
                transparent
                opacity={isDimmed ? 0.25 : 1}
              />
            </mesh>
          </group>
        );
      })}

      {/* Bypass arc line when Dynamic Router skips intermediate room(s) */}
      {isBypassActive && bypassPoints.length > 1 && (
        <Line
          points={bypassPoints}
          color={STATIONS[activeIdx].color}
          lineWidth={2.5}
          transparent
          opacity={0.85}
        />
      )}

      {/* Animated energy particles travelling into the WORKING station */}
      {activeIdx > 0 && prevActiveIdx >= 0 && (
        <FlowParticles
          fromX={
            isBypassActive
              ? STATIONS[prevActiveIdx].x
              : STATIONS[prevActiveIdx].x + CARD_W / 2 + 0.04
          }
          toX={isBypassActive ? STATIONS[activeIdx].x : STATIONS[activeIdx].x - CARD_W / 2 - 0.1}
          isBypass={isBypassActive}
          color={STATIONS[activeIdx].color}
        />
      )}

      {/* 4 Flow Station Blocks */}
      {STATIONS.map((st, idx) => {
        const ag = agents[st.id];
        const artist = st.id === 'media_director' ? agents['visual_artist'] : undefined;
        const flowState = stationStates[idx];
        const isSkipped = flowState === 'SKIPPED';
        const isWorking = flowState === 'WORKING';
        const isDone = flowState === 'DONE';
        const isWaiting = flowState === 'WAITING';

        const borderColor = isSkipped
          ? '#334155'
          : isDone
            ? '#22c55e'
            : isWorking
              ? st.color
              : isWaiting
                ? '#ef4444'
                : '#475569';

        const cardBg = isSkipped
          ? '#070b14'
          : isDone
            ? '#071d14'
            : isWorking
              ? '#0f1b33'
              : '#0b1324';

        const opacity = isSkipped ? 0.25 : 1;
        const tokens = (ag?.context_tokens || 0) + (artist?.context_tokens || 0);
        const activeModel =
          artist && (artist.status === 'WORKING' || artist.status === 'MOVING')
            ? artist.current_model
            : ag?.current_model || '';
        const statusSub = isSkipped
          ? 'SKIPPED (0t)'
          : isDone
            ? `DONE • ${tokens.toLocaleString()}t`
            : isWorking
              ? `${artist?.status === 'WORKING' ? 'PRODUCING' : ag?.status || 'WORKING'} • ${tokens.toLocaleString()}t`
              : isWaiting
                ? `APPROVAL • ${tokens.toLocaleString()}t`
                : 'READY';

        return (
          <group key={st.id} position={[st.x, FLOW_Y, 0]}>
            {/* Glowing border frame */}
            <RoundedBox args={[CARD_W + 0.08, CARD_H + 0.08, 0.03]} radius={0.07} position={[0, 0, 0.135]}>
              <meshStandardMaterial
                color={borderColor}
                emissive={isWorking || isDone || isWaiting ? borderColor : '#000000'}
                emissiveIntensity={isWorking ? 1.85 : isDone ? 0.75 : isWaiting ? 1.2 : 0}
                transparent
                opacity={opacity}
              />
            </RoundedBox>

            {/* Card inner surface */}
            <RoundedBox args={[CARD_W, CARD_H, 0.04]} radius={0.05} position={[0, 0, 0.14]}>
              <meshStandardMaterial color={cardBg} transparent opacity={opacity} />
            </RoundedBox>

            {/* Station status LED */}
            <mesh position={[-CARD_W / 2 + 0.22, 0.25, 0.168]}>
              <sphereGeometry args={[0.065, 12, 12]} />
              <meshStandardMaterial
                color={borderColor}
                emissive={borderColor}
                emissiveIntensity={isSkipped ? 0.1 : 1.8}
                transparent
                opacity={opacity}
              />
            </mesh>

            <Text
              position={[-CARD_W / 2 + 0.36, 0.25, 0.17]}
              anchorX="left"
              anchorY="middle"
              fontSize={0.18}
              color={isSkipped ? '#64748b' : '#f8fafc'}
              fillOpacity={opacity}
            >
              {st.label}
            </Text>

            <Text
              position={[0, -0.06, 0.17]}
              anchorX="center"
              anchorY="middle"
              fontSize={0.15}
              color={borderColor}
              fillOpacity={opacity}
            >
              {statusSub}
            </Text>

            <Text
              position={[0, -0.32, 0.17]}
              anchorX="center"
              anchorY="middle"
              fontSize={0.115}
              color="#94a3b8"
              fillOpacity={opacity}
              maxWidth={CARD_W - 0.22}
            >
              {isSkipped ? 'Route omitted' : activeModel}
            </Text>
          </group>
        );
      })}

      {/* Divider between Flow Graph and Budget/Log Telemetry */}
      <mesh position={[0, -0.03, 0.138]}>
        <planeGeometry args={[13.2, 0.02]} />
        <meshBasicMaterial color="#1e293b" />
      </mesh>

      {/* Bottom Half: Session Token Budget Meter */}
      <Text
        position={[-6.5, -0.27, 0.15]}
        anchorX="left"
        anchorY="middle"
        fontSize={0.17}
        color="#94a3b8"
      >
        SESSION TOKEN BUDGET
      </Text>
      <Text
        position={[6.5, -0.27, 0.15]}
        anchorX="right"
        anchorY="middle"
        fontSize={0.18}
        color="#38bdf8"
      >
        {`${totalTokens.toLocaleString()} / ${budgetMax.toLocaleString()} tok  ($${costUsd})`}
      </Text>

      {/* Budget Progress Track */}
      <mesh position={[0, -0.54, 0.14]}>
        <planeGeometry args={[13.0, 0.22]} />
        <meshBasicMaterial color="#0f172a" />
      </mesh>
      <mesh position={[-6.5 + budgetFillW / 2, -0.54, 0.148]}>
        <planeGeometry args={[budgetFillW, 0.16]} />
        <meshStandardMaterial
          color={budgetColor}
          emissive={budgetColor}
          emissiveIntensity={0.8}
        />
      </mesh>

      {/* Bottom Half: Live Status & Latest Log Feed */}
      <RoundedBox args={[13.0, 0.92, 0.02]} radius={0.04} position={[0, -1.26, 0.135]}>
        <meshStandardMaterial color="#091120" />
      </RoundedBox>
      <Text
        position={[-6.25, -0.98, 0.155]}
        anchorX="left"
        anchorY="middle"
        fontSize={0.17}
        color="#facc15"
        maxWidth={12.5}
      >
        {liveHeadline}
      </Text>
      {prevLog && (
        <Text
          position={[-6.25, -1.26, 0.155]}
          anchorX="left"
          anchorY="middle"
          fontSize={0.14}
          color="#64748b"
          maxWidth={12.5}
        >
          {`> ${prevLog}`}
        </Text>
      )}
      <Text
        position={[-6.25, -1.52, 0.155]}
        anchorX="left"
        anchorY="middle"
        fontSize={0.15}
        color="#cbd5e1"
        maxWidth={12.5}
      >
        {`> ${latestLog}`}
      </Text>
    </group>
  );
};
