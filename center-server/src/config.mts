/**
 * 服务配置解析。配置只来自环境变量或调用方入参；令牌不落盘、不进日志。
 */

/** 服务运行配置。 */
export type CenterConfig = {
  /** SQLite 数据库文件路径 */
  dbPath: string;
  /** 监听端口（主模块模式使用；测试模式由调用方 listen 决定） */
  port: number;
  /** 监听地址 */
  host: string;
  /** 上报令牌；undefined 表示未配置，事件接口一律 401 */
  reportToken: string | undefined;
  /** 会话 Cookie 是否附带 Secure 属性 */
  cookieSecure: boolean;
};

const DEFAULT_DB_PATH = './data/center.db';
const DEFAULT_PORT = 8787;
const DEFAULT_HOST = '127.0.0.1';

function readPort(env: NodeJS.ProcessEnv): number {
  const raw = env['CENTER_PORT'];
  if (raw === undefined || raw === '') return DEFAULT_PORT;
  const port = Number(raw);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('CENTER_PORT 必须是 1-65535 的整数');
  }
  return port;
}

/** 从环境变量读取配置；非法值直接抛错，快速失败。 */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): CenterConfig {
  const dbPath = env['CENTER_DB_PATH'];
  const host = env['CENTER_HOST'];
  const token = env['FXCODE_CENTER_TOKEN'];
  return {
    dbPath: dbPath !== undefined && dbPath !== '' ? dbPath : DEFAULT_DB_PATH,
    port: readPort(env),
    host: host !== undefined && host !== '' ? host : DEFAULT_HOST,
    reportToken: token !== undefined && token !== '' ? token : undefined,
    cookieSecure: env['CENTER_COOKIE_SECURE'] === '1',
  };
}
