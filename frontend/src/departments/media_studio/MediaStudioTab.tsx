import React, { useState } from 'react';
import { type VoiceOption } from '../../types/office';

export interface TimelineScene {
  scene_number: number;
  duration_sec: number;
  media_type?: 'video' | 'image';
  start_srt: string;
  end_srt: string;
  visual_prompt: string;
  voiceover_vi: string;
  video_clip_file?: string;
  image_file?: string;
  voice_file?: string;
}

interface Props {
  selectedId: string;
  timelineScenes: TimelineScene[];
  missionFiles?: string[];
  subtitlesSrt: string;
  manifestJson: string;
  capcutStatusJson?: string;
  capcutSpecJson?: string;
  voices: VoiceOption[];
  hasCleanImages: boolean;
  isGeneratingImages: boolean;
  isGeneratingVoice: boolean;
  isRenderingVideo: boolean;
  isSyncingCapCut?: boolean;
  imagesRefreshTick: number;
  patchingScene: number | null;
  copiedKey: string | null;
  onGenerateImages: (missionId: string) => void;
  onGenerateVoice: (missionId: string, ttsVoice?: string) => void;
  onRenderVideo: (missionId: string) => void;
  onSyncToCapCut?: (missionId: string) => void;
  onUpdateCapCut?: (missionId: string, instruction: string) => void;
  onApproveCapCutFinal?: (missionId: string) => void;
  onPatchScene: (sceneNumber: number) => void;
  onCopyPrompt: (key: string, text: string) => void;
  onDownloadText: (filename: string, content: string, mime?: string) => void;
}

export const MediaStudioTab: React.FC<Props> = ({
  selectedId,
  timelineScenes,
  missionFiles,
  subtitlesSrt,
  manifestJson,
  capcutStatusJson = '',
  capcutSpecJson = '',
  voices,
  hasCleanImages,
  isGeneratingImages,
  isGeneratingVoice,
  isRenderingVideo,
  isSyncingCapCut = false,
  imagesRefreshTick,
  patchingScene,
  copiedKey,
  onGenerateImages,
  onGenerateVoice,
  onRenderVideo,
  onSyncToCapCut,
  onUpdateCapCut,
  onApproveCapCutFinal,
  onPatchScene,
  onCopyPrompt,
  onDownloadText,
}) => {
  const [selectedVoice, setSelectedVoice] = useState(voices[0]?.id || 'vi-VN-NamMinhNeural');
  const [capcutInstruction, setCapcutInstruction] = useState('');

  let capcutStatus: Record<string, unknown> | null = null;
  try {
    if (capcutStatusJson) capcutStatus = JSON.parse(capcutStatusJson) as Record<string, unknown>;
  } catch {
    capcutStatus = null;
  }
  let capcutSpec: Record<string, unknown> | null = null;
  try {
    if (capcutSpecJson) capcutSpec = JSON.parse(capcutSpecJson) as Record<string, unknown>;
  } catch {
    capcutSpec = null;
  }
  const isCapCutApproved = (capcutStatus?.status || capcutSpec?.status) === 'APPROVED';

  if (timelineScenes.length === 0) {
    return (
      <div style={{ fontSize: '13px', color: '#64748b' }}>
        Dự án này chưa có kịch bản video hoặc gói CapCut.
      </div>
    );
  }

  const hasFinalMp4 = missionFiles?.includes('final_video.mp4');
  const videoUrl =
    hasFinalMp4 && selectedId
      ? `http://localhost:8000/api/missions/${encodeURIComponent(selectedId)}/files/final_video.mp4?t=${imagesRefreshTick}`
      : undefined;
  const capcutZipUrl = selectedId
    ? `http://localhost:8000/api/missions/${encodeURIComponent(selectedId)}/capcut-draft.zip`
    : undefined;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {/* Top Toolbar */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '10px',
          background: '#f8fafc',
          border: '1px solid #e2e8f0',
          borderRadius: '12px',
          padding: '12px 14px',
        }}
      >
        <div style={{ fontSize: '13px', color: '#0f172a', fontWeight: 800 }}>
          🎞️ {timelineScenes.length} phân cảnh • Tổng{' '}
          {timelineScenes.reduce((sum, s) => sum + s.duration_sec, 0).toFixed(1)}s
        </div>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
          <select
            value={selectedVoice}
            onChange={(e) => setSelectedVoice(e.target.value)}
            style={{
              background: '#ffffff',
              border: '1px solid #cbd5e1',
              color: '#0f172a',
              padding: '5px 8px',
              borderRadius: '8px',
              fontSize: '11.5px',
              fontWeight: 600,
            }}
          >
            {voices.map((v) => (
              <option key={v.id} value={v.id}>
                {v.label}
              </option>
            ))}
          </select>

          <button
            onClick={() => onGenerateVoice(selectedId, selectedVoice)}
            disabled={isGeneratingVoice}
            style={{
              background: '#ecfeff',
              border: '1px solid #0891b2',
              color: '#0e7490',
              padding: '6px 11px',
              borderRadius: '8px',
              fontSize: '11.5px',
              fontWeight: 700,
              cursor: isGeneratingVoice ? 'wait' : 'pointer',
            }}
          >
            {isGeneratingVoice ? '⏳ Đang thu âm...' : '🔊 Tạo lại Voice'}
          </button>

          <button
            onClick={() => onGenerateImages(selectedId)}
            disabled={isGeneratingImages}
            style={{
              background: '#fdf2f8',
              border: '1px solid #db2777',
              color: '#be185d',
              padding: '6px 11px',
              borderRadius: '8px',
              fontSize: '11.5px',
              fontWeight: 700,
              cursor: isGeneratingImages ? 'wait' : 'pointer',
            }}
          >
            {isGeneratingImages
              ? '⏳ Đang vẽ ảnh...'
              : hasCleanImages
                ? '🔄 Vẽ lại toàn bộ ảnh'
                : '🎨 Vẽ ảnh các cảnh'}
          </button>

          <button
            onClick={() => onRenderVideo(selectedId)}
            disabled={isRenderingVideo}
            style={{
              background: '#eff6ff',
              border: '1px solid #2563eb',
              color: '#1d4ed8',
              padding: '6px 11px',
              borderRadius: '8px',
              fontSize: '11.5px',
              fontWeight: 700,
              cursor: isRenderingVideo ? 'wait' : 'pointer',
            }}
          >
            {isRenderingVideo ? '⏳ Đang render MP4...' : '🎬 Render lại MP4'}
          </button>

          {capcutZipUrl && (
            <a
              href={capcutZipUrl}
              download={`${selectedId}_capcut_draft.zip`}
              style={{
                background: '#f5f3ff',
                border: '1px solid #7c3aed',
                color: '#6d28d9',
                padding: '6px 11px',
                borderRadius: '8px',
                fontSize: '11.5px',
                fontWeight: 700,
                textDecoration: 'none',
              }}
            >
              ⬇ CapCut Draft (.zip)
            </a>
          )}

          {subtitlesSrt && (
            <button
              onClick={() => onDownloadText('subtitles.srt', subtitlesSrt)}
              style={{
                background: '#ecfdf5',
                border: '1px solid #16a34a',
                color: '#15803d',
                padding: '6px 11px',
                borderRadius: '8px',
                fontSize: '11.5px',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              ⬇ subtitles.srt
            </button>
          )}
        </div>
      </div>

      {/* Dedicated CapCut PC Producer Card */}
      <div
        style={{
          background: isCapCutApproved ? '#f0fdf4' : '#f0fdfa',
          border: isCapCutApproved ? '1.5px solid #16a34a' : '1.5px solid #0d9488',
          borderRadius: '14px',
          padding: '14px',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '13.5px', fontWeight: 800, color: '#0f172a' }}>
              🎛️ Chuyên viên CapCut PC (Đồng bộ thẳng com.lveditor.draft)
            </span>
            <span
              style={{
                background: isCapCutApproved ? '#dcfce7' : capcutStatus?.ok ? '#ccfbf1' : '#f1f5f9',
                color: isCapCutApproved ? '#15803d' : capcutStatus?.ok ? '#0f766e' : '#64748b',
                border: `1px solid ${isCapCutApproved ? '#86efac' : '#5eead4'}`,
                padding: '2px 9px',
                borderRadius: '999px',
                fontSize: '11px',
                fontWeight: 800,
              }}
            >
              {isCapCutApproved
                ? '✅ ĐÃ DUYỆT BẢN CUỐI'
                : capcutStatus?.ok
                  ? `🟢 Đã đồng bộ: ${String(capcutStatus.project_name || '')}`
                  : '⏳ Chưa đẩy sang CapCut PC'}
            </span>
          </div>

          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {onSyncToCapCut && (
              <button
                onClick={() => onSyncToCapCut(selectedId)}
                disabled={isSyncingCapCut}
                style={{
                  background: '#0d9488',
                  border: 'none',
                  color: '#ffffff',
                  padding: '6px 12px',
                  borderRadius: '8px',
                  fontSize: '11.5px',
                  fontWeight: 700,
                  cursor: isSyncingCapCut ? 'wait' : 'pointer',
                }}
              >
                {isSyncingCapCut
                  ? '⏳ Đang đồng bộ CapCut...'
                  : capcutStatus?.ok
                    ? '🔄 Cập nhật lại CapCut PC'
                    : '🎬 Đẩy sang CapCut PC'}
              </button>
            )}
            {onApproveCapCutFinal && Boolean(capcutStatus?.ok) && !isCapCutApproved && (
              <button
                onClick={() => onApproveCapCutFinal(selectedId)}
                disabled={isSyncingCapCut}
                style={{
                  background: '#16a34a',
                  border: 'none',
                  color: '#ffffff',
                  padding: '6px 12px',
                  borderRadius: '8px',
                  fontSize: '11.5px',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                ✅ Duyệt bản Video Cuối
              </button>
            )}
          </div>
        </div>

        {capcutStatus?.ok ? (
          <div style={{ fontSize: '11.5px', color: '#334155', lineHeight: 1.5 }}>
            <div>
              <strong>Thư mục dự án trên máy:</strong>{' '}
              <code style={{ background: '#ffffff', padding: '1px 6px', borderRadius: '4px', border: '1px solid #cbd5e1' }}>
                {String(capcutStatus.project_dir || '')}
              </code>
            </div>
            <div style={{ marginTop: '4px', color: '#475569' }}>
              🎞️ {String(capcutStatus.video_clips_count || 0)} cảnh • ✨ {String(capcutStatus.keyframes_count || 0)} keyframes • 💬{' '}
              {String(capcutStatus.caption_beats_count || 0)} cụm phụ đề • 🎵 Nhạc nền:{' '}
              {capcutStatus.bgm_file ? `${String(capcutStatus.bgm_file)} (vol ${String(capcutStatus.bgm_volume)})` : 'Không có nhạc nền cục bộ'}
            </div>
          </div>
        ) : capcutStatus?.error ? (
          <div style={{ fontSize: '11.5px', color: '#b91c1c' }}>⚠️ {String(capcutStatus.error)}</div>
        ) : (
          <div style={{ fontSize: '11.5px', color: '#475569' }}>
            Bấm <strong>🎬 Đẩy sang CapCut PC</strong> để Agent tự tạo dự án chứa toàn bộ cảnh, keyframes chuyển động, phụ đề cụm ngắn và nhạc nền ngay trong{' '}
            <code>C:\Users\ASuS\AppData\Local\CapCut\User Data\Projects\com.lveditor.draft</code>.
          </div>
        )}

        {onUpdateCapCut && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!capcutInstruction.trim() || isSyncingCapCut) return;
              onUpdateCapCut(selectedId, capcutInstruction);
              setCapcutInstruction('');
            }}
            style={{ display: 'flex', gap: '8px' }}
          >
            <input
              value={capcutInstruction}
              onChange={(e) => setCapcutInstruction(e.target.value)}
              placeholder="Yêu cầu Chuyên viên CapCut sửa (VD: Cảnh 1 zoom mạnh 1.35x, phụ đề màu vàng cỡ 8.5, nhạc nền 12%...)"
              style={{
                flex: 1,
                background: '#ffffff',
                color: '#0f172a',
                border: '1px solid #99f6e4',
                borderRadius: '8px',
                padding: '7px 10px',
                fontSize: '12px',
                outline: 'none',
              }}
            />
            <button
              type="submit"
              disabled={!capcutInstruction.trim() || isSyncingCapCut}
              style={{
                background: capcutInstruction.trim() && !isSyncingCapCut ? '#0284c7' : '#cbd5e1',
                color: '#ffffff',
                border: 'none',
                borderRadius: '8px',
                padding: '7px 14px',
                fontSize: '12px',
                fontWeight: 700,
                cursor: capcutInstruction.trim() && !isSyncingCapCut ? 'pointer' : 'not-allowed',
              }}
            >
              Áp dụng vào CapCut
            </button>
          </form>
        )}
      </div>

      {/* Inline MP4 Video Player */}
      {videoUrl && (
        <div
          style={{
            background: '#ffffff',
            border: '1.5px solid #2563eb',
            borderRadius: '14px',
            padding: '14px',
            display: 'grid',
            gridTemplateColumns: 'minmax(220px, 320px) 1fr',
            gap: '16px',
            alignItems: 'center',
            boxShadow: '0 4px 16px rgba(37, 99, 235, 0.08)',
          }}
        >
          <video
            key={videoUrl}
            src={videoUrl}
            controls
            style={{
              width: '100%',
              maxHeight: '380px',
              borderRadius: '10px',
              background: '#0f172a',
            }}
          />
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div style={{ fontSize: '15px', fontWeight: 800, color: '#0f172a' }}>
              ✅ Video hoàn chỉnh đã sẵn sàng (final_video.mp4)
            </div>
            <p style={{ fontSize: '12.5px', color: '#475569', lineHeight: 1.55 }}>
              Video đã tự động ghép ảnh sạch watermark, hiệu ứng chuyển động Ken Burns, giọng đọc Edge-TTS khớp từng cảnh và phụ đề tiếng Việt. Bạn có thể tải về đăng ngay hoặc tải gói <strong>CapCut Draft (.zip)</strong> để tinh chỉnh hiệu ứng nâng cao trên CapCut PC.
            </p>
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              <a
                href={videoUrl}
                download={`${selectedId}_final_video.mp4`}
                style={{
                  background: '#2563eb',
                  color: '#ffffff',
                  padding: '8px 14px',
                  borderRadius: '8px',
                  fontSize: '12px',
                  fontWeight: 700,
                  textDecoration: 'none',
                }}
              >
                ⬇ Tải Video MP4
              </a>
              {manifestJson && (
                <button
                  onClick={() =>
                    onDownloadText(
                      'capcut_package_manifest.json',
                      manifestJson,
                      'application/json;charset=utf-8'
                    )
                  }
                  style={{
                    background: '#f1f5f9',
                    border: '1px solid #cbd5e1',
                    color: '#334155',
                    padding: '8px 12px',
                    borderRadius: '8px',
                    fontSize: '12px',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  📄 Tải Manifest JSON
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Scene Cards */}
      {timelineScenes.map((scene, idx) => {
        const copyKey = `${selectedId}-${scene.scene_number}-${idx}`;
        const isCopied = copiedKey === copyKey;
        const fallbackVideoName = `scene_${scene.scene_number}.mp4`;
        const videoClipName =
          scene.video_clip_file ||
          (missionFiles?.includes(fallbackVideoName) ? fallbackVideoName : undefined);
        const videoClipUrl =
          videoClipName && selectedId
            ? `http://localhost:8000/api/missions/${encodeURIComponent(selectedId)}/files/${encodeURIComponent(videoClipName)}?t=${imagesRefreshTick}`
            : undefined;

        const fallbackCleanName = `scene_${scene.scene_number}_clean.png`;
        const cleanImgName =
          scene.image_file ||
          (missionFiles?.includes(fallbackCleanName) ? fallbackCleanName : undefined);
        const imgUrl =
          cleanImgName && selectedId
            ? `http://localhost:8000/api/missions/${encodeURIComponent(selectedId)}/files/${encodeURIComponent(cleanImgName)}?t=${imagesRefreshTick}`
            : undefined;
        const hasVisual = Boolean(videoClipUrl || imgUrl);
        const isFlowVideo = Boolean(videoClipUrl || scene.media_type === 'video');

        const fallbackVoiceName = `scene_${scene.scene_number}_voice.mp3`;
        const voiceName =
          scene.voice_file ||
          (missionFiles?.includes(fallbackVoiceName) ? fallbackVoiceName : undefined);
        const voiceUrl =
          voiceName && selectedId
            ? `http://localhost:8000/api/missions/${encodeURIComponent(selectedId)}/files/${encodeURIComponent(voiceName)}?t=${imagesRefreshTick}`
            : undefined;

        return (
          <div
            key={copyKey}
            style={{
              background: '#ffffff',
              border: '1px solid #e2e8f0',
              borderRadius: '12px',
              padding: '14px',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
              boxShadow: '0 2px 6px rgba(15, 23, 42, 0.03)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span
                  style={{
                    background: '#f3e8ff',
                    color: '#7c3aed',
                    padding: '3px 10px',
                    borderRadius: '6px',
                    fontSize: '12px',
                    fontWeight: 800,
                  }}
                >
                  Cảnh #{scene.scene_number}
                </span>
                <span
                  style={{
                    background: isFlowVideo ? '#fdf4ff' : '#f0fdf4',
                    color: isFlowVideo ? '#a21caf' : '#15803d',
                    border: isFlowVideo ? '1px solid #e879f9' : '1px solid #86efac',
                    padding: '3px 8px',
                    borderRadius: '6px',
                    fontSize: '11px',
                    fontWeight: 700,
                  }}
                >
                  {isFlowVideo ? '🎥 Flow Video' : '🖼️ Ảnh + FFmpeg'}
                </span>
                <span
                  style={{
                    fontFamily: 'monospace',
                    fontSize: '12px',
                    color: '#0284c7',
                    background: '#f0f9ff',
                    padding: '3px 8px',
                    borderRadius: '6px',
                    border: '1px solid #bae6fd',
                  }}
                >
                  ⏱ {scene.start_srt} ➔ {scene.end_srt} ({scene.duration_sec}s)
                </span>
              </div>

              <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                <button
                  onClick={() => onPatchScene(scene.scene_number)}
                  disabled={patchingScene === scene.scene_number || isGeneratingImages}
                  style={{
                    background: '#eff6ff',
                    border: '1px solid #3b82f6',
                    color: '#1d4ed8',
                    padding: '4px 10px',
                    borderRadius: '6px',
                    fontSize: '11px',
                    fontWeight: 700,
                    cursor: patchingScene === scene.scene_number ? 'wait' : 'pointer',
                  }}
                >
                  {patchingScene === scene.scene_number
                    ? '⏳ Đang vẽ...'
                    : hasVisual
                      ? '🔄 Tạo lại cảnh'
                      : '🎨 Tạo cảnh này'}
                </button>
                {(videoClipUrl && videoClipName) ? (
                  <a
                    href={videoClipUrl}
                    download={videoClipName}
                    style={{
                      background: '#fdf4ff',
                      border: '1px solid #d946ef',
                      color: '#a21caf',
                      padding: '4px 10px',
                      borderRadius: '6px',
                      fontSize: '11px',
                      fontWeight: 700,
                      textDecoration: 'none',
                    }}
                  >
                    ⬇ Tải clip MP4
                  </a>
                ) : (
                  imgUrl && cleanImgName && (
                    <a
                      href={imgUrl}
                      download={cleanImgName}
                      style={{
                        background: '#fdf2f8',
                        border: '1px solid #ec4899',
                        color: '#be185d',
                        padding: '4px 10px',
                        borderRadius: '6px',
                        fontSize: '11px',
                        fontWeight: 700,
                        textDecoration: 'none',
                      }}
                    >
                      ⬇ Tải ảnh
                    </a>
                  )
                )}
                <button
                  onClick={() => onCopyPrompt(copyKey, scene.visual_prompt)}
                  style={{
                    background: isCopied ? '#ecfdf5' : '#f8fafc',
                    border: isCopied ? '1px solid #16a34a' : '1px solid #cbd5e1',
                    color: isCopied ? '#15803d' : '#334155',
                    padding: '4px 10px',
                    borderRadius: '6px',
                    fontSize: '11px',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  {isCopied ? '✓ Đã copy Prompt' : '📋 Copy Prompt'}
                </button>
              </div>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: hasVisual ? '160px 1fr' : '1fr',
                gap: '14px',
                alignItems: 'start',
              }}
            >
              {videoClipUrl ? (
                <div
                  style={{
                    background: '#0f172a',
                    border: '1px solid #e2e8f0',
                    borderRadius: '8px',
                    overflow: 'hidden',
                    display: 'flex',
                    flexDirection: 'column',
                  }}
                >
                  <video
                    src={videoClipUrl}
                    controls
                    muted
                    loop
                    playsInline
                    style={{
                      width: '100%',
                      maxHeight: '240px',
                      objectFit: 'cover',
                      display: 'block',
                    }}
                  />
                </div>
              ) : imgUrl && (
                <div
                  style={{
                    background: '#f8fafc',
                    border: '1px solid #e2e8f0',
                    borderRadius: '8px',
                    overflow: 'hidden',
                    display: 'flex',
                    flexDirection: 'column',
                  }}
                >
                  <img
                    src={imgUrl}
                    alt={`Cảnh ${scene.scene_number}`}
                    style={{
                      width: '100%',
                      maxHeight: '240px',
                      objectFit: 'cover',
                      display: 'block',
                    }}
                    onError={(e) => {
                      (e.currentTarget.parentElement as HTMLElement).style.display = 'none';
                    }}
                  />
                  <div
                    style={{
                      fontSize: '10px',
                      color: '#16a34a',
                      fontWeight: 700,
                      padding: '4px 6px',
                      textAlign: 'center',
                      borderTop: '1px solid #e2e8f0',
                    }}
                  >
                    ✓ {cleanImgName}
                  </div>
                </div>
              )}

              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <div>
                  <div style={{ fontSize: '10px', color: '#059669', fontWeight: 800, marginBottom: '3px' }}>
                    LỜI THOẠI (VOICEOVER):
                  </div>
                  <div style={{ fontSize: '13.5px', color: '#0f172a', lineHeight: 1.5 }}>
                    “{scene.voiceover_vi}”
                  </div>
                </div>

                {voiceUrl && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <span style={{ fontSize: '11px', fontWeight: 700, color: '#0891b2' }}>🎙️ Voice:</span>
                    <audio key={voiceUrl} src={voiceUrl} controls style={{ height: '32px', flex: 1, maxWidth: '380px' }} />
                  </div>
                )}

                <div>
                  <div style={{ fontSize: '10px', color: '#64748b', fontWeight: 700, marginBottom: '3px' }}>
                    VISUAL PROMPT (AI IMAGE GEN):
                  </div>
                  <div
                    style={{
                      background: '#f8fafc',
                      border: '1px solid #e2e8f0',
                      borderRadius: '8px',
                      padding: '8px 10px',
                      fontSize: '12px',
                      color: '#334155',
                      lineHeight: 1.45,
                    }}
                  >
                    {scene.visual_prompt}
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
};
