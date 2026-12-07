import React from 'react';
import { Html, RoundedBox } from '@react-three/drei';
import { type AgentState } from '../../types/office';

export const WallMonitor: React.FC<{ agents: Record<string, AgentState>; logs: string[]; totalTokens: number }> = ({
  agents, logs, totalTokens
}) => (
  <group position={[0, 3.1, -5.2]} rotation={[0.08, 0, 0]}>
    <RoundedBox args={[14.5, 4.4, 0.2]} radius={0.08}>
      <meshStandardMaterial color="#0f172a" metalness={0.6} roughness={0.2} />
    </RoundedBox>
    <mesh position={[0, 2.22, 0.05]}>
      <boxGeometry args={[14.5, 0.06, 0.15]} />
      <meshBasicMaterial color="#d946ef" />
    </mesh>
    <Html transform distanceFactor={7.2} position={[0, 0, 0.12]}>
      <div style={{
        width: '960px', height: '280px', background: 'linear-gradient(180deg, #0b1120 0%, #090d16 100%)',
        border: '1px solid #334155', borderRadius: '8px', padding: '14px 20px', color: '#e2e8f0',
        display: 'flex', flexDirection: 'column', justifyContent: 'space-between', userSelect: 'none'
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #1e293b', paddingBottom: '8px' }}>
          <span style={{ fontWeight: 800, color: '#f472b6', fontSize: '15px' }}>■ TRUNG TÂM GIÁM SÁT</span>
          <div style={{ display: 'flex', gap: '28px', fontSize: '12px' }}>
            <div>ĐANG LÀM: <strong style={{ color: '#facc15', fontSize: '15px' }}>{Object.values(agents).filter((a) => a.status === 'WORKING').length}</strong></div>
            <div>TOKEN ĐÃ DÙNG: <strong style={{ color: '#38bdf8', fontSize: '15px' }}>{totalTokens.toLocaleString()}</strong></div>
            <div style={{ color: '#38bdf8', fontFamily: 'monospace', fontSize: '15px', fontWeight: 700 }}>LIVE SYNC</div>
          </div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.2fr', gap: '20px', flex: 1, paddingTop: '10px', overflow: 'hidden' }}>
          <div>
            <div style={{ fontSize: '11px', color: '#94a3b8', fontWeight: 700, marginBottom: '8px' }}>NHIỆM VỤ ĐÃ GIAO</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              {Object.entries(agents).map(([key, ag]) => (
                <div key={key} style={{ display: 'flex', justifyContent: 'space-between', background: 'rgba(30,41,59,0.5)', padding: '5px 10px', borderRadius: '4px', fontSize: '12px' }}>
                  <span style={{ color: '#38bdf8', fontWeight: 600 }}>{key.toUpperCase()}</span>
                  <span style={{ color: '#cbd5e1', maxWidth: '210px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{ag.current_task}</span>
                  <span style={{ padding: '2px 6px', borderRadius: '4px', fontSize: '10px', fontWeight: 700, background: ag.status === 'WORKING' ? '#854d0e' : '#065f46', color: ag.status === 'WORKING' ? '#fef08a' : '#6ee7b7' }}>{ag.status}</span>
                </div>
              ))}
            </div>
          </div>
          <div style={{ borderLeft: '1px solid #1e293b', paddingLeft: '16px' }}>
            <div style={{ fontSize: '11px', color: '#94a3b8', fontWeight: 700, marginBottom: '8px' }}>HOẠT ĐỘNG TRỰC TIẾP</div>
            <div style={{ fontFamily: 'monospace', fontSize: '11px', display: 'flex', flexDirection: 'column', gap: '4px', color: '#94a3b8' }}>
              {logs.slice(-6).map((log, i) => (
                <div key={i} style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}><span style={{ color: '#38bdf8' }}>›</span> {log}</div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </Html>
  </group>
);