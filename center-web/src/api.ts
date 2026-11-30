/* API 契约：F-004 api.md（auth、projects、board、admin）+ F-006 api.md（detail）。
   封装 fetch：JSON 解析与错误归一；会话 Cookie 由浏览器自带，页面零演示数据。 */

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

export type UserRow = { id: number; username: string; role: "admin" | "user" };

export type Grants = { project_id: string; user_ids: number[]; updated_at: string };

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

function jsonPost(body: unknown): RequestInit {
  return {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  };
}

export const api = {
  bootstrapAdmin: (username: string, password: string) =>
    request<{ id: number; username: string; role: string }>(
      "/api/v1/bootstrap/admin",
      jsonPost({ username, password }),
    ),
  login: (username: string, password: string) =>
    request<{ username: string; role: "admin" | "user" }>(
      "/api/v1/auth/login",
      jsonPost({ username, password }),
    ),
  logout: () => request<{ logged_out: boolean }>("/api/v1/auth/logout", { method: "POST" }),
  projects: () => request<Project[]>("/api/v1/projects"),
  board: (projectId: string) => request<Board>(`/api/v1/projects/${projectId}/board`),
  detail: (projectId: string, taskId: string) =>
    request<TaskDetail>(`/api/v1/projects/${projectId}/tasks/${taskId}/detail`),
  adminUsers: () => request<UserRow[]>("/api/v1/admin/users"),
  createUser: (username: string, password: string, role: string) =>
    request<UserRow>("/api/v1/admin/users", jsonPost({ username, password, role })),
  grants: (projectId: string) => request<Grants>(`/api/v1/admin/projects/${projectId}/grants`),
  putGrants: (projectId: string, userIds: number[], expectedUpdatedAt: string) =>
    request<{ project_id: string; granted: number }>(`/api/v1/admin/projects/${projectId}/grants`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ user_ids: userIds, expected_updated_at: expectedUpdatedAt }),
    }),
};
