export type ThinkingLevel = 'MINIMAL' | 'LOW' | 'MEDIUM' | 'HIGH';

export const THINKING_LEVELS: ThinkingLevel[] = ['MINIMAL', 'LOW', 'MEDIUM', 'HIGH'];

export interface StyleKit {
  id: string;
  name: string;
  description: string;
  tone_of_voice: string;
  visual_style: string;
  aspect_ratio: string;
  tts_voice: string;
  tts_rate: string;
  hook_rule: string;
  cta_template: string;
  is_default: boolean;
}

export interface VoiceOption {
  id: string;
  label: string;
}

export interface UsageLedger {
  all_time_tokens: number;
  all_time_cost_usd: number;
  total_missions_completed: number;
}

export interface MissionSummary {
  mission_id: string;
  prompt: string;
  style_kit_id?: string;
  created_at: string;
  updated_at?: string;
  status: string;
  pipeline: string[];
  total_tokens: number;
  cost_usd: number;
  qa_score?: number;
  warnings_count?: number;
  files: string[];
}

export interface AgentScreenFrame {
  mode: 'IMAGE' | 'TERMINAL';
  content: string;
  updatedAt: number;
}

export interface AgentState {
  zone: string;
  target_zone?: string | null;
  status: 'IDLE' | 'WORKING' | 'MOVING' | 'WAITING_APPROVAL';
  current_model: string;
  thinking_level: ThinkingLevel;
  context_tokens: number;
  current_task: string;
  active_artifacts: string[];
}

export type ControlMode = 'strict' | 'standard';
export type DispatchMode = 'discuss' | 'direct_video';

export interface DevTask {
  task_id: string;
  mission_id: string;
  title: string;
  dev_brief: string;
  status: 'QUEUED' | 'IN_PROGRESS' | 'DONE' | string;
  created_at: string;
  updated_at?: string;
}

export interface PendingApproval {
  gate_type?: 'DISPATCH' | 'STRATEGY' | 'STORYBOARD';
  department: string;
  artifact: string;
  message: string;
  action_label?: string;
  style_kit?: StyleKit;
}

export interface AgentMetadata {
  name: string;
  role: string;
  color: string;
  hairColor: string;
  shirtColor: string;
}

export const AGENT_META: Record<string, AgentMetadata> = {
  ceo: {
    name: 'Điều phối AI',
    role: 'Phân rã chỉ thị, áp Style Kit & điều phối xưởng',
    color: '#0284c7',
    hairColor: '#1e293b',
    shirtColor: '#1d4ed8',
  },
  trend_hunter: {
    name: 'Chiến lược R&D',
    role: 'Phân tích nỗi đau, 3 Hook Viral & góc kiếm tiền',
    color: '#2563eb',
    hairColor: '#78350f',
    shirtColor: '#2563eb',
  },
  media_director: {
    name: 'Đạo diễn Video',
    role: 'Viết kịch bản giữ chân & Style Bible nhất quán',
    color: '#7c3aed',
    hairColor: '#312e81',
    shirtColor: '#2563eb',
  },
  visual_artist: {
    name: 'Họa sĩ AI',
    role: 'Sinh ảnh đồng nhất theo Style Kit & xóa watermark',
    color: '#db2777',
    hairColor: '#b45309',
    shirtColor: '#2563eb',
  },
  voice_producer: {
    name: 'Kỹ sư Voice',
    role: 'Thu âm Edge-TTS tiếng Việt & đồng bộ thời lượng thật',
    color: '#0891b2',
    hairColor: '#0f172a',
    shirtColor: '#2563eb',
  },
  video_editor: {
    name: 'Biên tập Dựng',
    role: 'Xuất SRT chuẩn nhịp & render bản xem nhanh MP4',
    color: '#059669',
    hairColor: '#4338ca',
    shirtColor: '#2563eb',
  },
  capcut_producer: {
    name: 'Chuyên viên CapCut PC',
    role: 'Kết nối thẳng com.lveditor.draft, gắn cảnh, animation & nhạc',
    color: '#0d9488',
    hairColor: '#0f172a',
    shirtColor: '#0284c7',
  },
  qa_publisher: {
    name: 'QA & Đăng bài',
    role: 'Kiểm lỗi tài nguyên, chấm điểm QA & viết SEO',
    color: '#d97706',
    hairColor: '#991b1b',
    shirtColor: '#1e40af',
  },
};

export const ZONE_COORDS: Record<string, [number, number, number]> = {
  AI_CORE: [-5.1, 0, 2.5],
  STRATEGY_ROOM: [-5.1, 0, -2.5],
  QA_STATION: [-0.2, 0, -2.5],
  PUBLISH_CENTER: [5.0, 0, -2.5],
  CREATIVE_STUDIO: [0.4, 0, 2.3],
  VOICE_LAB: [5.2, 0, 2.5],
};
