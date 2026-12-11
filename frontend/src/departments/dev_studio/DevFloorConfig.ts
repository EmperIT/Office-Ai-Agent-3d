import { type AgentMetadata, type AgentState } from '../../types/office';

/**
 * =========================================================================
 * FLOOR 2: DEV & TOOL FORGE WORKSPACE CONFIG
 * -------------------------------------------------------------------------
 * Người phụ trách Tầng 2 (Team Kỹ thuật) có toàn quyền chỉnh sửa các phòng,
 * nhân sự, tọa độ 3D và sơ đồ luồng xử lý tại thư mục:
 *   - Frontend: frontend/src/departments/dev_studio/
 *   - Backend:  backend/departments/dev_studio/
 * Mà KHÔNG làm ảnh hưởng tới Tầng 1 (Xưởng Sản Xuất Video).
 * =========================================================================
 */

export const DEV_ZONE_COORDS: Record<string, [number, number, number]> = {
  DEV_CORE: [-4.8, 0, 2.2],
  DEV_ARCHITECT: [-4.8, 0, -2.3],
  DEV_CODING: [0.4, 0, -2.3],
  DEV_QA_SANDBOX: [5.1, 0, -2.3],
  DEV_RELEASE: [4.2, 0, 2.2],
};

export const DEV_AGENT_META: Record<string, AgentMetadata> = {
  dev_architect: {
    name: 'Tech Lead',
    role: 'Phân tích Spec, thiết kế kiến trúc & chia module đa file',
    color: '#059669',
    hairColor: '#1e293b',
    shirtColor: '#0f766e',
  },
  fullstack_dev: {
    name: 'Fullstack Dev',
    role: 'Viết code Web App, Tool tự động & Skill Python',
    color: '#2563eb',
    hairColor: '#312e81',
    shirtColor: '#1d4ed8',
  },
  qa_engineer: {
    name: 'QA Engineer',
    role: 'Chạy test Sandbox, bắt bug & vòng lặp tự sửa lỗi',
    color: '#d97706',
    hairColor: '#78350f',
    shirtColor: '#0369a1',
  },
  tool_releaser: {
    name: 'Tool Releaser',
    role: 'Đóng gói sản phẩm & gắn Skill sang Tầng 1 (Video)',
    color: '#7c3aed',
    hairColor: '#4c1d95',
    shirtColor: '#4338ca',
  },
};

export const DEV_INITIAL_AGENTS: Record<string, AgentState> = {
  dev_architect: {
    zone: 'DEV_CORE',
    target_zone: null,
    status: 'IDLE',
    current_model: 'gemini-4-hydrogen',
    thinking_level: 'MEDIUM',
    context_tokens: 0,
    current_task: 'Khung sẵn sàng — Chờ Team Kỹ thuật cấu hình',
    active_artifacts: [],
  },
  fullstack_dev: {
    zone: 'DEV_CODING',
    target_zone: null,
    status: 'IDLE',
    current_model: 'gemini-4-hydrogen',
    thinking_level: 'HIGH',
    context_tokens: 0,
    current_task: 'Phạm vi code: departments/dev_studio/',
    active_artifacts: [],
  },
  qa_engineer: {
    zone: 'DEV_QA_SANDBOX',
    target_zone: null,
    status: 'IDLE',
    current_model: 'gemini-4-hydrogen',
    thinking_level: 'LOW',
    context_tokens: 0,
    current_task: 'Chờ kịch bản test & sandbox',
    active_artifacts: [],
  },
  tool_releaser: {
    zone: 'DEV_RELEASE',
    target_zone: null,
    status: 'IDLE',
    current_model: 'local-skill-bridge',
    thinking_level: 'MINIMAL',
    context_tokens: 0,
    current_task: 'Cầu nối gắn Skill sang Tầng 1 Video',
    active_artifacts: [],
  },
};
