import React, { useEffect, useState } from 'react';
import { type UsageLedger } from '../../types/office';

interface Props {
  connected: boolean;
  workingCount: number;
  tasksCompleted: number;
  totalTokens: number;
  costUsd: number;
  ledger: UsageLedger;
  hasNewArtifacts: boolean;
  onOpenArtifacts: () => void;
  isLiteMode: boolean;
  onToggleLiteMode: () => void;
  onRunDefault: () => void;
}

export const TopHeader: React.FC<Props> = ({
  connected,
  workingCount,
  tasksCompleted,
  totalTokens,
  costUsd,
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
        height: '54px',
        background: '#0b1120',
        borderBottom: '1px solid #1e293b',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '0 18px',
        zIndex: 20,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '18px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div
            style={{
              width: '30px',
              height: '30px',
              borderRadius: '8px',
              background: 'linear-gradient(135deg, #6366f1, #ec4899)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontWeight: 900,
              fontSize: '14px',
            }}
          >
            HQ
          </div>
          <div>
            <div style={{ fontSize: '13px', fontWeight: 800, letterSpacing: '0.5px' }}>AGENT HQ</div>
            <div style={{ fontSize: '10px', color: '#64748b' }}>Trung tâm điều hành đội ngũ AI</div>
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            gap: '16px',
            borderLeft: '1px solid #1e293b',
            paddingLeft: '16px',
            fontSize: '11px',
          }}
        >
          <div>
            <div style={{ color: '#64748b', fontSize: '9px' }}>TRẠNG THÁI</div>
            <div style={{ color: connected ? '#22c55e' : '#ef4444', fontWeight: 700 }}>
              {connected ? '● Trực tuyến' : '○ Mất kết nối'}
            </div>
          </div>
          <div>
            <div style={{ color: '#64748b', fontSize: '9px' }}>ĐANG LÀM</div>
            <div style={{ color: '#facc15', fontWeight: 800, fontSize: '13px' }}>{workingCount}</div>
          </div>
          <div>
            <div style={{ color: '#64748b', fontSize: '9px' }}>PHIÊN NÀY (XONG)</div>
            <div style={{ color: '#4ade80', fontWeight: 800, fontSize: '13px' }}>{tasksCompleted}</div>
          </div>
          <div>
            <div style={{ color: '#64748b', fontSize: '9px' }}>TOKEN PHIÊN NÀY</div>
            <div style={{ color: '#38bdf8', fontWeight: 800, fontSize: '13px' }}>
              {totalTokens.toLocaleString()}
              <span style={{ color: '#f472b6', fontSize: '10px', marginLeft: '6px' }}>
                (${costUsd})
              </span>
            </div>
          </div>
          <div
            style={{
              borderLeft: '1px solid #1e293b',
              paddingLeft: '16px',
            }}
          >
            <div style={{ color: '#64748b', fontSize: '9px' }}>
              TỔNG TÍCH LŨY (ALL-TIME • {ledger.total_missions_completed} JOB)
            </div>
            <div style={{ color: '#a78bfa', fontWeight: 800, fontSize: '13px' }}>
              {ledger.all_time_tokens.toLocaleString()} tok
              <span style={{ color: '#f472b6', fontSize: '10px', marginLeft: '6px' }}>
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
            background: hasNewArtifacts
              ? 'rgba(34, 197, 94, 0.2)'
              : 'rgba(56, 189, 248, 0.12)',
            border: hasNewArtifacts ? '1.5px solid #22c55e' : '1px solid #38bdf8',
            color: hasNewArtifacts ? '#86efac' : '#7dd3fc',
            boxShadow: hasNewArtifacts ? '0 0 14px rgba(34, 197, 94, 0.45)' : 'none',
            padding: '5px 12px',
            borderRadius: '6px',
            fontSize: '11px',
            fontWeight: 700,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
          }}
        >
          <span>📦 Kết quả & Kho lưu trữ</span>
          {hasNewArtifacts && (
            <span
              style={{
                background: '#22c55e',
                color: '#052e16',
                fontSize: '9px',
                fontWeight: 900,
                padding: '1px 5px',
                borderRadius: '999px',
              }}
            >
              MỚI
            </span>
          )}
        </button>

        <button
          onClick={onToggleLiteMode}
          title="Chuyển đổi giữa chế độ 3D WebGL và 2D Lite tiết kiệm GPU/Pin"
          style={{
            background: isLiteMode ? 'rgba(56, 189, 248, 0.18)' : 'rgba(148, 163, 184, 0.12)',
            border: isLiteMode ? '1px solid #38bdf8' : '1px solid #475569',
            color: isLiteMode ? '#38bdf8' : '#cbd5e1',
            padding: '5px 11px',
            borderRadius: '6px',
            fontSize: '11px',
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          {isLiteMode ? '⚡ 2D Lite' : '🖥️ 3D View'}
        </button>

        <button
          onClick={onRunDefault}
          style={{
            background: 'rgba(34, 197, 94, 0.15)',
            border: '1px solid #22c55e',
            color: '#4ade80',
            padding: '5px 12px',
            borderRadius: '6px',
            fontSize: '11px',
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          ▶ Chạy quy trình
        </button>
        <span style={{ fontFamily: 'monospace', fontSize: '14px', color: '#38bdf8', fontWeight: 700 }}>
          {clock}
        </span>
      </div>
    </header>
  );
};
