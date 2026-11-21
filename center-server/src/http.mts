/**
 * HTTP 内核：路由匹配、请求体解析、Cookie 解析、统一错误结构与访问日志。
 * 日志只输出方法、路径、状态码、耗时与错误码，不输出头部与请求体内容。
 */
import { createServer } from "node:http";
import type { IncomingMessage, Server, ServerResponse } from "node:http";

const MAX_BODY_BYTES = 5 * 1024 * 1024;

/** 业务错误：统一映射为 `{ status, body: { error: code } }`。 */
export class HttpError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message = code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

/** 单个请求的处理上下文。 */
export type RequestContext = {
  req: IncomingMessage;
  method: string;
  pathname: string;
  params: Record<string, string>;
  query: URLSearchParams;
  cookies: Record<string, string>;
  body: unknown;
};

/** 处理结果；headers 中的 set-cookie 支持 string 或 string[]。 */
export type HandlerResult = {
  status: number;
  body: unknown;
  headers?: Record<string, string | string[]>;
};

export type RouteHandler = (ctx: RequestContext) => Promise<HandlerResult> | HandlerResult;

export type Route = { method: string; pattern: string; handler: RouteHandler };

type RouteMatch =
  | { kind: "handler"; route: Route; params: Record<string, string> }
  | { kind: "error"; status: number; code: string };

function matchPattern(pattern: string, pathname: string): Record<string, string> | undefined {
  const patternParts = pattern.split("/");
  const pathParts = pathname.split("/");
  if (patternParts.length !== pathParts.length) return undefined;
  const params: Record<string, string> = {};
  for (let i = 0; i < patternParts.length; i += 1) {
    const expected = patternParts[i];
    const actual = pathParts[i];
    if (expected.startsWith(":")) {
      try {
        params[expected.slice(1)] = decodeURIComponent(actual);
      } catch {
        return undefined;
      }
    } else if (expected !== actual) {
      return undefined;
    }
  }
  return params;
}

/** 按方法与路径匹配路由；路径命中但方法不同返回 405，否则 404。 */
export function matchRoute(routes: readonly Route[], method: string, pathname: string): RouteMatch {
  let pathMatched = false;
  let match: RouteMatch = { kind: "error", status: 404, code: "not_found" };
  for (const route of routes) {
    const params = matchPattern(route.pattern, pathname);
    if (params === undefined) continue;
    pathMatched = true;
    if (route.method === method) return { kind: "handler", route, params };
  }
  if (pathMatched) match = { kind: "error", status: 405, code: "method_not_allowed" };
  return match;
}

function readBody(req: IncomingMessage): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    req.on("data", (chunk: Buffer) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        req.destroy();
        reject(new HttpError(413, "payload_too_large", "请求体超过 5MB 上限"));
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", (error) => reject(error));
  });
}

function parseJsonBody(raw: Buffer): unknown {
  if (raw.length === 0) return undefined;
  try {
    return JSON.parse(raw.toString("utf8")) as unknown;
  } catch {
    throw new HttpError(400, "invalid_json", "请求体必须是合法 JSON");
  }
}

/** 解析 Cookie 头；同名时取后出现的值。 */
export function parseCookies(header: string | undefined): Record<string, string> {
  const cookies: Record<string, string> = {};
  if (header === undefined) return cookies;
  for (const part of header.split(";")) {
    const eq = part.indexOf("=");
    if (eq <= 0) continue;
    const name = part.slice(0, eq).trim();
    if (name !== "") cookies[name] = part.slice(eq + 1).trim();
  }
  return cookies;
}

function sendResult(res: ServerResponse, result: HandlerResult): void {
  if (res.writableEnded || res.destroyed) return;
  const headers = result.headers ?? {};
  for (const [name, value] of Object.entries(headers)) {
    res.setHeader(name, value);
  }
  res.setHeader("content-type", "application/json; charset=utf-8");
  res.statusCode = result.status;
  res.end(JSON.stringify(result.body));
}

export type HttpServerOptions = { log?: (line: string) => void };

/** 组装 http.Server；只创建不 listen，端口与生命周期由调用方决定。 */
export function startHttpServer(routes: readonly Route[], options: HttpServerOptions = {}): Server {
  const log = options.log;
  const server = createServer((req, res) => {
    void handleRequest(req, res, routes, log);
  });
  server.on("clientError", (_error, socket) => {
    socket.destroy();
  });
  return server;
}

async function handleRequest(
  req: IncomingMessage,
  res: ServerResponse,
  routes: readonly Route[],
  log: ((line: string) => void) | undefined,
): Promise<void> {
  const startedAt = Date.now();
  let status = 500;
  let failure: string | undefined;
  try {
    const url = new URL(req.url ?? "/", "http://localhost");
    const match = matchRoute(routes, req.method ?? "GET", url.pathname);
    if (match.kind === "error") throw new HttpError(match.status, match.code);
    const body = parseJsonBody(await readBody(req));
    const result = await match.route.handler({
      req,
      method: req.method ?? "GET",
      pathname: url.pathname,
      params: match.params,
      query: url.searchParams,
      cookies: parseCookies(req.headers.cookie),
      body,
    });
    status = result.status;
    sendResult(res, result);
  } catch (error) {
    if (error instanceof HttpError) {
      status = error.status;
      failure = error.code;
    } else {
      status = 500;
      failure = "internal_error";
      console.error(error);
    }
    sendResult(res, { status, body: { error: failure } });
  } finally {
    if (log !== undefined) {
      const path = (req.url ?? "-").split("?")[0];
      const suffix = failure === undefined ? "" : ` err=${failure}`;
      log(`${new Date().toISOString()} ${req.method ?? "GET"} ${path} ${status} ${Date.now() - startedAt}ms${suffix}`);
    }
  }
}
