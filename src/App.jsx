import { batch, createSignal, onCleanup, onMount, Show } from "solid-js";
import {
  applyGameAction,
  recoverStalledGame,
} from "../supabase/functions/_shared/actions.js";
import { currentRune } from "./game.js";
import { createPlayerClient, onlineError } from "./online.js";
import { loadGame, saveGame } from "./storage.js";
import { onlineEnabled } from "./supabase-config.js";
import { Header, Navigation } from "./components/Layout.jsx";
import { bookNames, ForgeView } from "./components/Forge.jsx";
import { ExhibitView, ShopView } from "./components/Collections.jsx";
import { PlayerLobby, ProofDialog, RankView } from "./components/Player.jsx";

const unarmed = { protect: false, luck: false };

export default function App() {
  const client = onlineEnabled ? createPlayerClient() : null;
  const [player, setPlayer] = createSignal(null);
  const [active, setActive] = createSignal("forgeView");
  const [armed, setArmed] = createSignal(unarmed);
  const [pending, setPending] = createSignal(false);
  const [phase, setPhase] = createSignal("loading");
  const [lobbyStatus, setLobbyStatus] = createSignal("");
  const [enrolling, setEnrolling] = createSignal(false);
  const [proof, setProof] = createSignal("");
  const [toast, setToast] = createSignal("");
  const [toastVisible, setToastVisible] = createSignal(false);
  const [effect, setEffect] = createSignal(null);
  const [ranking, setRanking] = createSignal(null);
  const [rankingStatus, setRankingStatus] = createSignal("");
  const [rankingPending, setRankingPending] = createSignal(false);

  let toastTimer;
  let effectTimer;
  let rankingRequest = 0;
  const game = () => player()?.state;

  function announce(message) {
    clearTimeout(toastTimer);
    setToast(message);
    setToastVisible(true);
    toastTimer = setTimeout(() => setToastVisible(false), 2400);
  }

  function playEffect(result, previous) {
    clearTimeout(effectTimer);
    setEffect(
      result
        ? {
            ...result,
            previous,
            motion: !matchMedia("(prefers-reduced-motion: reduce)").matches,
          }
        : null,
    );
    if (result) effectTimer = setTimeout(() => setEffect(null), 1300);
  }

  function enter(snapshot) {
    batch(() => {
      setActive("forgeView");
      setArmed(unarmed);
      setPlayer(snapshot);
      setRanking(null);
      playEffect(null);
    });
  }

  function expire(error) {
    rankingRequest++;
    clearTimeout(toastTimer);
    batch(() => {
      setPlayer(null);
      setRanking(null);
      setRankingPending(false);
      setProof("");
      setToastVisible(false);
      setPhase("forms");
      setLobbyStatus(onlineError(error));
      playEffect(null);
    });
  }

  async function start() {
    if (window.top !== window.self) {
      setPhase("blocked");
      setLobbyStatus(
        "플레이하려면 룬의 연대기 페이지를 새 탭에서 직접 열어 주세요.",
      );
      return;
    }
    if (!client.hasSession()) {
      setLobbyStatus("");
      setPhase("forms");
      return;
    }
    setPhase("loading");
    setLobbyStatus("플레이어 기록을 확인하는 중입니다.");
    try {
      enter((await client.resume()).player);
    } catch (error) {
      if (error.code === "session_invalid") expire(error);
      else {
        setLobbyStatus(onlineError(error));
        setPhase("retry");
      }
    }
  }

  async function enroll(operation, value) {
    if (enrolling()) return false;
    setEnrolling(true);
    setLobbyStatus(
      operation === "register"
        ? "플레이어를 등록하는 중입니다."
        : "게임 기록을 복구하는 중입니다.",
    );
    try {
      const result = await client.enroll(operation, value);
      enter(result.player);
      setProof(result.proof);
      return true;
    } catch (error) {
      setLobbyStatus(onlineError(error));
      return false;
    } finally {
      setEnrolling(false);
    }
  }

  async function refreshRanking() {
    const requestId = ++rankingRequest;
    batch(() => {
      setRankingPending(true);
      setRankingStatus("순위를 불러오는 중입니다.");
      setRanking(null);
    });
    try {
      const result = await client.ranking();
      if (requestId !== rankingRequest) return;
      setRanking(result);
      setRankingStatus(
        result.leaders.length ? "" : "아직 순위에 등록된 플레이어가 없습니다.",
      );
    } catch (error) {
      if (requestId !== rankingRequest) return;
      if (error.code === "session_invalid") expire(error);
      else setRankingStatus(onlineError(error));
    } finally {
      if (requestId === rankingRequest) setRankingPending(false);
    }
  }

  async function runAction(action) {
    const snapshot = player();
    if (pending() || !snapshot) return false;
    const before = currentRune(snapshot.state);
    setPending(true);
    try {
      let updated;
      let event;
      if (client) {
        const response = await client.act(action, snapshot.revision);
        updated = response.player;
        event = response.event;
      } else {
        const state = structuredClone(snapshot.state);
        event = applyGameAction(state, action);
        if (!event) return false;
        saveGame(state);
        updated = { state };
      }
      // A response from an expired session cannot replace a newly restored player.
      if (player() !== snapshot) return false;
      batch(() => {
        if (before.id !== updated.state.selected || action.type === "enhance") {
          setArmed(unarmed);
          playEffect(event.effect, before);
        }
        setPlayer(updated);
      });
      if (event.message) announce(event.message);
      if (client && active() === "rankingView") refreshRanking();
      return true;
    } catch (error) {
      if (!client) throw error;
      if (player() !== snapshot) return false;
      if (error.player) {
        setPlayer(error.player);
        setArmed(unarmed);
        playEffect(null);
      }
      if (error.code === "session_invalid") expire(error);
      else announce(onlineError(error));
      return false;
    } finally {
      setPending(false);
    }
  }

  function toggleBook(key) {
    if (pending()) return;
    const enabled = !armed()[key];
    setArmed((previous) => ({ ...previous, [key]: enabled }));
    announce(
      enabled ? `${bookNames[key]} 적용됨` : `${bookNames[key]} 적용 해제`,
    );
  }

  function selectView(view) {
    if (active() === view.id) return;
    setActive(view.id);
    document.getElementById(view.title)?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
    if (view.id === "rankingView") refreshRanking();
  }

  onMount(() => {
    if (client) {
      start();
    } else {
      const state = loadGame();
      const recovery = recoverStalledGame(state);
      if (recovery) saveGame(state);
      enter({ state });
      if (recovery) announce(recovery);
    }
  });

  onCleanup(() => {
    rankingRequest++;
    clearTimeout(effectTimer);
    clearTimeout(toastTimer);
  });

  return (
    <>
      <Header game={game()} nickname={player()?.nickname} />
      <Show when={client}>
        <PlayerLobby
          hidden={!!game()}
          phase={phase()}
          status={lobbyStatus()}
          pending={enrolling()}
          onRetry={start}
          onEnroll={enroll}
        />
      </Show>
      <main id="game" tabindex="-1" hidden={!game()}>
        <p id="gameSync" class="game-sync" role="status">
          {client && pending() ? "기록 저장 중" : ""}
        </p>
        <Show when={game()}>
          {(state) => (
            <>
              <ForgeView
                game={state()}
                hidden={active() !== "forgeView"}
                pending={pending()}
                armed={armed()}
                effect={effect()}
                onAction={runAction}
                onToggleBook={toggleBook}
              />
              <ShopView
                game={state()}
                hidden={active() !== "shopView"}
                pending={pending()}
                onAction={runAction}
              />
              <ExhibitView
                game={state()}
                hidden={active() !== "exhibitView"}
                pending={pending()}
                onAction={runAction}
              />
              <Show when={client}>
                <RankView
                  hidden={active() !== "rankingView"}
                  result={ranking()}
                  status={rankingStatus()}
                  pending={rankingPending()}
                  onRefresh={refreshRanking}
                />
              </Show>
            </>
          )}
        </Show>
        <footer>ANCIENT RUNES · 강화는 운명, 전시는 영원</footer>
      </main>
      <Show when={game()}>
        <Navigation online={!!client} active={active()} onSelect={selectView} />
      </Show>
      <Show when={client}>
        <ProofDialog
          code={proof()}
          onClose={() => {
            setProof("");
            document
              .getElementById("forgeTitle")
              ?.focus({ preventScroll: true });
          }}
        />
      </Show>
      <div
        class="toast"
        classList={{ show: toastVisible() }}
        id="toast"
        role="status"
        aria-live="polite"
        aria-atomic="true"
      >
        {toast()}
      </div>
    </>
  );
}
