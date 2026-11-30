import { createEffect, createSignal, For, Show } from "solid-js";
import { PanelHeading } from "./Layout.jsx";

export function PlayerLobby(props) {
  let nickname;
  let activation;
  let retry;
  createEffect(() => {
    if (props.phase === "forms") nickname?.focus();
    if (props.phase === "retry") retry?.focus();
  });

  return (
    <main id="playerLobby" hidden={props.hidden}>
      <section class="panel lobby-panel" aria-labelledby="lobbyTitle">
        <PanelHeading id="lobbyTitle">룬의 연대기 시작하기</PanelHeading>
        <div class="lobby-body">
          <p id="lobbyStatus" class="lobby-status" role="status">
            {props.status}
          </p>
          <button
            type="button"
            id="sessionRetry"
            ref={retry}
            hidden={props.phase !== "retry"}
            onClick={props.onRetry}
          >
            다시 연결
          </button>
          <div
            id="lobbyForms"
            hidden={props.phase !== "forms"}
            inert={props.pending}
          >
            <form
              id="nicknameForm"
              class="player-form"
              onSubmit={async (event) => {
                event.preventDefault();
                if (
                  await props.onEnroll(
                    "register",
                    nickname.value.trim().normalize("NFKC"),
                  )
                )
                  nickname.value = "";
              }}
            >
              <label for="nickname">닉네임</label>
              <input
                ref={nickname}
                id="nickname"
                name="nickname"
                autocomplete="nickname"
                required
                maxlength="20"
                aria-describedby="nicknameHint"
              />
              <p id="nicknameHint">
                게임과 순위에 표시됩니다. 한글, 영문, 숫자, 밑줄, 하이픈을
                사용해 2~20자로 입력하세요.
              </p>
              <button class="primary" type="submit" disabled={props.pending}>
                게임 시작
              </button>
            </form>
            <details class="player-recovery">
              <summary>기존 게임 복구</summary>
              <form
                id="activationForm"
                class="player-form"
                onSubmit={async (event) => {
                  event.preventDefault();
                  if (
                    await props.onEnroll(
                      "recover",
                      activation.value.trim().toLowerCase(),
                    )
                  )
                    activation.value = "";
                }}
              >
                <p id="activationHint">
                  관리자에게 닉네임과 따로 저장해 둔 복구 확인 코드를
                  전달하세요. 관리자가 발급한 승인 코드를 여기에 입력하면 기존
                  게임이 이어집니다.
                </p>
                <label for="activation">복구 승인 코드</label>
                <input
                  ref={activation}
                  id="activation"
                  name="activation"
                  autocomplete="off"
                  autocapitalize="none"
                  spellcheck="false"
                  required
                  maxlength="64"
                  aria-describedby="activationHint"
                />
                <button type="submit" disabled={props.pending}>
                  기록 복구
                </button>
              </form>
            </details>
          </div>
        </div>
      </section>
    </main>
  );
}

export function ProofDialog(props) {
  const [copyStatus, setCopyStatus] = createSignal("");
  let dialog;

  createEffect(() => {
    if (!props.code) return;
    setCopyStatus("");
    if (!dialog.open) dialog.showModal();
  });

  async function copy() {
    try {
      await navigator.clipboard.writeText(props.code);
      setCopyStatus("확인 코드를 복사했습니다.");
    } catch {
      setCopyStatus("위 확인 코드를 선택해 복사해 주세요.");
    }
  }

  return (
    <dialog
      ref={dialog}
      class="panel proof-dialog"
      id="proofDialog"
      aria-labelledby="proofTitle"
      onClose={props.onClose}
    >
      <h2 id="proofTitle">복구 확인 코드를 저장하세요</h2>
      <p>
        쿠키가 삭제되면 이 코드가 본인 확인에 필요합니다. 안전한 곳에 보관하고
        복구를 요청할 때만 관리자에게 전달하세요.
      </p>
      <output id="proofCode" class="proof-code" aria-label="복구 확인 코드">
        {props.code}
      </output>
      <p id="copyProofStatus" role="status">
        {copyStatus()}
      </p>
      <form method="dialog" class="proof-actions">
        <button type="button" id="copyProof" onClick={copy}>
          코드 복사
        </button>
        <button class="primary" type="submit">
          확인
        </button>
      </form>
    </dialog>
  );
}

export function RankView(props) {
  return (
    <section
      id="rankingView"
      class="view"
      aria-labelledby="rankingTitle"
      hidden={props.hidden}
    >
      <div class="panel ranking-panel">
        <PanelHeading id="rankingTitle" focusable>
          단조 순위
        </PanelHeading>
        <div class="ranking-body">
          <p>
            단조에서 직접 달성한 최고 강화 단계로 집계합니다. 같은 단계는 먼저
            달성한 플레이어가 앞섭니다.
          </p>
          <div class="ranking-actions">
            <strong id="ownRanking">
              <Show when={props.result?.player} keyed>
                {(player) =>
                  player.rank
                    ? `내 순위 ${player.rank.toLocaleString("ko-KR")}위 · +${player.bestLevel}강`
                    : "단조에 성공하면 순위에 등록됩니다."
                }
              </Show>
            </strong>
            <button
              id="rankingRetry"
              class="small"
              type="button"
              disabled={props.pending}
              onClick={props.onRefresh}
            >
              새로고침
            </button>
          </div>
          <p id="rankingStatus" role="status">
            {props.status}
          </p>
          <table
            id="rankingTable"
            hidden={!props.result?.leaders.length}
            aria-label="상위 50명 단조 순위"
          >
            <thead>
              <tr>
                <th scope="col">순위</th>
                <th scope="col">닉네임</th>
                <th scope="col">최고 강화</th>
              </tr>
            </thead>
            <tbody id="rankingRows">
              <For each={props.result?.leaders}>
                {(leader) => (
                  <tr>
                    <td>{leader.rank}</td>
                    <td>{leader.nickname}</td>
                    <td>+{leader.bestLevel}강</td>
                  </tr>
                )}
              </For>
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
