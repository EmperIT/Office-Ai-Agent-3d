import React, { useEffect, useState } from 'react';
import { type UsageLedger } from '../../types/office';

export type OfficeFloor = 'video' | 'dev';

interface Props {
  activeFloor: OfficeFloor;
  onChangeFloor: (floor: OfficeFloor) => void;
  connected: boolean;
  workingCount: number;
  tasksCompleted: number;
  totalTokens: number;
  costUsd: number;
  qaScore: number;
  ledger: UsageLedger;
  hasNewArtifacts: boolean;
  onOpenArtifacts: () => void;
  isLiteMode: boolean;
  onToggleLiteMode: () => void;
  onRunDefault: () => void;
}

export const TopHeader: React.FC<Props> = ({
  activeFloor,
  onChangeFloor,
  connected,
  workingCount,
  tasksCompleted,
  totalTokens,
  costUsd,
  qaScore,
  ledger,
  hasNewArtifacts,
  onOpenArtifacts,
  isLiteMode,
  onToggleLiteMode,
  onRunDefault,
}) => {
  const [clock, setClock] = useState('');

  useEffect(() => {
    const timer = setInterval(
      () => setClock(new Date().toLocaleTimeString('vi-VN', { hour12: false })),
      1000
    );
    return () => clearInterval(timer);
  }, []);

  return (
    <header
      style={{
        height: '56px',
        background: '#ffffff',
        borderBottom: '1px solid #e2e8f0',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '0 16px',
        zIndex: 20,
        boxShadow: '0 1px 4px rgba(15, 23, 42, 0.04)',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div
            style={{
              width: '32px',
              height: '32px',
              borderRadius: '9px',
              background:
                activeFloor === 'video'
                  ? 'linear-gradient(135deg, #2563eb, #06b6d4)'
                  : 'linear-gradient(135deg, #059669, #0d9488)',
              color: '#ffffff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontWeight: 900,
              fontSize: '13px',
              boxShadow: '0 2px 8px rgba(37, 99, 235, 0.25)',
            }}
          >
            {activeFloor === 'video' ? 'T1' : 'T2'}
          </div>
          <div>
            <div style={{ fontSize: '13px', fontWeight: 800, color: '#0f172a', letterSpacing: '0.2px' }}>
              {activeFloor === 'video' ? 'VIDEO STUDIO HQ' : 'DEV & TOOL FORGE'}
            </div>
            <div style={{ fontSize: '10px', color: '#64748b' }}>
              {activeFloor === 'video' ? 'Tầng 1 • Xưởng Video AI' : 'Tầng 2 • Khung Phòng Kỹ Thuật'}
            </div>
          </div>
        </div>

        {/* Multi-Floor Switcher */}
        <div
          style={{
            display: 'flex',
            background: '#f1f5f9',
            padding: '3px',
            borderRadius: '10px',
            border: '1px solid #cbd5e1',
            gap: '3px',
          }}
        >
          <button
            type="button"
            onClick={() => onChangeFloor('video')}
            style={{
              background: activeFloor === 'video' ? '#ffffff' : 'transparent',
              color: activeFloor === 'video' ? '#1d4ed8' : '#64748b',
              border: activeFloor === 'video' ? '1px solid #bfdbfe' : '1px solid transparent',
              borderRadius: '7px',
              padding: '4px 10px',
              fontSize: '11px',
              fontWeight: 800,
              cursor: 'pointer',
              boxShadow: activeFloor === 'video' ? '0 1px 4px rgba(15, 23, 42, 0.08)' : 'none',
            }}
          >
            🎬 Tầng 1: Video
          </button>
          <button
            type="button"
            onClick={() => onChangeFloor('dev')}
            style={{
              background: activeFloor === 'dev' ? '#ffffff' : 'transparent',
              color: activeFloor === 'dev' ? '#047857' : '#64748b',
              border: activeFloor === 'dev' ? '1px solid #a7f3d0' : '1px solid transparent',
              borderRadius: '7px',
              padding: '4px 10px',
              fontSize: '11px',
              fontWeight: 800,
              cursor: 'pointer',
              boxShadow: activeFloor === 'dev' ? '0 1px 4px rgba(15, 23, 42, 0.08)' : 'none',
            }}
          >
            💻 Tầng 2: Dev
          </button>
        </div>

        <div
          style={{
            display: 'flex',
            gap: '14px',
            borderLeft: '1px solid #e2e8f0',
            paddingLeft: '14px',
            fontSize: '11px',
          }}
        >
          <div>
            <div style={{ color: '#64748b', fontSize: '9px', fontWeight: 700 }}>TRẠNG THÁI</div>
            <div style={{ color: connected ? '#16a34a' : '#dc2626', fontWeight: 700 }}>
              {connected ? '● Trực tuyến' : '○ Mất kết nối'}
            </div>
          </div>
          <div>
            <div style={{ color: '#64748b', fontSize: '9px', fontWeight: 700 }}>ĐANG LÀM</div>
            <div style={{ color: '#2563eb', fontWeight: 800, fontSize: '13px' }}>{workingCount}</div>
          </div>
          <div>
            <div style={{ color: '#64748b', fontSize: '9px', fontWeight: 700 }}>VIDEO XONG</div>
            <div style={{ color: '#059669', fontWeight: 800, fontSize: '13px' }}>{tasksCompleted}</div>
          </div>
          {qaScore > 0 && (
            <div>
              <div style={{ color: '#64748b', fontSize: '9px', fontWeight: 700 }}>ĐIỂM QA</div>
              <div style={{ color: qaScore >= 80 ? '#16a34a' : '#d97706', fontWeight: 800, fontSize: '13px' }}>
                {qaScore}/100
              </div>
            </div>
          )}
          <div>
            <div style={{ color: '#64748b', fontSize: '9px', fontWeight: 700 }}>TOKEN PHIÊN NÀY</div>
            <div style={{ color: '#0284c7', fontWeight: 800, fontSize: '13px' }}>
              {totalTokens.toLocaleString()}
              <span style={{ color: '#db2777', fontSize: '10px', marginLeft: '5px' }}>
                (${costUsd})
              </span>
            </div>
          </div>
          <div style={{ borderLeft: '1px solid #e2e8f0', paddingLeft: '16px' }}>
            <div style={{ color: '#64748b', fontSize: '9px', fontWeight: 700 }}>
              TÍCH LŨY ({ledger.total_missions_completed} VIDEO)
            </div>
            <div style={{ color: '#7c3aed', fontWeight: 800, fontSize: '13px' }}>
              {ledger.all_time_tokens.toLocaleString()} tok
              <span style={{ color: '#db2777', fontSize: '10px', marginLeft: '5px' }}>
                (${ledger.all_time_cost_usd})
              </span>
            </div>
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
        <button
          onClick={onOpenArtifacts}
          style={{
            position: 'relative',
            background: hasNewArtifacts ? '#ecfdf5' : '#eff6ff',
            border: hasNewArtifacts ? '1.5px solid #16a34a' : '1px solid #bfdbfe',
            color: hasNewArtifacts ? '#15803d' : '#1d4ed8',
            boxShadow: hasNewArtifacts ? '0 0 12px rgba(22, 163, 74, 0.25)' : 'none',
            padding: '6px 12px',
            borderRadius: '8px',
            fontSize: '11.5px',
            fontWeight: 700,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
          }}
        >
          <span>🎬 Kết quả Video & Kho</span>
          {hasNewArtifacts && (
            <span
              style={{
                background: '#16a34a',
                color: '#ffffff',
                fontSize: '9px',
                fontWeight: 900,
                padding: '1px 6px',
                borderRadius: '999px',
              }}
            >
              MỚI
            </span>
          )}
        </button>

        <button
          onClick={onToggleLiteMode}
          style={{
            background: isLiteMode ? '#e0f2fe' : '#f8fafc',
            border: isLiteMode ? '1px solid #0284c7' : '1px solid #cbd5e1',
            color: isLiteMode ? '#0369a1' : '#334155',
            padding: '6px 11px',
            borderRadius: '8px',
            fontSize: '11.5px',
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          {isLiteMode ? '⚡ 2D Lite' : '🏢 3D Studio'}
        </button>

        <button
          onClick={onRunDefault}
          style={{
            background: '#2563eb',
            border: 'none',
            color: '#ffffff',
            padding: '6px 13px',
            borderRadius: '8px',
            fontSize: '11.5px',
            fontWeight: 700,
            cursor: 'pointer',
            boxShadow: '0 2px 6px rgba(37, 99, 235, 0.25)',
          }}
        >
          ▶ Chạy dây chuyền
        </button>

        <span style={{ fontFamily: 'monospace', fontSize: '13px', color: '#475569', fontWeight: 700 }}>
          {clock}
        </span>
      </div>
    </header>
  );
};
