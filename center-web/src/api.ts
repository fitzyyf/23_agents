/* API 契约:F-004 api.md(projects/board/auth)+ F-006 api.md(detail) */

export type CardState = "passed" | "active" | "rework" | "not_started";

export type Project = { id: string; name: string };

export type BoardCard = {
  id: string;
  name: string;
  state: CardState;
  progress: number | null;
  passed: number;
  rework: number;
  total: number;
  last_event_time: string | null;
};

export type BoardModule = { code: string; name: string; cards: BoardCard[] };

export type Board = { project_id: string; board_time: string; modules: BoardModule[] };

export type DetailEvent = {
  id: string;
  time: string;
  operator: string;
  type: string;
  ac_id: string | null;
  verdict: "pass" | "fail" | null;
  summary: string;
};

export type TaskDetail = {
  task_id: string;
  name: string;
  state: CardState;
  progress: number | null;
  acs: { ac_id: string; state: CardState; last_time: string | null }[];
  agents: string[];
  events: DetailEvent[];
};

export type ApiResult<T> = { status: number; data?: T; error?: string };

async function request<T>(url: string, init?: RequestInit): Promise<ApiResult<T>> {
  let res: Response;
  try {
    res = await fetch(url, init);
  } catch {
    return { status: 0, error: "network_error" };
  }
  const body = (await res.json().catch(() => ({}))) as { data?: T; error?: string };
  return { status: res.status, data: body.data, error: body.error };
}

export const api = {
  login: (username: string, password: string) =>
    request<{ username: string; role: string }>("/api/v1/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    }),
  logout: () => request<never>("/api/v1/auth/logout", { method: "POST" }),
  projects: () => request<Project[]>("/api/v1/projects"),
  board: (projectId: string) => request<Board>(`/api/v1/projects/${projectId}/board`),
  detail: (projectId: string, taskId: string) =>
    request<TaskDetail>(`/api/v1/projects/${projectId}/tasks/${taskId}/detail`),
};
