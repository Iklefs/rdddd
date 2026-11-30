import { publishableKey, supabaseUrl } from "./supabase-config.js";

const cookieName =
  location.protocol === "https:"
    ? "__Host-rune_forge_session"
    : "rune_forge_session";
const sessionPattern = /^[a-f0-9]{64}$/;
const sessionAge = 365 * 24 * 60 * 60;

const messages = {
  nickname_taken:
    "이미 사용 중인 닉네임입니다. 다른 닉네임을 입력하거나 기존 기록을 복구하세요.",
  registration_invalid:
    "닉네임은 한글, 영문, 숫자, 밑줄, 하이픈을 사용해 2~20자로 입력하세요.",
  recovery_invalid:
    "복구 승인 코드가 올바르지 않거나 만료되었습니다. 관리자에게 새 코드를 요청하세요.",
  session_invalid:
    "플레이어 세션이 만료되었습니다. 기존 기록은 복구할 수 있습니다.",
  stale_state:
    "다른 화면에서 기록이 변경되어 최신 상태를 불러왔습니다. 동작을 다시 선택하세요.",
  action_unavailable: "현재 상태에서는 이 동작을 할 수 없습니다.",
  offline: "순위 서버에 연결할 수 없습니다. 잠시 후 다시 시도하세요.",
  cookies_disabled:
    "게임을 계속하려면 보안 연결과 브라우저 쿠키를 허용해 주세요.",
};

export function onlineError(error) {
  return messages[error?.code] ?? messages.offline;
}

function readCookie(name) {
  try {
    return (
      document.cookie
        .split("; ")
        .find((entry) => entry.startsWith(name + "="))
        ?.slice(name.length + 1) ?? ""
    );
  } catch {
    return "";
  }
}

function writeCookie(name, value, lifetime) {
  const secure = location.protocol === "https:" ? "; Secure" : "";
  try {
    document.cookie = `${name}=${value}; Path=/; SameSite=Strict; Max-Age=${lifetime}${secure}`;
  } catch {
    // A browser that blocks cookie writes is handled by canStoreCookies.
  }
}

function canStoreCookies() {
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
  if (location.protocol !== "https:" && !local) return false;
  const testCookie = cookieName + "_check";
  writeCookie(testCookie, "1", 30);
  const allowed = readCookie(testCookie) === "1";
  writeCookie(testCookie, "", 0);
  return allowed;
}

function randomHex(bytes) {
  const values = crypto.getRandomValues(new Uint8Array(bytes));
  return Array.from(values, (byte) => byte.toString(16).padStart(2, "0")).join(
    "",
  );
}

function failure(code, player) {
  return Object.assign(new Error(code), { code, player });
}

async function request(body) {
  try {
    const url = new URL("/functions/v1/rune-forge", supabaseUrl);
    if (!publishableKey.startsWith("sb_publishable_")) throw failure("offline");
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: publishableKey },
      cache: "no-store",
      credentials: "omit",
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
    });
    const result = await response.json();
    if (!response.ok) throw failure(result.error, result.player);
    return result;
  } catch (error) {
    throw error?.code && typeof error.code === "string"
      ? error
      : failure("offline");
  }
}

export function createPlayerClient() {
  let session = readCookie(cookieName);
  let enrollment;

  function clearSession() {
    session = "";
    writeCookie(cookieName, "", 0);
  }

  async function authenticated(body) {
    const requestSession = session;
    try {
      return await request({ ...body, session: requestSession });
    } catch (error) {
      if (error.code === "session_invalid" && session === requestSession)
        clearSession();
      throw error;
    }
  }

  return {
    hasSession: () => sessionPattern.test(session),
    resume: () => authenticated({ operation: "resume" }),
    ranking: () => authenticated({ operation: "ranking" }),

    async enroll(operation, value) {
      if (!canStoreCookies()) throw failure("cookies_disabled");
      if (enrollment?.value !== value || enrollment?.operation !== operation) {
        enrollment = {
          operation,
          value,
          session: randomHex(32),
          proof: randomHex(16),
        };
      }
      const field = operation === "register" ? "nickname" : "activation";
      const { session: newSession, proof } = enrollment;
      const result = await request({
        operation,
        session: newSession,
        proof,
        [field]: value,
      });
      writeCookie(cookieName, newSession, sessionAge);
      if (readCookie(cookieName) !== newSession)
        throw failure("cookies_disabled");
      session = newSession;
      enrollment = undefined;
      return { player: result.player, proof };
    },

    async act(action, revision) {
      const input = {
        operation: "act",
        revision,
        requestId: crypto.randomUUID(),
        action,
      };
      try {
        return await authenticated(input);
      } catch (error) {
        if (error.code !== "offline" && error.code !== "server_unavailable")
          throw error;
        return await authenticated(input);
      }
    },
  };
}
