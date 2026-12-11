import { useEffect, useRef, useState } from 'react';
import {
  type AgentScreenFrame,
  type AgentState,
  type ControlMode,
  type PendingApproval,
  type StyleKit,
  type ThinkingLevel,
  type UsageLedger,
  type VoiceOption,
  AGENT_META,
} from '../types/office';

const INITIAL_AGENTS: Record<string, AgentState> = {
  ceo: {
    zone: 'AI_CORE',
    target_zone: null,
    status: 'IDLE',
    current_model: 'gemini-4-hydrogen',
    thinking_level: 'MINIMAL',
    context_tokens: 0,
    current_task: 'Sẵn sàng điều phối',
    active_artifacts: [],
  },
  trend_hunter: {
    zone: 'STRATEGY_ROOM',
    target_zone: null,
    status: 'IDLE',
    current_model: 'gemini-4-hydrogen',
    thinking_level: 'LOW',
    context_tokens: 0,
    current_task: 'Chờ lệnh nghiên cứu',
    active_artifacts: [],
  },
  media_director: {
    zone: 'CREATIVE_STUDIO',
    target_zone: null,
    status: 'IDLE',
    current_model: 'gemini-4-hydrogen',
    thinking_level: 'MEDIUM',
    context_tokens: 0,
    current_task: 'Chờ brief kịch bản',
    active_artifacts: [],
  },
  visual_artist: {
    zone: 'CREATIVE_STUDIO',
    target_zone: null,
    status: 'IDLE',
    current_model: 'gemini-2.5-flash-image',
    thinking_level: 'MINIMAL',
    context_tokens: 0,
    current_task: 'Chờ duyệt kịch bản',
    active_artifacts: [],
  },
  voice_producer: {
    zone: 'VOICE_LAB',
    target_zone: null,
    status: 'IDLE',
    current_model: 'edge-tts-vi',
    thinking_level: 'MINIMAL',
    context_tokens: 0,
    current_task: 'Sẵn sàng thu âm TTS',
    active_artifacts: [],
  },
  video_editor: {
    zone: 'PUBLISH_CENTER',
    target_zone: null,
    status: 'IDLE',
    current_model: 'ffmpeg-capcut-local',
    thinking_level: 'MINIMAL',
    context_tokens: 0,
    current_task: 'Chờ dựng MP4 & CapCut',
    active_artifacts: [],
  },
  qa_publisher: {
    zone: 'QA_STATION',
    target_zone: null,
    status: 'IDLE',
    current_model: 'gemini-4-hydrogen',
    thinking_level: 'LOW',
    context_tokens: 0,
    current_task: 'Chờ kiểm duyệt & SEO',
    active_artifacts: [],
  },
};

export function useOfficeSocket(url: string) {
  const wsRef = useRef<WebSocket | null>(null);
  const missionCompletedRef = useRef(false);
  const missionIdRef = useRef('');

  const [connected, setConnected] = useState(false);
  const [missionId, setMissionId] = useState('');
  const [hasNewArtifacts, setHasNewArtifacts] = useState(false);
  const [isGeneratingImages, setIsGeneratingImages] = useState(false);
  const [isGeneratingVoice, setIsGeneratingVoice] = useState(false);
  const [isRenderingVideo, setIsRenderingVideo] = useState(false);
  const [imagesRefreshTick, setImagesRefreshTick] = useState(0);
  const [agentScreens, setAgentScreens] = useState<Record<string, AgentScreenFrame>>({});
  const [agents, setAgents] = useState<Record<string, AgentState>>(INITIAL_AGENTS);
  const [artifacts, setArtifacts] = useState<Record<string, string>>({});
  const [pipeline, setPipeline] = useState<string[]>([]);
  const [totalTokens, setTotalTokens] = useState(0);
  const [costUsd, setCostUsd] = useState(0);
  const [qaScore, setQaScore] = useState(0);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [tasksCompleted, setTasksCompleted] = useState(0);
  const [styleKits, setStyleKits] = useState<StyleKit[]>([]);
  const [selectedStyleKitId, setSelectedStyleKitId] = useState<string>('tech_review_fast');
  const [controlMode, setControlMode] = useState<ControlMode>('strict');
  const [voices, setVoices] = useState<VoiceOption[]>([
    { id: 'vi-VN-NamMinhNeural', label: 'Nam Minh (Nam, công nghệ/tin tức)' },
    { id: 'vi-VN-HoaiMyNeural', label: 'Hoài My (Nữ, truyền cảm/bán hàng)' },
  ]);
  const [ledger, setLedger] = useState<UsageLedger>({
    all_time_tokens: 0,
    all_time_cost_usd: 0,
    total_missions_completed: 0,
  });
  const [pendingApproval, setPendingApproval] = useState<PendingApproval | null>(null);
  const [logs, setLogs] = useState<string[]>([
    '[Hệ thống] Khởi tạo Xưởng Sản Xuất Video AI thành công.',
    '[Kiểm soát] Đang bật chế độ Duyệt từng bước (Strict Gate).',
  ]);

  const [availableModels, setAvailableModels] = useState<string[]>([
    'gemini-4-hydrogen',
    'gemini-4-neon',
    'gemini-4-carbon',
  ]);

  useEffect(() => {
    fetch('http://localhost:8000/api/models')
      .then((res) => res.json())
      .then((data) => {
        if (data.models?.length) setAvailableModels(data.models);
      })
      .catch(() => {});

    fetch('http://localhost:8000/api/style-kits')
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data?.style_kits) && data.style_kits.length > 0) {
          setStyleKits(data.style_kits);
          const def = data.style_kits.find((k: StyleKit) => k.is_default) || data.style_kits[0];
          if (def) setSelectedStyleKitId(def.id);
        }
        if (Array.isArray(data?.voices) && data.voices.length > 0) {
          setVoices(data.voices);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const ws = new WebSocket(url);

    ws.onopen = () => {
      setConnected(true);
      setLogs((prev) => [...prev.slice(-18), '[WebSocket] Đã kết nối máy chủ điều phối LangGraph.']);
    };

    ws.onerror = () => {
      setLogs((prev) => [
        ...prev.slice(-18),
        '[Lỗi WebSocket] Không thể kết nối tới ws://localhost:8000. Hãy kiểm tra backend đã chạy chưa.',
      ]);
    };

    ws.onclose = () => {
      setConnected(false);
      setLogs((prev) => [...prev.slice(-18), '[WebSocket] Mất kết nối tới máy chủ backend.']);
    };

    ws.onmessage = (event) => {
      const msg = JSON.parse(event.data);

      if (msg.type === 'ERROR') {
        setIsGeneratingImages(false);
        setIsGeneratingVoice(false);
        setIsRenderingVideo(false);
        setLogs((prev) => [...prev.slice(-18), `[Lỗi Backend] ${msg.message}`]);
        return;
      }

      if (msg.type === 'AGENT_SCREEN_UPDATE' && msg.agent_id) {
        setAgentScreens((prev) => ({
          ...prev,
          [msg.agent_id]: {
            mode: msg.mode === 'IMAGE' ? 'IMAGE' : 'TERMINAL',
            content: String(msg.content || ''),
            updatedAt: Date.now(),
          },
        }));
        return;
      }

      if (msg.type === 'MISSION_IMAGES_UPDATED') {
        setIsGeneratingImages(false);
        setIsGeneratingVoice(false);
        setIsRenderingVideo(false);
        setImagesRefreshTick((t) => t + 1);
        setHasNewArtifacts(true);
        if (msg.mission_id === missionIdRef.current && msg.artifacts) {
          setArtifacts((prev) => ({ ...prev, ...msg.artifacts }));
        }
        setLogs((prev) => [
          ...prev.slice(-18),
          `[Media Studio] Đã cập nhật tài nguyên (${msg.files?.length || 0} file) cho ${msg.mission_id}.`,
        ]);
        return;
      }

      if (msg.type === 'CONFIG_SYNC' && msg.configs) {
        setAgents((prev) => {
          const next = { ...prev };
          Object.entries(msg.configs as Record<string, { model?: string; thinking_level?: ThinkingLevel }>).forEach(
            ([id, cfg]) => {
              if (next[id]) {
                next[id] = {
                  ...next[id],
                  current_model: cfg.model || next[id].current_model,
                  thinking_level: cfg.thinking_level || next[id].thinking_level,
                };
              }
            }
          );
          return next;
        });
        if (Array.isArray(msg.style_kits) && msg.style_kits.length > 0) setStyleKits(msg.style_kits);
        if (Array.isArray(msg.voices) && msg.voices.length > 0) setVoices(msg.voices);
        if (msg.ledger) {
          setLedger({
            all_time_tokens: msg.ledger.all_time_tokens || 0,
            all_time_cost_usd: msg.ledger.all_time_cost_usd || 0,
            total_missions_completed: msg.ledger.total_missions_completed || 0,
          });
        }
        return;
      }

      if (msg.type === 'AGENT_CONFIG_UPDATED' || msg.type === 'MODEL_UPDATED') {
        const { agent_id, model, thinking_level } = msg;
        setAgents((prev) => {
          const current = prev[agent_id];
          if (!current) return prev;
          return {
            ...prev,
            [agent_id]: {
              ...current,
              current_model: model || current.current_model,
              thinking_level: thinking_level || current.thinking_level,
            },
          };
        });
        setLogs((prev) => [
          ...prev.slice(-18),
          `[Cấu hình] ${AGENT_META[agent_id]?.name || agent_id}: ${model}${thinking_level ? ` (${thinking_level})` : ''}`,
        ]);
        return;
      }

      if (msg.type === 'STATE_UPDATE') {
        const p = msg.payload;
        if (p.mission_id) {
          missionIdRef.current = p.mission_id;
          setMissionId(p.mission_id);
        }
        if (p.style_kit_id) setSelectedStyleKitId(p.style_kit_id);
        if (p.control_mode === 'strict' || p.control_mode === 'standard') {
          setControlMode(p.control_mode);
        }
        setAgents(p.ui_agents);
        setArtifacts(p.artifacts || {});
        if (Array.isArray(p.pipeline)) setPipeline(p.pipeline);
        setTotalTokens(p.total_tokens || 0);
        setCostUsd(p.cost_usd || 0);
        setQaScore(Number(p.qa_score || 0));
        setWarnings(Array.isArray(p.warnings) ? p.warnings : []);
        if (p.ledger) {
          setLedger({
            all_time_tokens: p.ledger.all_time_tokens || 0,
            all_time_cost_usd: p.ledger.all_time_cost_usd || 0,
            total_missions_completed: p.ledger.total_missions_completed || 0,
          });
        }
        setPendingApproval((p.pending_approval as PendingApproval | null) ?? null);

        const isMissionComplete = Boolean(p.is_mission_complete);

        Object.entries(p.ui_agents as Record<string, AgentState>).forEach(([id, ag]) => {
          if (ag.status === 'WORKING' || ag.status === 'MOVING') {
            setLogs((prev) => {
              const entry = `[${AGENT_META[id]?.name || id}] ${ag.current_task}`;
              if (prev[prev.length - 1] === entry) return prev;
              return [...prev.slice(-18), entry];
            });
          }
        });

        if (isMissionComplete && !missionCompletedRef.current) {
          missionCompletedRef.current = true;
          setTasksCompleted((c) => c + 1);
          setHasNewArtifacts(true);
          setImagesRefreshTick((t) => t + 1);
          setLogs((prev) => [
            ...prev.slice(-18),
            '[Hoàn tất] Đã xuất Voice, Ảnh sạch, CapCut Draft, MP4 & Hồ sơ QA SEO!',
          ]);
        } else if (!isMissionComplete) {
          missionCompletedRef.current = false;
        }
        if (p.artifacts && (p.artifacts['subtitles.srt'] || p.artifacts['publish_package.md'])) {
          setHasNewArtifacts(true);
        }
      }
    };

    wsRef.current = ws;
    return () => ws.close();
  }, [url]);

  const startMission = (prompt: string, styleKitId?: string) => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN || !prompt.trim()) return;
    missionCompletedRef.current = false;
    const kitId = styleKitId || selectedStyleKitId;
    setLogs((prev) => [...prev.slice(-18), `[Điều phối AI] Giao việc (${controlMode} • ${kitId}): "${prompt}"`]);
    wsRef.current.send(
      JSON.stringify({
        action: 'START_MISSION',
        prompt,
        style_kit_id: kitId,
        control_mode: controlMode,
      })
    );
  };

  const approveAndResume = (editedArtifacts: Record<string, string>, ttsVoice?: string) => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    missionCompletedRef.current = false;
    setLogs((prev) => [
      ...prev.slice(-18),
      '[Giám đốc] Đã phê duyệt & cho phép dây chuyền đi tiếp.',
    ]);
    wsRef.current.send(
      JSON.stringify({
        action: 'APPROVE_AND_RESUME',
        edited_artifacts: editedArtifacts,
        tts_voice: ttsVoice,
      })
    );
  };

  const updateAgentConfig = (
    agentId: string,
    patch: { model?: string; thinking_level?: ThinkingLevel }
  ) => {
    setAgents((prev) => {
      const current = prev[agentId];
      if (!current) return prev;
      return {
        ...prev,
        [agentId]: {
          ...current,
          current_model: patch.model || current.current_model,
          thinking_level: patch.thinking_level || current.thinking_level,
        },
      };
    });

    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          action: 'SET_AGENT_CONFIG',
          agent_id: agentId,
          ...patch,
        })
      );
    }
  };

  const generateMissionImages = (targetMissionId: string) => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN || !targetMissionId) return;
    setIsGeneratingImages(true);
    setLogs((prev) => [...prev.slice(-18), `[Họa sĩ AI] Bắt đầu vẽ ảnh cho ${targetMissionId}...`]);
    wsRef.current.send(JSON.stringify({ action: 'GENERATE_MISSION_IMAGES', mission_id: targetMissionId }));
  };

  const generateMissionVoice = (targetMissionId: string, ttsVoice?: string) => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN || !targetMissionId) return;
    setIsGeneratingVoice(true);
    setLogs((prev) => [...prev.slice(-18), `[Kỹ sư Voice] Thu âm lại TTS cho ${targetMissionId}...`]);
    wsRef.current.send(
      JSON.stringify({ action: 'GENERATE_MISSION_VOICE', mission_id: targetMissionId, tts_voice: ttsVoice })
    );
  };

  const renderMissionVideo = (targetMissionId: string) => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN || !targetMissionId) return;
    setIsRenderingVideo(true);
    setLogs((prev) => [...prev.slice(-18), `[Biên tập Dựng] Đang render lại MP4 cho ${targetMissionId}...`]);
    wsRef.current.send(JSON.stringify({ action: 'RENDER_MISSION_VIDEO', mission_id: targetMissionId }));
  };

  const patchAgentArtifact = (
    targetMissionId: string,
    agentId: string,
    instruction: string,
    targetScene?: number
  ) => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    if (!targetMissionId || !instruction.trim()) return;
    setLogs((prev) => [...prev.slice(-18), `[${AGENT_META[agentId]?.name || agentId}] Đang sửa cục bộ: "${instruction}"`]);
    wsRef.current.send(
      JSON.stringify({
        action: 'PATCH_AGENT_ARTIFACT',
        mission_id: targetMissionId,
        agent_id: agentId,
        instruction: instruction.trim(),
        target_scene: targetScene,
      })
    );
  };

  const saveStyleKit = async (kit: Partial<StyleKit>) => {
    const res = await fetch('http://localhost:8000/api/style-kits', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(kit),
    });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data.style_kits)) setStyleKits(data.style_kits);
      if (data.style_kit?.id) setSelectedStyleKitId(data.style_kit.id);
    }
  };

  const clearNewArtifacts = () => setHasNewArtifacts(false);

  return {
    connected,
    missionId,
    hasNewArtifacts,
    isGeneratingImages,
    isGeneratingVoice,
    isRenderingVideo,
    imagesRefreshTick,
    agentScreens,
    clearNewArtifacts,
    generateMissionImages,
    generateMissionVoice,
    renderMissionVideo,
    patchAgentArtifact,
    agents,
    artifacts,
    pipeline,
    totalTokens,
    costUsd,
    qaScore,
    warnings,
    tasksCompleted,
    ledger,
    styleKits,
    selectedStyleKitId,
    setSelectedStyleKitId,
    controlMode,
    setControlMode,
    saveStyleKit,
    voices,
    pendingApproval,
    logs,
    availableModels,
    startMission,
    approveAndResume,
    updateAgentConfig,
  };
}
