import { useEffect, useRef, useState } from 'react';
import { type AgentScreenFrame, type AgentState, type ThinkingLevel, type UsageLedger, AGENT_META } from '../types/office';

const INITIAL_AGENTS: Record<string, AgentState> = {
  ceo: {
    zone: 'CEO_OFFICE',
    target_zone: null,
    status: 'IDLE',
    current_model: 'gemini-4-hydrogen',
    thinking_level: 'MINIMAL',
    context_tokens: 0,
    current_task: 'Sẵn sàng nhận lệnh',
    active_artifacts: [],
  },
  trend_hunter: {
    zone: 'RND_LAB',
    target_zone: null,
    status: 'IDLE',
    current_model: 'gemini-4-hydrogen',
    thinking_level: 'LOW',
    context_tokens: 0,
    current_task: 'Chờ phân công',
    active_artifacts: [],
  },
  media_director: {
    zone: 'MEDIA_STUDIO',
    target_zone: null,
    status: 'IDLE',
    current_model: 'gemini-4-hydrogen',
    thinking_level: 'MEDIUM',
    context_tokens: 0,
    current_task: 'Chờ phân công',
    active_artifacts: [],
  },
  visual_artist: {
    zone: 'MEDIA_STUDIO',
    target_zone: null,
    status: 'IDLE',
    current_model: 'gemini-2.5-flash-image',
    thinking_level: 'MINIMAL',
    context_tokens: 0,
    current_task: 'Chờ duyệt kịch bản',
    active_artifacts: [],
  },
  fullstack_dev: {
    zone: 'DEV_STUDIO',
    target_zone: null,
    status: 'IDLE',
    current_model: 'gemini-4-hydrogen',
    thinking_level: 'HIGH',
    context_tokens: 0,
    current_task: 'Chờ phân công',
    active_artifacts: [],
  },
};

export function useOfficeSocket(url: string) {
  const wsRef = useRef<WebSocket | null>(null);
  const missionCompletedRef = useRef(false);

  const [connected, setConnected] = useState(false);
  const [missionId, setMissionId] = useState('');
  const [hasNewArtifacts, setHasNewArtifacts] = useState(false);
  const [isGeneratingImages, setIsGeneratingImages] = useState(false);
  const [imagesRefreshTick, setImagesRefreshTick] = useState(0);
  const [agentScreens, setAgentScreens] = useState<Record<string, AgentScreenFrame>>({});
  const [agents, setAgents] = useState<Record<string, AgentState>>(INITIAL_AGENTS);
  const [artifacts, setArtifacts] = useState<Record<string, string>>({});
  const [pipeline, setPipeline] = useState<string[]>([]);
  const [totalTokens, setTotalTokens] = useState(0);
  const [costUsd, setCostUsd] = useState(0);
  const [tasksCompleted, setTasksCompleted] = useState(0);
  const [ledger, setLedger] = useState<UsageLedger>({
    all_time_tokens: 0,
    all_time_cost_usd: 0,
    total_missions_completed: 0,
  });
  const [pendingApproval, setPendingApproval] = useState<any>(null);
  const [logs, setLogs] = useState<string[]>([
    '[Hệ thống] Khởi tạo không gian Agent HQ thành công.',
    '[Hệ thống] Đã bật định tuyến động & cô lập ngữ cảnh theo phòng ban.',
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
        setImagesRefreshTick((t) => t + 1);
        setHasNewArtifacts(true);
        if (msg.mission_id === missionId && msg.artifacts) {
          setArtifacts((prev) => ({ ...prev, ...msg.artifacts }));
        }
        setLogs((prev) => [
          ...prev.slice(-18),
          `[Họa sĩ AI] Đã vẽ & xóa watermark xong ${msg.files?.length || 0} ảnh cho ${msg.mission_id}.`,
        ]);
        return;
      }

      if (msg.type === 'CONFIG_SYNC' && msg.configs) {
        setAgents((prev) => {
          const next = { ...prev };
          Object.entries(msg.configs).forEach(([id, cfg]: [string, any]) => {
            if (next[id]) {
              next[id] = {
                ...next[id],
                current_model: cfg.model || next[id].current_model,
                thinking_level: cfg.thinking_level || next[id].thinking_level,
              };
            }
          });
          return next;
        });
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
          setMissionId(p.mission_id);
        }
        setAgents(p.ui_agents);
        setArtifacts(p.artifacts || {});
        if (Array.isArray(p.pipeline)) {
          setPipeline(p.pipeline);
        }
        setTotalTokens(p.total_tokens);
        setCostUsd(p.cost_usd);
        if (p.ledger) {
          setLedger({
            all_time_tokens: p.ledger.all_time_tokens || 0,
            all_time_cost_usd: p.ledger.all_time_cost_usd || 0,
            total_missions_completed: p.ledger.total_missions_completed || 0,
          });
        }
        setPendingApproval(p.pending_approval);

        const isMissionComplete = Boolean(p.is_mission_complete);

        Object.entries(p.ui_agents).forEach(([id, ag]: [string, any]) => {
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
          setLogs((prev) => [...prev.slice(-18), '[Hoàn tất] Đã xuất toàn bộ hồ sơ bàn giao sạch!']);
        } else if (!isMissionComplete) {
          missionCompletedRef.current = false;
        }
        if (p.artifacts && (p.artifacts['subtitles.srt'] || p.artifacts['index.html'])) {
          setHasNewArtifacts(true);
        }
      }
    };

    wsRef.current = ws;
    return () => ws.close();
  }, [url]);

  const startMission = (prompt: string) => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN || !prompt.trim()) return;
    missionCompletedRef.current = false;
    setLogs((prev) => [...prev.slice(-18), `[Giám đốc] Giao việc: "${prompt}"`]);
    wsRef.current.send(JSON.stringify({ action: 'START_MISSION', prompt }));
  };

  const approveAndResume = (editedArtifacts: Record<string, string>) => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    missionCompletedRef.current = false;
    setLogs((prev) => [...prev.slice(-18), '[Giám đốc] Đã duyệt kịch bản & kích hoạt xuất CapCut.']);
    wsRef.current.send(
      JSON.stringify({
        action: 'APPROVE_AND_RESUME',
        edited_artifacts: editedArtifacts,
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
    wsRef.current.send(
      JSON.stringify({
        action: 'GENERATE_MISSION_IMAGES',
        mission_id: targetMissionId,
      })
    );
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

  const clearNewArtifacts = () => setHasNewArtifacts(false);

  return {
    connected,
    missionId,
    hasNewArtifacts,
    isGeneratingImages,
    imagesRefreshTick,
    agentScreens,
    clearNewArtifacts,
    generateMissionImages,
    patchAgentArtifact,
    agents,
    artifacts,
    pipeline,
    totalTokens,
    costUsd,
    tasksCompleted,
    ledger,
    pendingApproval,
    logs,
    availableModels,
    startMission,
    approveAndResume,
    updateAgentConfig,
  };
}
