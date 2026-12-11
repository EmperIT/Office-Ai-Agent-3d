import React, { useState } from 'react';
import { type VoiceOption } from '../../types/office';

export interface TimelineScene {
  scene_number: number;
  duration_sec: number;
  start_srt: string;
  end_srt: string;
  visual_prompt: string;
  voiceover_vi: string;
  image_file?: string;
  voice_file?: string;
}

interface Props {
  selectedId: string;
  timelineScenes: TimelineScene[];
  missionFiles?: string[];
  subtitlesSrt: string;
  manifestJson: string;
  voices: VoiceOption[];
  hasCleanImages: boolean;
  isGeneratingImages: boolean;
  isGeneratingVoice: boolean;
  isRenderingVideo: boolean;
  imagesRefreshTick: number;
  patchingScene: number | null;
  copiedKey: string | null;
  onGenerateImages: (missionId: string) => void;
  onGenerateVoice: (missionId: string, ttsVoice?: string) => void;
  onRenderVideo: (missionId: string) => void;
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
  voices,
  hasCleanImages,
  isGeneratingImages,
  isGeneratingVoice,
  isRenderingVideo,
  imagesRefreshTick,
  patchingScene,
  copiedKey,
  onGenerateImages,
  onGenerateVoice,
  onRenderVideo,
  onPatchScene,
  onCopyPrompt,
  onDownloadText,
}) => {
  const [selectedVoice, setSelectedVoice] = useState(voices[0]?.id || 'vi-VN-NamMinhNeural');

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
        const fallbackCleanName = `scene_${scene.scene_number}_clean.png`;
        const cleanImgName =
          scene.image_file ||
          (missionFiles?.includes(fallbackCleanName) ? fallbackCleanName : undefined);
        const imgUrl =
          cleanImgName && selectedId
            ? `http://localhost:8000/api/missions/${encodeURIComponent(selectedId)}/files/${encodeURIComponent(cleanImgName)}?t=${imagesRefreshTick}`
            : undefined;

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
                    : imgUrl
                      ? '🔄 Vẽ lại cảnh'
                      : '🎨 Vẽ cảnh này'}
                </button>
                {imgUrl && cleanImgName && (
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
                gridTemplateColumns: imgUrl ? '160px 1fr' : '1fr',
                gap: '14px',
                alignItems: 'start',
              }}
            >
              {imgUrl && (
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
