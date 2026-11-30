/* 页面层：App（会话探测与页面切换）、AuthView（登录与首次管理员引导）、
   BoardPage（看板页组装）、AdminView（用户与项目授权维护）。
   组件职责见 design.md「架构与职责」；呈现文案逐字取自 spec.md「异常边界」与 design.md 第 6 节。 */

import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, Boxes, LogIn, Save, UserPlus } from "lucide-react";
import { api } from "./api";
import type { Grants, Project, UserRow } from "./api";
import { useBoardData } from "./useBoardData";
import { DetailDrawer, KanbanBoard, Legend, ListView, StateOverlay, StatsStrip, Topbar } from "./panels";

/* 图标：lucide-react，16px、strokeWidth 1.75，颜色经 .icon 类取 muted/accent 语义变量 */
const ICON_PROPS = { className: "icon", size: 16, strokeWidth: 1.75 } as const;

/* App：探测会话（GET /projects 401 → 登录页）；在登录页、看板页、管理员页之间切换 */
export default function App() {
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [role, setRole] = useState<"admin" | "user">("user");
  const [page, setPage] = useState<"board" | "admin">("board");

  useEffect(() => {
    void (async () => {
      const res = await api.projects();
      if (res.status !== 200) {
        setAuthed(false);
        return;
      }
      /* 管理员入口只对 admin 会话显示：以 /admin/users 探测角色（403 → 普通用户） */
      const admin = await api.adminUsers();
      setRole(admin.status === 200 ? "admin" : "user");
      setAuthed(true);
    })();
  }, []);

  if (authed === null)
    return null;
  if (!authed) {
    return (
      <AuthView onDone={(nextRole) => {
        setRole(nextRole);
        setPage("board");
        setAuthed(true);
      }} />
    );
  }
  if (page === "admin" && role === "admin")
    return <AdminView onBack={() => setPage("board")} />;
  return (
    <BoardPage
      role={role}
      onOpenAdmin={() => setPage("admin")}
      onLogout={async () => {
        await api.logout();
        setPage("board");
        setAuthed(false);
      }}
      onUnauthorized={() => setAuthed(false)}
    />
  );
}

/* AuthView：一屏一表单；两模式用文字链接互切；文案按 design.md 第 6 节 */
function AuthView({ onDone }: { onDone: (role: "admin" | "user") => void }) {
  const [mode, setMode] = useState<"login" | "bootstrap">("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setError("");
    setBusy(true);
    try {
      if (mode === "bootstrap") {
        if (password !== confirm) {
          setError("两次口令不一致");
          setBusy(false);
          return;
        }
        const boot = await api.bootstrapAdmin(username.trim(), password);
        if (boot.status === 409) {
          setError("任务中心已初始化");
          setMode("login");
          setBusy(false);
          return;
        }
        if (boot.status !== 201) {
          setError(boot.status === 422 ? "账号或口令格式错误" : "加载失败");
          setBusy(false);
          return;
        }
      }
      const login = await api.login(username.trim(), password);
      if (login.status === 200 && login.data) {
        onDone(login.data.role);
        return;
      }
      setError(login.status === 401 ? "账号或口令错误"
        : login.status === 422 ? "账号或口令格式错误"
        : login.status === 429 ? "账号已锁定，请稍后重试"
        : "加载失败");
    }
    finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth" data-testid="login-view">
      <form className="auth__card" onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}>
        <h1 className="auth__title"><Boxes {...ICON_PROPS} />{mode === "login" ? "任务中心" : "任务中心 · 创建管理员"}</h1>
        <label className="auth__field">
          <span>账号</span>
          <input value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" />
        </label>
        <label className="auth__field">
          <span>口令</span>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete={mode === "login" ? "current-password" : "new-password"}
          />
        </label>
        {mode === "bootstrap" && (
          <label className="auth__field">
            <span>确认口令</span>
            <input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" />
          </label>
        )}
        {error && <p className="auth__error" role="alert">{error}</p>}
        <button className="btn btn--primary" type="submit" disabled={busy || password.length === 0}>
          {mode === "login" ? <LogIn {...ICON_PROPS} /> : <UserPlus {...ICON_PROPS} />}
          {mode === "login" ? "登录" : "创建管理员"}
        </button>
        <button
          type="button"
          className="auth__switch"
          onClick={() => {
            setMode(mode === "login" ? "bootstrap" : "login");
            setError("");
          }}
        >
          {mode === "login" ? "创建管理员" : "返回登录"}
        </button>
      </form>
    </div>
  );
}

/* BoardPage：顶栏 + 统计条/图例 + 看板或列表 + 四态覆盖 + 详情抽屉 */
function BoardPage(props: {
  role: "admin" | "user";
  onOpenAdmin: () => void;
  onLogout: () => void;
  onUnauthorized: () => void;
}) {
  const { role, onOpenAdmin, onLogout, onUnauthorized } = props;
  const data = useBoardData(onUnauthorized);
  const openDrawer = data.drawer.open;
  const ready = data.status === "ok" && data.board !== null;
  return (
    <div className="app">
      <Topbar data={data} role={role} onOpenAdmin={onOpenAdmin} onLogout={onLogout} />
      <main className="board-page">
        {ready && data.board ? (
          <>
            <StatsStrip board={data.board} />
            <Legend />
            {data.view === "kanban"
              ? <KanbanBoard data={data} onOpen={openDrawer} />
              : <ListView data={data} onOpen={openDrawer} />}
          </>
        ) : (
          <StateOverlay status={data.status} onRetry={data.refresh} onReloadAll={data.reloadAll} />
        )}
      </main>
      <DetailDrawer drawer={data.drawer} />
    </div>
  );
}

/* AdminView：只在 admin 会话渲染；用户与项目授权两区，实心主操作只有「新增」（design.md 4.8） */
function AdminView({ onBack }: { onBack: () => void }) {
  const [users, setUsers] = useState<UserRow[] | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectId, setProjectId] = useState("");
  const [grants, setGrants] = useState<Grants | null>(null);
  const [checked, setChecked] = useState<Set<number>>(new Set());
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("user");
  const [message, setMessage] = useState("");

  const loadUsers = useCallback(async () => {
    const res = await api.adminUsers();
    if (res.status === 200)
      setUsers(res.data ?? []);
  }, []);

  const loadGrants = useCallback(async (pid: string) => {
    const res = await api.grants(pid);
    if (res.status === 200 && res.data) {
      setGrants(res.data);
      setChecked(new Set(res.data.user_ids));
    }
  }, []);

  useEffect(() => {
    void loadUsers();
    void (async () => {
      const res = await api.projects();
      if (res.status === 200) {
        const list = res.data ?? [];
        setProjects(list);
        if (list[0])
          setProjectId(list[0].id);
      }
    })();
  }, [loadUsers]);

  useEffect(() => {
    if (projectId)
      void loadGrants(projectId);
  }, [projectId, loadGrants]);

  const submitUser = async () => {
    setMessage("");
    const res = await api.createUser(username.trim(), password, role);
    if (res.status === 201) {
      /* 新用户进入勾选清单时不在授权内，无需重拉授权（勾选状态不受影响） */
      setUsername("");
      setPassword("");
      await loadUsers();
      return;
    }
    setMessage(res.status === 409 ? "账号已存在"
      : res.status === 422 ? "账号或口令格式错误"
      : res.status === 403 ? "无访问权限"
      : "加载失败");
  };

  const saveGrants = async () => {
    if (!projectId)
      return;
    setMessage("");
    /* 首次授权场景传空字符串，服务端只在已有值时比较（2026-11-21 U-007 定案） */
    const res = await api.putGrants(projectId, [...checked], grants?.updated_at ?? "");
    if (res.status === 200) {
      await loadGrants(projectId);
      return;
    }
    if (res.status === 409) {
      setMessage("数据已变更，请刷新");
      await loadGrants(projectId);
      return;
    }
    setMessage(res.status === 404 ? "项目不存在"
      : res.status === 422 ? "授权数据格式错误"
      : res.status === 403 ? "无访问权限"
      : "加载失败");
  };

  const toggle = (id: number) => {
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(id))
        next.delete(id);
      else
        next.add(id);
      return next;
    });
  };

  return (
    <div className="admin" data-testid="admin-view" data-panel="admin">
      <header className="topbar">
        <span className="topbar__brand">任务中心 · 管理员</span>
        <span className="topbar__spacer" />
        <button type="button" className="btn btn--ghost" onClick={onBack}><ArrowLeft {...ICON_PROPS} />返回看板</button>
      </header>
      {message && <p className="admin__message" role="alert">{message}</p>}
      <main className="admin__body">
        <section className="admin__panel">
          <h2>用户</h2>
          <table className="admin__table">
            <thead>
              <tr><th>账号</th><th>角色</th></tr>
            </thead>
            <tbody>
              {(users ?? []).map((u) => (
                <tr key={u.id}>
                  <td>{u.username}</td>
                  <td>{u.role === "admin" ? "管理员" : "普通用户"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <form className="admin__form" onSubmit={(e) => {
            e.preventDefault();
            void submitUser();
          }}>
            <label><span>账号</span>
              <input id="admin-username" value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="off" />
            </label>
            <label><span>口令</span>
              <input id="admin-password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
            </label>
            <label><span>角色</span>
              <select id="admin-role" value={role} onChange={(e) => setRole(e.target.value)}>
                <option value="user">普通用户</option>
                <option value="admin">管理员</option>
              </select>
            </label>
            <button className="btn btn--primary" type="submit"><UserPlus {...ICON_PROPS} />新增</button>
          </form>
        </section>
        <section className="admin__panel">
          <h2>项目授权</h2>
          <label className="admin__field"><span>项目</span>
            <select id="grant-project" value={projectId} onChange={(e) => setProjectId(e.target.value)}>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </label>
          <div className="admin__checks">
            {(users ?? []).map((u) => (
              <label key={u.id} className="admin__check">
                <input type="checkbox" checked={checked.has(u.id)} onChange={() => toggle(u.id)} />
                <span>{u.username}</span>
              </label>
            ))}
          </div>
          <button type="button" className="btn btn--ghost" onClick={() => void saveGrants()}><Save {...ICON_PROPS} />保存</button>
        </section>
      </main>
    </div>
  );
}
