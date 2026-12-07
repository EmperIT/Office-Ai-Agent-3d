import { useEffect, useRef, useState } from 'react';
import { type AgentState, AGENT_META } from '../types/office';

const INITIAL_AGENTS: Record<string, AgentState> = {
    ceo: { zone: 'CEO_OFFICE', status: 'IDLE', current_model: 'claude-3-5-sonnet', context_tokens: 0, current_task: 'Sẵn sàng nhận lệnh', active_artifacts: [] },
    trend_hunter: { zone: 'RND_LAB', status: 'IDLE', current_model: 'gemini-2.5-flash', context_tokens: 0, current_task: 'Chờ phân công', active_artifacts: [] },
    media_director: { zone: 'MEDIA_STUDIO', status: 'IDLE', current_model: 'gpt-4o-mini', context_tokens: 0, current_task: 'Chờ phân công', active_artifacts: [] },
    fullstack_dev: { zone: 'DEV_STUDIO', status: 'IDLE', current_model: 'claude-3-5-sonnet', context_tokens: 0, current_task: 'Chờ phân công', active_artifacts: [] },
};

export function useOfficeSocket(url: string) {
    const wsRef = useRef<WebSocket | null>(null);
    const [connected, setConnected] = useState(false);
    const [agents, setAgents] = useState<Record<string, AgentState>>(INITIAL_AGENTS);
    const [artifacts, setArtifacts] = useState<Record<string, string>>({});
    const [totalTokens, setTotalTokens] = useState(0);
    const [costUsd, setCostUsd] = useState(0);
    const [tasksCompleted, setTasksCompleted] = useState(0);
    const [pendingApproval, setPendingApproval] = useState<any>(null);
    const [logs, setLogs] = useState<string[]>([
        '[Hệ thống] Khởi tạo không gian Agent HQ thành công.',
        '[Hệ thống] Đã bật chế độ cô lập ngữ cảnh theo từng phòng ban.'
    ]);

    const [availableModels, setAvailableModels] = useState<string[]>([
        'gemini-3.5-flash-lite', 'gemini-3.8-flash', 'gemini-4-hydrogen', 'gemini-4-carbon', 'gemini-4-argon', 'gemini-4-neon'
    ]);

    useEffect(() => {
        fetch('http://localhost:8000/api/models')
            .then((res) => res.json())
            .then((data) => { if (data.models?.length) setAvailableModels(data.models); })
            .catch(() => { });
    }, []);

    useEffect(() => {
        const ws = new WebSocket(url);
        ws.onopen = () => {
            setConnected(true);
            setLogs((prev) => [...prev, '[WebSocket] Đã kết nối máy chủ điều phối LangGraph.']);
        };
        ws.onerror = () => {
            setLogs((prev) => [...prev.slice(-15), '[Lỗi WebSocket] Không thể kết nối tới ws://localhost:8000. Hãy kiểm tra backend đã chạy chưa.']);
        };
        ws.onclose = () => {
            setConnected(false);
            setLogs((prev) => [...prev.slice(-15), '[WebSocket] Mất kết nối tới máy chủ backend.']);
        };
        ws.onmessage = (event) => {
            const msg = JSON.parse(event.data);
            if (msg.type === 'ERROR') {
                setLogs((prev) => [...prev.slice(-15), `[Lỗi Backend] ${msg.message}`]);
                return;
            }
            if (msg.type === 'MODEL_UPDATED') {
                setAgents((prev) => ({
                    ...prev,
                    [msg.agent_id]: { ...prev[msg.agent_id], current_model: msg.model }
                }));
                setLogs((prev) => [...prev.slice(-15), `[Cấu hình] Đã đổi model của ${AGENT_META[msg.agent_id]?.name} sang ${msg.model}`]);
            }
            if (msg.type === 'STATE_UPDATE') {
                const p = msg.payload;
                setAgents(p.ui_agents);
                setArtifacts(p.artifacts);
                setTotalTokens(p.total_tokens);
                setCostUsd(p.cost_usd);
                setPendingApproval(p.pending_approval);

                Object.entries(p.ui_agents).forEach(([id, ag]: [string, any]) => {
                    if (ag.status === 'WORKING') {
                        setLogs((prev) => [...prev.slice(-15), `[${AGENT_META[id]?.name || id}] ${ag.current_task}...`]);
                    }
                });

                if (!p.pending_approval && Object.values(p.ui_agents).every((a: any) => a.status === 'IDLE') && p.total_tokens > 0) {
                    setTasksCompleted((c) => c + 1);
                    setLogs((prev) => [...prev.slice(-15), '[Hoàn tất] Đã xuất toàn bộ hồ sơ bàn giao sạch!']);
                }
            }
        };
        wsRef.current = ws;
        return () => ws.close();
    }, [url]);

    const startMission = (prompt: string) => {
        if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN || !prompt.trim()) return;
        setLogs((prev) => [...prev, `[Giám đốc] Giao việc: "${prompt}"`]);
        wsRef.current.send(JSON.stringify({ action: 'START_MISSION', prompt }));
    };

    const approveAndResume = (editedArtifacts: Record<string, string>) => {
        if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
        setLogs((prev) => [...prev, '[Giám đốc] Đã duyệt kịch bản & mở khóa Dev Studio.']);
        wsRef.current.send(JSON.stringify({
            action: 'APPROVE_AND_RESUME',
            edited_artifacts: editedArtifacts
        }));
    };
    const changeAgentModel = (agentId: string, model: string) => {
        setAgents((prev) => ({
            ...prev,
            [agentId]: { ...prev[agentId], current_model: model }
        }));
        if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
            wsRef.current.send(JSON.stringify({ action: 'SET_AGENT_MODEL', agent_id: agentId, model }));
        }
    };
    return {
        connected, agents, artifacts, totalTokens, costUsd,
        tasksCompleted, pendingApproval, logs, startMission, approveAndResume, availableModels, changeAgentModel
    };
}