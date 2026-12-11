<script>
  // 메모 창이 "내용을 불러오는 중..."에서 오래 멈추거나, 본문을 그리다 오류가 났을 때 보여 주는 화면 (6.1.1)
  //
  // 왜 필요한가:
  //   메모 창은 제목줄이 없는 창(decorations: false)이라, 본문이 그려지지 않으면 닫기·다시 시도할 방법이 없었습니다.
  //   사용자는 "내용을 못 불러온다"는 화면만 보고 트레이에서 앱을 끄는 것 말고는 할 수 있는 일이 없었습니다.
  //   - mode="slow" : 불러오기가 오래 걸릴 때. 기다리는 동안에도 준비가 끝나면 저절로 본문으로 바뀝니다.
  //   - mode="error": 본문을 그리다 오류가 났을 때(<svelte:boundary>). 내용은 메모리·저장 파일에 그대로 있습니다.
  // 저장소를 직접 건드리지 않습니다. 다시 불러오기 전에는 기다리던 저장만 마저 기록합니다.
  import { getCurrentWindow } from "@tauri-apps/api/window";
  import { appState } from "../lib/appState.svelte.js";

  /** @type {{ mode: 'slow' | 'error', error?: unknown, onretry?: () => void }} */
  let { mode, error = null, onretry = undefined } = $props();

  let busy = $state(false);

  const message = $derived(
    error instanceof Error ? `${error.name}: ${error.message}` : error ? String(error) : "",
  );

  async function reloadWindow() {
    if (busy) return;
    busy = true;
    // 본문이 그려진 적이 있는 창(오류 화면)은 예약된 저장을 먼저 마칩니다. 불러오기 전 창은 저장할 것이 없습니다.
    if (appState.isReady && appState._hydrated) {
      try { await appState.flushPendingSaves(true); } catch (e) { console.warn(e); }
    }
    window.location.reload();
  }

  async function closeWindow() {
    if (busy) return;
    busy = true;
    try {
      await getCurrentWindow().close();
    } catch (e) {
      console.warn("창을 닫지 못했습니다:", e);
      busy = false;
    }
  }
</script>

<div
  class="rescue-root"
  class:dark={appState.isDarkMode}
  data-tauri-drag-region
>
  <div class="rescue-card" data-tauri-drag-region>
    {#if mode === "slow"}
      <strong data-tauri-drag-region>내용을 불러오는 데 시간이 걸리고 있어요</strong>
      <p data-tauri-drag-region>
        조금 더 기다리면 저절로 열립니다. 계속 이 화면이면 [다시 불러오기]를 눌러 주세요.
        저장된 내용은 지워지지 않습니다.
      </p>
    {:else}
      <strong data-tauri-drag-region>화면을 그리는 중에 문제가 생겼어요</strong>
      <p data-tauri-drag-region>
        할 일과 메모는 그대로 저장되어 있습니다. [다시 그리기]나 [다시 불러오기]를 눌러 주세요.
      </p>
      {#if message}
        <code class="rescue-error">{message}</code>
      {/if}
    {/if}
    <div class="rescue-actions">
      {#if mode === "error" && onretry}
        <button type="button" disabled={busy} onclick={() => onretry?.()}>다시 그리기</button>
      {/if}
      <button type="button" disabled={busy} onclick={reloadWindow}>다시 불러오기</button>
      <button type="button" class="ghost" disabled={busy} onclick={closeWindow}>창 닫기</button>
    </div>
  </div>
</div>

<style>
  .rescue-root {
    height: 100vh;
    width: 100vw;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 16px;
    box-sizing: border-box;
    background: #f4ebce;
    color: #78350f;
    border-radius: 8px;
    font-size: 12px;
  }
  .rescue-root.dark {
    background: #23272e;
    color: #e5e7eb;
  }
  .rescue-card {
    display: flex;
    flex-direction: column;
    gap: 8px;
    max-width: 320px;
    line-height: 1.5;
  }
  .rescue-card strong {
    font-size: 13px;
    font-weight: 800;
  }
  .rescue-card p {
    margin: 0;
    opacity: 0.85;
  }
  .rescue-error {
    display: block;
    max-height: 72px;
    overflow: auto;
    padding: 6px 8px;
    border-radius: 6px;
    background: rgba(0, 0, 0, 0.06);
    font-size: 10px;
    word-break: break-all;
    user-select: text;
  }
  .dark .rescue-error {
    background: rgba(255, 255, 255, 0.08);
  }
  .rescue-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-top: 4px;
  }
  .rescue-actions button {
    padding: 4px 12px;
    border-radius: 999px;
    border: 1px solid #d97706;
    background: #d97706;
    color: #ffffff;
    font-weight: 700;
    font-size: 11px;
    cursor: pointer;
  }
  .rescue-actions button.ghost {
    background: transparent;
    color: inherit;
    border-color: currentColor;
  }
  .rescue-actions button:disabled {
    opacity: 0.5;
    cursor: default;
  }
</style>
