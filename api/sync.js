import { createHash, timingSafeEqual } from "node:crypto";
import { createClient } from "redis";

const KEY = "l2plan:sync";
const MAX_BYTES = 1_000_000;
const TIMEOUT_MS = 7000;

const CAS = `local cur = tonumber(redis.call('HGET', KEYS[1], 'rev') or '0')
if cur ~= tonumber(ARGV[1]) then
  return {0, cur, redis.call('HGET', KEYS[1], 'doc') or '', redis.call('HGET', KEYS[1], 'at') or ''}
end
redis.call('HSET', KEYS[1], 'rev', tostring(cur + 1), 'doc', ARGV[2], 'at', ARGV[3])
return {1, cur + 1}`;

function reply(res, status, body) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(body));
}

function keyMatches(header, secret) {
  const m = /^Bearer (\S+)$/.exec(header || "");
  if (!m) return false;
  const digest = (s) => createHash("sha256").update(s).digest();
  return timingSafeEqual(digest(m[1]), digest(secret));
}

async function readJSON(req) {
  if (req.body !== undefined) {
    if (typeof req.body === "string") return JSON.parse(req.body);
    if (Buffer.isBuffer(req.body)) return JSON.parse(req.body.toString("utf8"));
    return req.body;
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BYTES * 2) throw new Error("Body too large");
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

function withTimeout(promise) {
  let timer;
  const limit = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error("Redis timed out")), TIMEOUT_MS);
  });
  return Promise.race([promise, limit]).finally(() => clearTimeout(timer));
}

function close(client) {
  try {
    const p = client.destroy ? client.destroy() : client.disconnect();
    if (p && p.catch) p.catch(() => {});
  } catch {}
}

const parseDoc = (text) => (text ? JSON.parse(text) : null);

const redisUrl = (raw) =>
  raw
    .trim()
    .replace(/^redis-cli\s+-u\s+/, "")
    .replace(/^["']|["']$/g, "");

function explain(message = "") {
  if (/WRONGPASS|NOAUTH|AUTH/i.test(message)) return "Redis rejected the user or password in REDIS_URL";
  if (/invalid url|protocol/i.test(message)) return "REDIS_URL isn't a valid redis:// URL";
  if (/ENOTFOUND|ECONNREFUSED|EHOSTUNREACH|ETIMEDOUT|timeout|timed out/i.test(message)) return "Couldn't reach Redis at REDIS_URL";
  return "Couldn't reach the sync store";
}

export default async function handler(req, res) {
  const secret = process.env.SYNC_KEY || "";
  const url = redisUrl(process.env.REDIS_URL || "");
  if (!url || secret.length < 16) return reply(res, 503, { error: "Sync isn't configured: set REDIS_URL and SYNC_KEY (16+ characters) in Vercel" });
  if (req.method !== "GET" && req.method !== "PUT") {
    res.setHeader("Allow", "GET, PUT");
    return reply(res, 405, { error: "Use GET or PUT" });
  }
  if (!keyMatches(req.headers.authorization, secret)) return reply(res, 401, { error: "Wrong sync key" });

  let base = 0;
  let text = "";
  if (req.method === "PUT") {
    let body;
    try {
      body = await readJSON(req);
    } catch {
      return reply(res, 400, { error: "Body must be JSON" });
    }
    if (!body || !Number.isInteger(body.base) || body.base < 0 || !body.doc || typeof body.doc !== "object" || Array.isArray(body.doc)) {
      return reply(res, 400, { error: "Expected { base, doc }" });
    }
    text = JSON.stringify(body.doc);
    if (Buffer.byteLength(text) > MAX_BYTES) return reply(res, 413, { error: "Sync document is over 1 MB" });
    base = body.base;
  }

  let client = null;
  try {
    client = createClient({ url, socket: { connectTimeout: 5000, reconnectStrategy: false } });
    client.on("error", () => {});
    await withTimeout(client.connect());
    if (req.method === "GET") {
      const [rev, doc, at] = await withTimeout(client.sendCommand(["HMGET", KEY, "rev", "doc", "at"]));
      return reply(res, 200, { rev: Number(rev) || 0, doc: parseDoc(doc), at: at || null });
    }
    const at = new Date().toISOString();
    const [ok, rev, doc, prevAt] = await withTimeout(client.sendCommand(["EVAL", CAS, "1", KEY, String(base), text, at]));
    if (Number(ok) === 1) return reply(res, 200, { rev: Number(rev), at });
    return reply(res, 409, { rev: Number(rev), doc: parseDoc(doc), at: prevAt || null });
  } catch (err) {
    const message = (err && err.message) || "";
    console.error("sync failed:", message);
    return reply(res, 502, { error: explain(message) });
  } finally {
    if (client) close(client);
  }
}
