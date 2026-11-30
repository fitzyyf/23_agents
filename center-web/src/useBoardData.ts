/* 数据层：看板刷新循环、参与 Agent 缓存、详情抽屉。
   职责见 design.md「架构与职责」useBoardData 行：5 秒刷新循环、不可见暂停、
   参与 Agent 缓存失效、过期响应丢弃。 */

import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "./api";
import type { Board, BoardCard, Project, TaskDetail } from "./api";

export type BoardStatus = "loading" | "ok" | "empty" | "error" | "notfound" | "forbidden";
export type DrawerStatus = "loading" | "ok" | "error" | "forbidden";
export type ViewKind = "kanban" | "list";

/* 刷新间隔从常量读取以便测试覆写（design.md 7.7）；加载超时沿用 U-003 定案（10 秒） */
const REFRESH_MS = Number((globalThis as { __CENTER_REFRESH_MS__?: number }).__CENTER_REFRESH_MS__) || 5000;
const LOAD_TIMEOUT_MS = 10000;

const agentKey = (card: BoardCard) => `${card.last_event_time ?? ""}|${card.state}`;

export type BoardData = {
  projects: Project[];
  projectId: string | null;
  setProjectId: (id: string) => void;
  board: Board | null;
  status: BoardStatus;
  view: ViewKind;
  setView: (view: ViewKind) => void;
  updatedAt: string | null;
  updateFailed: boolean;
  agentsFor: (taskId: string) => string[] | null;
  refresh: () => void;
  reloadAll: () => void;
  drawer: {
    taskId: string | null;
    status: DrawerStatus;
    detail: TaskDetail | null;
    open: (taskId: string) => void;
    close: () => void;
    retry: () => void;
  };
};

export function useBoardData(onUnauthorized: () => void): BoardData {
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectId, setProjectIdState] = useState<string | null>(null);
  const [board, setBoard] = useState<Board | null>(null);
  const [status, setStatus] = useState<BoardStatus>("loading");
  const [view, setView] = useState<ViewKind>("kanban");
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [updateFailed, setUpdateFailed] = useState(false);
  const [agents, setAgents] = useState<Record<string, string[] | null>>({});
  const [drawerTaskId, setDrawerTaskId] = useState<string | null>(null);
  const [drawerStatus, setDrawerStatus] = useState<DrawerStatus>("loading");
  const [drawerDetail, setDrawerDetail] = useState<TaskDetail | null>(null);

  const seqRef = useRef(0);
  const drawerSeqRef = useRef(0);
  const agentCacheRef = useRef<Map<string, { key: string; agents: string[] | null }>>(new Map());
  const boardRef = useRef<Board | null>(null);
  const timeoutRef = useRef<number | null>(null);
  const stateRef = useRef({ projectId, drawerTaskId, onUnauthorized });
  stateRef.current = { projectId, drawerTaskId, onUnauthorized };

  const clearLoadTimeout = useCallback(() => {
    if (timeoutRef.current !== null) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
  }, []);

  /* 参与 Agent：缓存键为任务卡 id，last_event_time 与 state 均未变化且缓存存在时复用；
     缺失或变化时该轮并发请求 detail（design.md 4.1）。 */
  const applyAgents = useCallback(async (pid: string, cards: BoardCard[], seq: number) => {
    const cache = agentCacheRef.current;
    const next: Record<string, string[] | null> = {};
    const missing: BoardCard[] = [];
    for (const card of cards) {
      const hit = cache.get(card.id);
      if (hit && hit.key === agentKey(card)) next[card.id] = hit.agents;
      else {
        next[card.id] = null;
        missing.push(card);
      }
    }
    setAgents(next);
    await Promise.all(missing.map(async (card) => {
      const res = await api.detail(pid, card.id);
      if (seq !== seqRef.current)
        return; /* 过期响应丢弃 */
      const detail = res.status === 200 ? res.data : null;
      if (detail) {
        cache.set(card.id, { key: agentKey(card), agents: detail.agents });
        setAgents((prev) => ({ ...prev, [card.id]: detail.agents }));
      }
    }));
  }, []);

  const fetchBoard = useCallback(async (initial: boolean) => {
    const pid = stateRef.current.projectId;
    if (!pid)
      return;
    const seq = ++seqRef.current;
    if (initial) {
      setStatus("loading");
      setBoard(null);
      boardRef.current = null;
      clearLoadTimeout();
      /* 首次进入与切换项目：10 秒未返回转失败态（design.md 4.6、U-003 定案） */
      timeoutRef.current = window.setTimeout(() => {
        if (seq === seqRef.current)
          setStatus((current) => (current === "loading" ? "error" : current));
      }, LOAD_TIMEOUT_MS);
    }
    const res = await api.board(pid);
    if (seq !== seqRef.current)
      return; /* 过期响应丢弃 */
    clearLoadTimeout();
    if (res.status === 401) {
      stateRef.current.onUnauthorized(); /* 会话失效回登录页 */
      return;
    }
    if (res.status === 200 && res.data) {
      const data = res.data;
      boardRef.current = data;
      setBoard(data);
      setUpdatedAt(data.board_time);
      setUpdateFailed(false);
      const cards = data.modules.flatMap((m) => m.cards);
      setStatus(cards.length === 0 ? "empty" : "ok");
      void applyAgents(pid, cards, seq);
      return;
    }
    if (boardRef.current) {
      /* 自动刷新失败：保留上次渲染数据，顶栏显示「更新失败」，下一轮继续（规则 16） */
      setUpdateFailed(true);
      return;
    }
    if (initial) {
      if (res.status === 403)
        setStatus("forbidden");
      else if (res.status === 404)
        setStatus("notfound");
      else
        setStatus("error");
    }
  }, [applyAgents, clearLoadTimeout]);

  const fetchDrawer = useCallback(async (taskId: string) => {
    const pid = stateRef.current.projectId;
    if (!pid)
      return;
    const seq = ++drawerSeqRef.current;
    const res = await api.detail(pid, taskId);
    if (seq !== drawerSeqRef.current || stateRef.current.drawerTaskId !== taskId)
      return; /* 过期响应或抽屉已切换 */
    if (res.status === 401) {
      stateRef.current.onUnauthorized();
      return;
    }
    if (res.status === 404) {
      /* 卡已不存在：收起抽屉并刷新看板（design.md 4.4） */
      setDrawerTaskId(null);
      setDrawerDetail(null);
      void fetchBoard(false);
      return;
    }
    if (res.status === 200 && res.data) {
      setDrawerDetail(res.data);
      setDrawerStatus("ok");
    }
    else if (res.status === 403) {
      setDrawerStatus("forbidden");
    }
    else {
      /* 失败保留已有内容，抽屉内显示「加载失败」与「点击重试」 */
      setDrawerStatus("error");
    }
  }, [fetchBoard]);

  /* 挂载后探测项目清单并选中首个项目 */
  useEffect(() => {
    void (async () => {
      const res = await api.projects();
      if (res.status === 401) {
        stateRef.current.onUnauthorized();
        return;
      }
      if (res.status !== 200) {
        setStatus("error");
        return;
      }
      const list = res.data ?? [];
      setProjects(list);
      setProjectIdState(list[0]?.id ?? null);
      if (!list[0])
        setStatus("empty");
    })();
  }, []);

  /* 切换项目：复位缓存与抽屉，立即拉取一轮看板 */
  useEffect(() => {
    if (!projectId)
      return;
    agentCacheRef.current.clear();
    setAgents({});
    setDrawerTaskId(null);
    setDrawerDetail(null);
    setUpdatedAt(null);
    setUpdateFailed(false);
    void fetchBoard(true);
  }, [projectId, fetchBoard]);

  /* 一轮刷新：看板与已打开抽屉的 detail（design.md 4.1） */
  const tick = useCallback(() => {
    void fetchBoard(false);
    const tid = stateRef.current.drawerTaskId;
    if (tid)
      void fetchDrawer(tid);
  }, [fetchBoard, fetchDrawer]);

  /* 刷新循环：页面不可见暂停，恢复可见立即刷新一轮（规则 16） */
  useEffect(() => {
    if (!projectId)
      return;
    let handle: number | undefined;
    const start = () => {
      if (handle === undefined)
        handle = window.setInterval(tick, REFRESH_MS);
    };
    const stop = () => {
      if (handle !== undefined) {
        clearInterval(handle);
        handle = undefined;
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        tick();
        start();
      }
      else {
        stop();
      }
    };
    start();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [projectId, tick]);

  const setProjectId = useCallback((id: string) => {
    setProjectIdState(id);
  }, []);

  const refresh = useCallback(() => {
    tick();
  }, [tick]);

  /* 「项目不存在」重试：重拉项目清单与看板（design.md 4.6） */
  const reloadAll = useCallback(() => {
    void (async () => {
      const res = await api.projects();
      if (res.status === 401) {
        stateRef.current.onUnauthorized();
        return;
      }
      if (res.status !== 200)
        return;
      const list = res.data ?? [];
      setProjects(list);
      const first = list[0]?.id ?? null;
      if (first && first !== stateRef.current.projectId)
        setProjectIdState(first);
      else if (first)
        void fetchBoard(true);
    })();
  }, [fetchBoard]);

  const openDrawer = useCallback((taskId: string) => {
    setDrawerTaskId(taskId);
    setDrawerDetail(null);
    setDrawerStatus("loading");
    void fetchDrawer(taskId);
  }, [fetchDrawer]);

  const closeDrawer = useCallback(() => {
    setDrawerTaskId(null);
    setDrawerDetail(null);
  }, []);

  const retryDrawer = useCallback(() => {
    const tid = stateRef.current.drawerTaskId;
    if (tid)
      void fetchDrawer(tid);
  }, [fetchDrawer]);

  const agentsFor = useCallback((taskId: string) => agents[taskId] ?? null, [agents]);

  return {
    projects,
    projectId,
    setProjectId,
    board,
    status,
    view,
    setView,
    updatedAt,
    updateFailed,
    agentsFor,
    refresh,
    reloadAll,
    drawer: {
      taskId: drawerTaskId,
      status: drawerStatus,
      detail: drawerDetail,
      open: openDrawer,
      close: closeDrawer,
      retry: retryDrawer,
    },
  };
}
