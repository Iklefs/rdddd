import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { createRankingHandler } from "../supabase/functions/_shared/ranking-api.js";

const migration = new URL(
  "../supabase/migrations/20261130042120_rune_forge_rankings.sql",
  import.meta.url,
);

function randomHex(size) {
  return Array.from(crypto.getRandomValues(new Uint8Array(size)), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

test("ranked actions and admin-authorized recovery work with the actual database permissions", async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(
    "create role anon; create role authenticated; create role service_role bypassrls;",
  );
  await db.exec(await readFile(migration, "utf8"));

  async function asRole(role, callback) {
    await db.exec(`set role ${role}`);
    try {
      return await callback();
    } finally {
      await db.exec("reset role");
    }
  }

  const rpc = (name, values) =>
    asRole("service_role", async () => {
      const parameters = Object.keys(values).map(
        (key, index) => `${key} => $${index + 1}`,
      );
      const { rows } = await db.query(
        `select public.${name}(${parameters.join(",")}) as result`,
        Object.values(values),
      );
      return rows[0].result;
    });

  const handler = createRankingHandler(rpc, () => 0.01);
  async function send(body, status = 200) {
    const response = await handler(
      new Request("https://test.invalid", {
        method: "POST",
        body: JSON.stringify(body),
      }),
    );
    assert.equal(response.status, status);
    return response.json();
  }

  const session = randomHex(32);
  const proof = randomHex(16);
  const register = {
    operation: "register",
    nickname: "검증룬",
    session,
    proof,
  };
  const { player } = await send(register);
  assert.equal(player.nickname, "검증룬");
  assert.equal(player.state.currency, 2500);
  assert.equal((await send(register)).player.revision, 0);
  await send(
    { ...register, session: randomHex(32), proof: randomHex(16) },
    409,
  );
  await send({ operation: "resume", session: randomHex(32) }, 401);
  assert.deepEqual((await send({ operation: "ranking", session })).leaders, []);

  const action = {
    operation: "act",
    session,
    requestId: crypto.randomUUID(),
    revision: 0,
    action: { type: "enhance", runeId: 1, random: 0.99 },
    bestLevel: 20,
  };
  const upgraded = await send(action);
  assert.equal(upgraded.player.revision, 1);
  assert.equal(upgraded.player.bestLevel, 1);
  assert.equal(upgraded.player.state.currency, 2450);
  assert.deepEqual(await send(action), upgraded);
  const stale = await send({ ...action, requestId: crypto.randomUUID() }, 409);
  assert.equal(stale.player.revision, 1);

  const ranking = await send({ operation: "ranking", session });
  assert.deepEqual(ranking.leaders, [
    { rank: 1, nickname: "검증룬", bestLevel: 1 },
  ]);
  assert.deepEqual(ranking.player, {
    rank: 1,
    nickname: "검증룬",
    bestLevel: 1,
  });
  await asRole("anon", () =>
    assert.rejects(db.query("select public.rf_player($1)", [session]), {
      code: "42501",
    }),
  );
  await asRole("authenticated", () =>
    assert.rejects(
      db.query(
        "select public.rf_save($1, 1, gen_random_uuid(), '{}'::jsonb, 20, '{}'::jsonb)",
        [session],
      ),
      { code: "42501" },
    ),
  );

  async function issue(candidate) {
    const { rows } = await db.query(
      "select rune_forge_private.issue_recovery($1,$2) as activation",
      [player.nickname, candidate],
    );
    return rows[0].activation;
  }

  await asRole("service_role", () =>
    assert.rejects(issue(proof), { code: "42501" }),
  );
  assert.equal(await issue(randomHex(16)), null);
  const activation = await issue(proof);
  const restore = {
    operation: "recover",
    session: randomHex(32),
    proof: randomHex(16),
    activation,
  };
  assert.deepEqual((await send(restore)).player, upgraded.player);
  assert.deepEqual((await send(restore)).player, upgraded.player);
  await send({ ...restore, session: randomHex(32), proof: randomHex(16) }, 400);
  await send({ operation: "resume", session }, 401);
  assert.equal(await issue(proof), null);
  assert.deepEqual(
    (await send({ operation: "ranking", session: restore.session })).player,
    ranking.player,
  );

  const expired = await issue(restore.proof);
  await db.exec(
    "update rune_forge_private.players set activation_expires_at = now() - interval '1 minute'",
  );
  await send(
    {
      ...restore,
      session: randomHex(32),
      proof: randomHex(16),
      activation: expired,
    },
    400,
  );
});
