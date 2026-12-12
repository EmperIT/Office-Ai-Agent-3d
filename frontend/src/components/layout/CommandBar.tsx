import React, { useState } from 'react';
import {
  type ControlMode,
  type DispatchMode,
  type StyleKit,
  type VoiceOption,
} from '../../types/office';

interface Props {
  prompt: string;
  connected: boolean;
  styleKits: StyleKit[];
  selectedStyleKitId: string;
  controlMode: ControlMode;
  dispatchMode: DispatchMode;
  voices: VoiceOption[];
  onSelectStyleKit: (id: string) => void;
  onChangeControlMode: (mode: ControlMode) => void;
  onChangeDispatchMode: (mode: DispatchMode) => void;
  onSaveStyleKit: (kit: Partial<StyleKit>) => Promise<void>;
  onChange: (val: string) => void;
  onSubmit: () => void;
}

export const CommandBar: React.FC<Props> = ({
  prompt,
  connected,
  styleKits,
  selectedStyleKitId,
  controlMode,
  dispatchMode,
  voices,
  onSelectStyleKit,
  onChangeControlMode,
  onChangeDispatchMode,
  onSaveStyleKit,
  onChange,
  onSubmit,
}) => {
  const [showKitEditor, setShowKitEditor] = useState(false);
  const [kitName, setKitName] = useState('');
  const [kitTone, setKitTone] = useState('Ngắn gọn, thực chiến, cuốn hút ngay từ 3 giây đầu.');
  const [kitVisual, setKitVisual] = useState('Clean modern cinematic studio, high contrast, no embedded text');
  const [kitVoice, setKitVoice] = useState('vi-VN-NamMinhNeural');
  const [kitRatio, setKitRatio] = useState('9:16');
  const [savingKit, setSavingKit] = useState(false);

  const handleCreateKit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!kitName.trim()) return;
    setSavingKit(true);
    try {
      await onSaveStyleKit({
        name: kitName.trim(),
        tone_of_voice: kitTone.trim(),
        visual_style: kitVisual.trim(),
        tts_voice: kitVoice,
        aspect_ratio: kitRatio,
        hook_rule: 'Mở đầu bằng hook gây tò mò trong 3 giây đầu.',
        cta_template: 'Follow kênh để xem thêm nội dung hữu ích!',
      });
      setKitName('');
      setShowKitEditor(false);
    } finally {
      setSavingKit(false);
    }
  };

  return (
    <div
      style={{
        position: 'absolute',
        bottom: 16,
        left: '50%',
        transform: 'translateX(-50%)',
        width: 'min(980px, 95%)',
        zIndex: 20,
      }}
    >
      {showKitEditor && (
        <form
          onSubmit={handleCreateKit}
          style={{
            marginBottom: '10px',
            background: '#ffffff',
            border: '1px solid #cbd5e1',
            borderRadius: '14px',
            padding: '14px',
            boxShadow: '0 14px 34px rgba(15, 23, 42, 0.14)',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <strong style={{ fontSize: '12.5px', color: '#0f172a' }}>
              🎨 Tạo Style Kit mới (Gu kênh riêng)
            </strong>
            <button
              type="button"
              onClick={() => setShowKitEditor(false)}
              style={{ background: 'none', border: 'none', color: '#64748b', cursor: 'pointer', fontSize: '13px' }}
            >
              ✕
            </button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 180px 100px', gap: '8px' }}>
            <input
              value={kitName}
              onChange={(e) => setKitName(e.target.value)}
              placeholder="Tên kênh / Style Kit (VD: Kênh Review AI 60s)"
              required
              style={{
                border: '1px solid #cbd5e1',
                borderRadius: '8px',
                padding: '6px 10px',
                fontSize: '12px',
                color: '#0f172a',
              }}
            />
            <select
              value={kitVoice}
              onChange={(e) => setKitVoice(e.target.value)}
              style={{
                border: '1px solid #cbd5e1',
                borderRadius: '8px',
                padding: '6px 8px',
                fontSize: '11.5px',
                color: '#0f172a',
              }}
            >
              {voices.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label}
                </option>
              ))}
            </select>
            <select
              value={kitRatio}
              onChange={(e) => setKitRatio(e.target.value)}
              style={{
                border: '1px solid #cbd5e1',
                borderRadius: '8px',
                padding: '6px 8px',
                fontSize: '11.5px',
                color: '#0f172a',
              }}
            >
              <option value="9:16">9:16 Dọc</option>
              <option value="16:9">16:9 Ngang</option>
            </select>
          </div>

          <input
            value={kitTone}
            onChange={(e) => setKitTone(e.target.value)}
            placeholder="Giọng văn / Tone (VD: Gắt gao, hài hước, xưng mình - bạn)"
            style={{
              border: '1px solid #cbd5e1',
              borderRadius: '8px',
              padding: '6px 10px',
              fontSize: '12px',
              color: '#0f172a',
            }}
          />

          <div style={{ display: 'flex', gap: '8px' }}>
            <input
              value={kitVisual}
              onChange={(e) => setKitVisual(e.target.value)}
              placeholder="Gu hình ảnh (Tiếng Anh cho AI vẽ)"
              style={{
                flex: 1,
                border: '1px solid #cbd5e1',
                borderRadius: '8px',
                padding: '6px 10px',
                fontSize: '12px',
                color: '#0f172a',
              }}
            />
            <button
              type="submit"
              disabled={savingKit || !kitName.trim()}
              style={{
                background: '#2563eb',
                color: '#ffffff',
                border: 'none',
                borderRadius: '8px',
                padding: '6px 14px',
                fontSize: '12px',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              {savingKit ? 'Đang lưu...' : 'Lưu Style Kit'}
            </button>
          </div>
        </form>
      )}

      <div
        style={{
          background: 'rgba(255, 255, 255, 0.96)',
          backdropFilter: 'blur(12px)',
          border: '1px solid #cbd5e1',
          borderRadius: '14px',
          padding: '8px 12px',
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          boxShadow: '0 10px 28px rgba(15, 23, 42, 0.14)',
        }}
      >
        <span style={{ color: connected ? '#16a34a' : '#dc2626', fontSize: '11px' }}>●</span>

        {/* Master Dispatch Mode vs Direct Floor 1 */}
        <button
          type="button"
          onClick={() => onChangeDispatchMode(dispatchMode === 'discuss' ? 'direct_video' : 'discuss')}
          title="Qua Điều phối: Tổng Điều Phối trình bày kế hoạch để bạn bàn luận & chốt tầng trước | Thẳng Tầng 1: Bỏ qua bước bàn tuyến"
          style={{
            background: dispatchMode === 'discuss' ? '#e0f2fe' : '#f1f5f9',
            color: dispatchMode === 'discuss' ? '#0369a1' : '#334155',
            border: dispatchMode === 'discuss' ? '1px solid #7dd3fc' : '1px solid #cbd5e1',
            borderRadius: '8px',
            padding: '5px 9px',
            fontSize: '11px',
            fontWeight: 800,
            cursor: 'pointer',
            whiteSpace: 'nowrap',
          }}
        >
          {dispatchMode === 'discuss' ? '💠 Qua Điều phối' : '🎬 Thẳng Tầng 1'}
        </button>

        {/* Strict Gate vs Standard inside Floor 1 */}
        <button
          type="button"
          onClick={() => onChangeControlMode(controlMode === 'strict' ? 'standard' : 'strict')}
          title="Chế độ duyệt dưới Tầng 1: Duyệt từng bước (Chiến lược + Kịch bản) hoặc 1 Cổng Kịch bản"
          style={{
            background: controlMode === 'strict' ? '#fef3c7' : '#eff6ff',
            color: controlMode === 'strict' ? '#b45309' : '#1d4ed8',
            border: controlMode === 'strict' ? '1px solid #f59e0b' : '1px solid #bfdbfe',
            borderRadius: '8px',
            padding: '5px 8px',
            fontSize: '11px',
            fontWeight: 800,
            cursor: 'pointer',
            whiteSpace: 'nowrap',
          }}
        >
          {controlMode === 'strict' ? '🔒 Duyệt từng bước' : '⚡ 1 Cổng'}
        </button>

        <select
          value={selectedStyleKitId}
          onChange={(e) => onSelectStyleKit(e.target.value)}
          title="Chọn Style Kit (Phong cách kênh & Giọng đọc)"
          style={{
            background: '#f1f5f9',
            color: '#1e293b',
            border: '1px solid #cbd5e1',
            borderRadius: '8px',
            padding: '5px 8px',
            fontSize: '11px',
            fontWeight: 700,
            maxWidth: '165px',
            outline: 'none',
            cursor: 'pointer',
          }}
        >
          {styleKits.map((k) => (
            <option key={k.id} value={k.id}>
              🎨 {k.name}
            </option>
          ))}
        </select>

        <button
          type="button"
          onClick={() => setShowKitEditor((v) => !v)}
          title="Tạo Style Kit mới cho kênh riêng"
          style={{
            background: '#eff6ff',
            color: '#1d4ed8',
            border: '1px solid #bfdbfe',
            borderRadius: '8px',
            padding: '5px 8px',
            fontSize: '11px',
            fontWeight: 700,
            cursor: 'pointer',
            whiteSpace: 'nowrap',
          }}
        >
          + Gu
        </button>

        <input
          value={prompt}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && onSubmit()}
          placeholder={
            dispatchMode === 'discuss'
              ? 'Giao yêu cầu cho Tổng Điều Phối (sẽ trình kế hoạch để bạn bàn luận & chốt tầng)...'
              : 'Giao thẳng cho Tầng 1 Video (sẽ dừng duyệt Chiến lược & Kịch bản)...'
          }
          style={{
            flex: 1,
            background: 'transparent',
            border: 'none',
            color: '#0f172a',
            fontSize: '12.5px',
            outline: 'none',
          }}
        />

        <button
          onClick={onSubmit}
          disabled={!connected}
          style={{
            background: 'linear-gradient(135deg, #2563eb, #0891b2)',
            color: '#ffffff',
            border: 'none',
            borderRadius: '10px',
            width: '34px',
            height: '34px',
            fontWeight: 800,
            cursor: connected ? 'pointer' : 'not-allowed',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 2px 8px rgba(37, 99, 235, 0.3)',
          }}
        >
          ↑
        </button>
      </div>
    </div>
  );
};