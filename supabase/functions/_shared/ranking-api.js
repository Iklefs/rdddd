import { applyGameAction } from "./actions.js";
import { createGame } from "./game.js";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "apikey, content-type",
  "Cache-Control": "no-store",
  "Content-Type": "application/json; charset=utf-8",
};
const sessionPattern = /^[a-f0-9]{64}$/;
const proofPattern = /^[a-f0-9]{32}$/;
const uuidPattern =
  /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const nicknamePattern = /^[가-힣A-Za-z0-9_-]{2,20}$/;
const maxBodyBytes = 4096;

function respond(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: CORS });
}

function isMatch(value, pattern) {
  return typeof value === "string" && pattern.test(value);
}

async function digest(value) {
  const hash = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value),
  );
  return Array.from(new Uint8Array(hash), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

function secureRandom() {
  return crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;
}

function playerSnapshot({ nickname, state, revision, bestLevel }) {
  return { nickname, state, revision, bestLevel };
}

function result(player, event = null) {
  return respond({ player: playerSnapshot(player), event });
}

async function readBody(request) {
  if (
    !request.body ||
    Number(request.headers.get("content-length")) > maxBodyBytes
  )
    return null;
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0;
  let raw = "";
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    bytes += value.byteLength;
    if (bytes > maxBodyBytes) {
      await reader.cancel();
      return null;
    }
    raw += decoder.decode(value, { stream: true });
  }
  try {
    const body = JSON.parse(raw + decoder.decode());
    return body && typeof body === "object" && !Array.isArray(body)
      ? body
      : null;
  } catch {
    return null;
  }
}

export function createRankingHandler(rpc, random = secureRandom) {
  async function register(body, sessionHash) {
    const nickname =
      typeof body.nickname === "string" &&
      body.nickname.trim().normalize("NFKC");
    if (
      !isMatch(nickname, nicknamePattern) ||
      !isMatch(body.proof, proofPattern)
    ) {
      return respond({ error: "registration_invalid" }, 400);
    }
    const player = await rpc("rf_register", {
      p_nickname: nickname,
      p_nickname_key: nickname.toLowerCase(),
      p_session: sessionHash,
      p_proof: await digest(body.proof),
      p_state: createGame(),
    });
    return player ? result(player) : respond({ error: "nickname_taken" }, 409);
  }

  async function recover(body, sessionHash) {
    if (
      !isMatch(body.activation, sessionPattern) ||
      !isMatch(body.proof, proofPattern)
    ) {
      return respond({ error: "recovery_invalid" }, 400);
    }
    const player = await rpc("rf_claim", {
      p_activation: await digest(body.activation),
      p_session: sessionHash,
      p_proof: await digest(body.proof),
    });
    return player
      ? result(player)
      : respond({ error: "recovery_invalid" }, 400);
  }

  async function act(body, sessionHash, player) {
    const { requestId, revision, action } = body;
    if (!isMatch(requestId, uuidPattern) || !Number.isInteger(revision)) {
      return respond({ error: "action_invalid" }, 400);
    }
    if (player.lastRequest === requestId) return result(player, player.event);
    if (player.revision !== revision) {
      return respond(
        { error: "stale_state", player: playerSnapshot(player) },
        409,
      );
    }

    const outcome = applyGameAction(player.state, action, random);
    if (!outcome) return respond({ error: "action_unavailable" }, 422);
    const saved = await rpc("rf_save", {
      p_session: sessionHash,
      p_revision: revision,
      p_request: requestId,
      p_state: player.state,
      p_best: outcome.best ?? 0,
      p_event: outcome,
    });
    if (!saved) return respond({ error: "session_invalid" }, 401);
    if (saved.lastRequest !== requestId) {
      return respond(
        { error: "stale_state", player: playerSnapshot(saved) },
        409,
      );
    }
    return result(saved, saved.event);
  }

  return async (request) => {
    if (request.method === "OPTIONS")
      return new Response(null, { status: 204, headers: CORS });
    if (request.method !== "POST")
      return respond({ error: "method_invalid" }, 405);
    try {
      const body = await readBody(request);
      if (!body) return respond({ error: "request_invalid" }, 400);
      if (!isMatch(body.session, sessionPattern))
        return respond({ error: "session_invalid" }, 401);
      const sessionHash = await digest(body.session);
      if (body.operation === "register")
        return await register(body, sessionHash);
      if (body.operation === "recover") return await recover(body, sessionHash);
      if (body.operation === "ranking") {
        const ranking = await rpc("rf_ranking", { p_session: sessionHash });
        return ranking
          ? respond(ranking)
          : respond({ error: "session_invalid" }, 401);
      }
      if (body.operation !== "resume" && body.operation !== "act") {
        return respond({ error: "request_invalid" }, 400);
      }
      const player = await rpc("rf_player", { p_session: sessionHash });
      if (!player) return respond({ error: "session_invalid" }, 401);
      return body.operation === "resume"
        ? result(player)
        : await act(body, sessionHash, player);
    } catch {
      // Keep credentials and database details out of client responses and logs.
      return respond({ error: "server_unavailable" }, 503);
    }
  };
}
