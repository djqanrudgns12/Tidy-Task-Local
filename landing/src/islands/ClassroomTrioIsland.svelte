<script>
  import { onDestroy } from 'svelte';
  import {
    countItems,
    rankRows,
    decide,
    percent,
    DONE_MS,
    HANDOFF_MS,
  } from '../app-pure/index.js';
  import { playSfx } from './sfx.js';

  // 가상 체험용 16명 학급 명단 (실제 학생 개인정보 없음)
  const SAMPLE_STUDENTS = [
    '김하늘', '이서준', '박지유', '최도윤',
    '정하린', '강시우', '윤서아', '장민준',
    '임채원', '한예준', '오지안', '서윤호',
    '신수아', '권민서', '황지호', '송유진',
  ];

  let activeTab = $state('picker'); // picker | vote | seating
  let soundOn = $state(true);

  // ── 무대 A: 한 명 뽑기 & 모둠원 뽑기 (모둠 열차 · 빙하 갈라지기 · 엘리베이터) ──
  let pickerMode = $state('group'); // single | group
  let groupStage = $state('train'); // train | glacier | elevator
  let groupCount = $state(4);
  let excluded = $state(new Set());
  let pickedSingle = $state(null);
  let singleHistory = $state([]);
  let clawMoving = $state(false);
  let groups = $state([[], [], [], []]);
  let groupRunning = $state(false);
  let groupTimer = null;

  const availableStudents = $derived(SAMPLE_STUDENTS.filter((s) => !excluded.has(s)));

  function toggleAbsent(name) {
    const next = new Set(excluded);
    if (next.has(name)) next.delete(name);
    else if (availableStudents.length > 4) next.add(name);
    excluded = next;
  }

  function runSinglePick() {
    const pool = availableStudents.filter((s) => !singleHistory.includes(s));
    const list = pool.length ? pool : availableStudents;
    if (!pool.length) singleHistory = [];
    clawMoving = true;
    playSfx('zoom-in', soundOn, 0.3);
    setTimeout(() => {
      const winner = list[Math.floor(Math.random() * list.length)];
      pickedSingle = winner;
      singleHistory = [...singleHistory, winner];
      clawMoving = false;
      playSfx('emote-cheer', soundOn, 0.35);
    }, 620);
  }

  function runGroupPick() {
    if (groupTimer) clearInterval(groupTimer);
    const shuffled = [...availableStudents].sort(() => Math.random() - 0.5);
    const buckets = Array.from({ length: groupCount }, () => []);
    groups = buckets.map((b) => [...b]);
    groupRunning = true;
    let i = 0;
    playSfx('enter-chime', soundOn, 0.32);
    groupTimer = setInterval(() => {
      if (i >= shuffled.length) {
        clearInterval(groupTimer);
        groupTimer = null;
        groupRunning = false;
        playSfx('emote-cheer', soundOn, 0.36);
        return;
      }
      const gIdx = i % groupCount;
      buckets[gIdx].push(shuffled[i]);
      groups = buckets.map((b) => [...b]);
      playSfx('bubble-pop-1', soundOn, 0.22);
      i++;
    }, 110);
  }

  // ── 무대 B: 학급 비밀 투표 (실제 앱 vote/tally + DONE_MS/HANDOFF_MS 계약) ──
  const CANDIDATES = [
    { id: 'c1', number: 1, name: '1번 김하늘', slogan: '아침 10분 보드게임 주간', color: '#f59e0b' },
    { id: 'c2', number: 2, name: '2번 이서준', slogan: '우리 반 식물 키우기 코너', color: '#10b981' },
    { id: 'c3', number: 3, name: '3번 박지유', slogan: '금요일 칭찬 우체통 운영', color: '#6366f1' },
    { id: 'c4', number: 4, name: '4번 최도윤', slogan: '체육 시간 미니 리그 개최', color: '#f43f5e' },
  ];

  // 초기 시드 표 6장 + 사용자가 직접 투표 추가 가능
  let ballots = $state([
    { id: 'b1', p: ['c1'], a: 0 },
    { id: 'b2', p: ['c3'], a: 0 },
    { id: 'b3', p: ['c2'], a: 0 },
    { id: 'b4', p: ['c3'], a: 0 },
    { id: 'b5', p: ['c1'], a: 0 },
    { id: 'b6', p: ['c4'], a: 0 },
  ]);
  let boothPhase = $state('open'); // open | done | next | tally
  let voteFocused = $state(false);
  let tallyUpTo = $state(0);
  let voteTimer1 = null;
  let voteTimer2 = null;
  let tallyTimer = null;

  const tallyData = $derived(() => {
    const { counts, abstain, participants } = countItems(CANDIDATES, ballots, boothPhase === 'tally' ? tallyUpTo : ballots.length);
    const rows = rankRows(CANDIDATES, counts);
    const decision = decide(rows, 1);
    const totalVotes = Object.values(counts).reduce((a, b) => a + b, 0);
    return { counts, abstain, participants, rows, decision, totalVotes };
  });

  function castSecretVote(digit) {
    if (boothPhase !== 'open') return;
    if (digit === 0) {
      ballots = [...ballots, { id: `b${Date.now()}`, p: [], a: 1 }];
    } else {
      const target = CANDIDATES.find((c) => c.number === digit);
      if (!target) return;
      ballots = [...ballots, { id: `b${Date.now()}`, p: [target.id], a: 0 }];
    }
    // 비밀 원칙: 누른 번호는 화면에 절대 표시하지 않고 즉시 봉인 → DONE_MS → HANDOFF_MS
    boothPhase = 'done';
    playSfx('enter-chime', soundOn, 0.34);
    clearTimeout(voteTimer1);
    clearTimeout(voteTimer2);
    voteTimer1 = setTimeout(() => {
      boothPhase = 'next';
      voteTimer2 = setTimeout(() => {
        if (boothPhase === 'next') boothPhase = 'open';
      }, HANDOFF_MS);
    }, DONE_MS);
  }

  function handleVoteKey(e) {
    if (!voteFocused || activeTab !== 'vote') return;
    if (e.key === 'Escape') {
      voteFocused = false;
      e.currentTarget?.blur?.();
      return;
    }
    if (boothPhase !== 'open') return;
    if (/^[0-4]$/.test(e.key)) {
      e.preventDefault();
      castSecretVote(Number(e.key));
    }
  }

  function startBroadcastTally() {
    clearInterval(tallyTimer);
    boothPhase = 'tally';
    tallyUpTo = 0;
    playSfx('zoom-in', soundOn, 0.3);
    tallyTimer = setInterval(() => {
      if (tallyUpTo >= ballots.length) {
        clearInterval(tallyTimer);
        tallyTimer = null;
        playSfx('emote-cheer', soundOn, 0.4);
        return;
      }
      tallyUpTo += 1;
      playSfx('place-card', soundOn, 0.22);
    }, 240);
  }

  // ── 무대 C: 스마트 자리 배치 ──
  let seatLayout = $state('pair'); // pair | solo | group
  let revealMode = $state('curtain'); // instant | curtain | step | group
  let countdownOn = $state(true);
  let frontFixed = $state(true);
  let seats = $state([...SAMPLE_STUDENTS]);
  let revealedSet = $state(new Set(SAMPLE_STUDENTS.map((_, i) => i)));
  let swapFirst = $state(null);
  let countdownNum = $state(0);
  let seatTimer = null;

  function shuffleSeats() {
    clearInterval(seatTimer);
    swapFirst = null;
    const pinned = frontFixed ? SAMPLE_STUDENTS.slice(0, 2) : [];
    const rest = (frontFixed ? SAMPLE_STUDENTS.slice(2) : [...SAMPLE_STUDENTS]).sort(() => Math.random() - 0.5);
    const nextSeats = [...pinned, ...rest];

    const runReveal = () => {
      seats = nextSeats;
      if (revealMode === 'instant') {
        revealedSet = new Set(nextSeats.map((_, i) => i));
        playSfx('emote-cheer', soundOn, 0.34);
      } else if (revealMode === 'curtain') {
        revealedSet = new Set();
        playSfx('place-card', soundOn, 0.28);
      } else {
        revealedSet = new Set();
        let idx = 0;
        seatTimer = setInterval(() => {
          if (idx >= nextSeats.length) {
            clearInterval(seatTimer);
            playSfx('emote-cheer', soundOn, 0.34);
            return;
          }
          const copy = new Set(revealedSet);
          copy.add(idx);
          revealedSet = copy;
          playSfx('bubble-pop-1', soundOn, 0.2);
          idx++;
        }, 90);
      }
    };

    if (countdownOn) {
      countdownNum = 3;
      playSfx('ui-tap', soundOn, 0.3);
      seatTimer = setInterval(() => {
        if (countdownNum > 1) {
          countdownNum -= 1;
          playSfx('ui-tap', soundOn, 0.3);
        } else {
          countdownNum = 0;
          clearInterval(seatTimer);
          runReveal();
        }
      }, 420);
    } else {
      runReveal();
    }
  }

  function clickSeat(idx) {
    if (!revealedSet.has(idx)) {
      const copy = new Set(revealedSet);
      copy.add(idx);
      revealedSet = copy;
      playSfx('bubble-pop-1', soundOn, 0.25);
      return;
    }
    if (swapFirst === null) {
      swapFirst = idx;
      playSfx('ui-tap', soundOn, 0.2);
    } else if (swapFirst === idx) {
      swapFirst = null;
    } else {
      const copy = [...seats];
      [copy[swapFirst], copy[idx]] = [copy[idx], copy[swapFirst]];
      seats = copy;
      swapFirst = null;
      playSfx('place-card', soundOn, 0.28);
    }
  }

  onDestroy(() => {
    clearInterval(groupTimer);
    clearTimeout(voteTimer1);
    clearTimeout(voteTimer2);
    clearInterval(tallyTimer);
    clearInterval(seatTimer);
  });
</script>

<div class="board-bezel">
  <!-- 전자칠판 CNC 상단 탭 바 -->
  <div class="board-top">
    <div class="board-tabs" role="tablist" aria-label="교실 핵심 3대 도구 라이브 체험">
      <button type="button" role="tab" aria-selected={activeTab === 'picker'} class:is-on={activeTab === 'picker'} onclick={() => { activeTab = 'picker'; playSfx('ui-tap', soundOn, 0.2); }}>
        🚂 뽑기 · 모둠 3무대
      </button>
      <button type="button" role="tab" aria-selected={activeTab === 'vote'} class:is-on={activeTab === 'vote'} onclick={() => { activeTab = 'vote'; playSfx('ui-tap', soundOn, 0.2); }}>
        🗳️ 학급 비밀 투표
      </button>
      <button type="button" role="tab" aria-selected={activeTab === 'seating'} class:is-on={activeTab === 'seating'} onclick={() => { activeTab = 'seating'; playSfx('ui-tap', soundOn, 0.2); }}>
        🪑 스마트 자리 배치
      </button>
    </div>
    <button type="button" class="board-sfx" aria-pressed={soundOn} onclick={() => { soundOn = !soundOn; }}>
      {soundOn ? '🔊 효과음 ON' : '🔇 음소거'}
    </button>
  </div>

  <!-- ══ 무대 A: 뽑기 & 모둠원 뽑기 ══ -->
  {#if activeTab === 'picker'}
    <div class="stage-pane">
      <div class="pane-bar">
        <div class="pill-group">
          <button type="button" class:is-on={pickerMode === 'group'} onclick={() => { pickerMode = 'group'; }}>모둠원 뽑기 (3무대)</button>
          <button type="button" class:is-on={pickerMode === 'single'} onclick={() => { pickerMode = 'single'; }}>한 명 뽑기 (인형 뽑기)</button>
        </div>
        {#if pickerMode === 'group'}
          <div class="pill-group">
            <button type="button" class:is-on={groupStage === 'train'} onclick={() => { groupStage = 'train'; }}>🚂 모둠 열차</button>
            <button type="button" class:is-on={groupStage === 'glacier'} onclick={() => { groupStage = 'glacier'; }}>🧊 빙하 갈라지기</button>
            <button type="button" class:is-on={groupStage === 'elevator'} onclick={() => { groupStage = 'elevator'; }}>🛎️ 엘리베이터</button>
          </div>
        {/if}
      </div>

      {#if pickerMode === 'group'}
        <div class="group-arena" data-stage={groupStage}>
          <div class="arena-visual">
            <div class="arena-badge t-playful">
              {groupStage === 'train' ? '햇살역 승강장 · 모둠 열차' : groupStage === 'glacier' ? '북극 눈꽃 빙하 · 정원 비례 분할' : '파스텔 부티크 로비 · 엘리베이터'}
            </div>
            <p class="arena-sub">참여 {availableStudents.length}명 → {groupCount}개 모둠 ({Math.ceil(availableStudents.length / groupCount)}명씩)</p>
            <div class="arena-ctrls">
              <div class="cnt-box">
                <button type="button" onclick={() => { groupCount = Math.max(2, groupCount - 1); }}>-</button>
                <span class="t-mono">{groupCount}모둠</span>
                <button type="button" onclick={() => { groupCount = Math.min(6, groupCount + 1); }}>+</button>
              </div>
              <button type="button" class="stage-cta" disabled={groupRunning} onclick={runGroupPick}>
                {groupRunning ? '배정 중…' : '모둠 뽑기 시작 →'}
              </button>
            </div>
          </div>

          <div class="group-slots">
            {#each Array.from({ length: groupCount }) as _, gi}
              <div class="g-card">
                <header>
                  <strong>{gi + 1}모둠</strong>
                  <span class="t-mono">{(groups[gi] || []).length}명</span>
                </header>
                <div class="g-members">
                  {#if (groups[gi] || []).length === 0}
                    <span class="g-empty">대기 중</span>
                  {:else}
                    {#each groups[gi] as name}
                      <span class="g-pill">{name}</span>
                    {/each}
                  {/if}
                </div>
              </div>
            {/each}
          </div>
        </div>
      {:else}
        <div class="single-arena">
          <div class="claw-machine" class:is-moving={clawMoving}>
            <div class="claw-arm" aria-hidden="true">🪝</div>
            <div class="claw-winner t-playful">
              {clawMoving ? '누가 뽑힐까…?' : pickedSingle ? `🎉 ${pickedSingle}` : '버튼을 눌러 발표자를 뽑아 보세요'}
            </div>
            <button type="button" class="stage-cta" disabled={clawMoving} onclick={runSinglePick}>
              {clawMoving ? '집게 내려가는 중…' : '한 명 뽑기!'}
            </button>
          </div>
          {#if singleHistory.length}
            <p class="history-line">이미 뽑힌 친구 ({singleHistory.length}/{availableStudents.length}): {singleHistory.join(', ')}</p>
          {/if}
        </div>
      {/if}

      <div class="roster-strip">
        <span class="roster-lbl">결석 제외 클릭:</span>
        {#each SAMPLE_STUDENTS.slice(0, 8) as s}
          <button type="button" class="r-chip" class:is-out={excluded.has(s)} onclick={() => toggleAbsent(s)}>{s}</button>
        {/each}
      </div>
    </div>

  <!-- ══ 무대 B: 학급 비밀 투표 ══ -->
  {:else if activeTab === 'vote'}
    <!-- svelte-ignore a11y_no_noninteractive_tabindex a11y_no_noninteractive_element_interactions -->
    <div
      class="stage-pane vote-stage"
      tabindex="0"
      role="region"
      aria-label="학급 비밀 투표 체험 무대 (포커스 상태에서 숫자키 1~4, 0 입력 가능)"
      onfocus={() => { voteFocused = true; }}
      onblur={() => { voteFocused = false; }}
      onkeydown={handleVoteKey}
    >
      <div class="pane-bar">
        <div class="vote-status">
          <span class="v-count t-mono">현재 봉인된 표: {ballots.length}표</span>
          <span class="v-focus" class:is-on={voteFocused}>
            {voteFocused ? '⌨ 숫자키 1~4 · 0(기권) 입력 활성 (Esc 해제)' : '무대를 클릭하면 키보드 숫자키로도 투표돼요'}
          </span>
        </div>
        <div class="pill-group">
          <button type="button" class:is-on={boothPhase !== 'tally'} onclick={() => { boothPhase = 'open'; }}>비밀 투표판</button>
          <button type="button" class="is-broadcast" class:is-on={boothPhase === 'tally'} onclick={startBroadcastTally}>📺 개표 시작!</button>
        </div>
      </div>

      {#if boothPhase !== 'tally'}
        <div class="booth-box">
          <div class="cand-grid">
            {#each CANDIDATES as c}
              <div class="cand-card" style={`--cc:${c.color}`}>
                <span class="cand-num t-mono">{c.number}</span>
                <div>
                  <strong>{c.name}</strong>
                  <small>{c.slogan}</small>
                </div>
              </div>
            {/each}
          </div>

          <div class="booth-screen" data-phase={boothPhase}>
            {#if boothPhase === 'open'}
              <p class="booth-lead t-playful">후보 번호(1~4)를 눌러 비밀 투표를 해 주세요</p>
              <div class="keypad">
                {#each [1, 2, 3, 4] as d}
                  <button type="button" class="key-btn" onclick={() => castSecretVote(d)}>{d}번</button>
                {/each}
                <button type="button" class="key-btn is-abs" onclick={() => castSecretVote(0)}>0 기권</button>
              </div>
              <small class="keypad-note">※ 클릭 숫자패드는 웹 체험판 전용입니다. 실제 앱은 뒤에서 볼 수 없도록 키보드 숫자키만 사용해요.</small>
            {:else if boothPhase === 'done'}
              <div class="seal-anim">
                <span class="seal-icon">📮</span>
                <strong class="t-playful">투표했어요!</strong>
                <small>누구에게 투표했는지 화면에 남기지 않고 바로 봉인해요</small>
              </div>
            {:else}
              <div class="seal-anim">
                <span class="seal-icon">👋</span>
                <strong class="t-playful">다음 친구 차례예요</strong>
                <small>잠시 뒤 새 투표판이 자동으로 열려요 (연타 방지)</small>
              </div>
            {/if}
          </div>
        </div>
      {:else}
        {@const res = tallyData()}
        <div class="tally-board">
          <div class="tally-head">
            <strong class="t-playful">📺 실시간 개표 방송 ({res.participants}/{ballots.length}표 개표)</strong>
            {#if res.participants === ballots.length && res.decision.winners.length}
              <span class="winner-pill t-playful">
                🏆 당선: {CANDIDATES.find((c) => c.id === res.decision.winners[0])?.name}
              </span>
            {/if}
          </div>
          <div class="tally-bars">
            {#each res.rows as row}
              {@const pct = percent(row.count, res.totalVotes)}
              <div class="t-row" class:is-win={res.participants === ballots.length && res.decision.winners.includes(row.item.id)}>
                <div class="t-label">
                  <span>{row.rank}위 · <strong>{row.item.name}</strong></span>
                  <span class="t-mono">{row.count}표 ({pct}%)</span>
                </div>
                <div class="t-track">
                  <div class="t-fill" style={`width:${pct}%;background:${row.item.color}`}></div>
                </div>
              </div>
            {/each}
          </div>
          {#if res.abstain > 0}
            <p class="abstain-note">기권 {res.abstain}표 포함 · 모든 투표 결과는 로컬 기기에만 저장됩니다.</p>
          {/if}
        </div>
      {/if}
    </div>

  <!-- ══ 무대 C: 스마트 자리 배치 ══ -->
  {:else}
    <div class="stage-pane">
      <div class="pane-bar">
        <div class="pill-group">
          <button type="button" class:is-on={seatLayout === 'pair'} onclick={() => { seatLayout = 'pair'; }}>둘씩(짝꿍)</button>
          <button type="button" class:is-on={seatLayout === 'solo'} onclick={() => { seatLayout = 'solo'; }}>혼자(시험)</button>
          <button type="button" class:is-on={seatLayout === 'group'} onclick={() => { seatLayout = 'group'; }}>모둠(4인)</button>
        </div>
        <div class="pill-group">
          <button type="button" class:is-on={revealMode === 'curtain'} onclick={() => { revealMode = 'curtain'; }}>가림막 공개</button>
          <button type="button" class:is-on={revealMode === 'step'} onclick={() => { revealMode = 'step'; }}>순차 공개</button>
          <button type="button" class:is-on={revealMode === 'instant'} onclick={() => { revealMode = 'instant'; }}>한 번에</button>
        </div>
      </div>

      <div class="seat-opts">
        <label><input type="checkbox" bind:checked={frontFixed}/> 1·2번 앞자리 고정</label>
        <label><input type="checkbox" bind:checked={countdownOn}/> 3·2·1 카운트다운</label>
        <button type="button" class="stage-cta" onclick={shuffleSeats}>🎲 새 자리 배치하기</button>
      </div>

      <div class="seat-room">
        <div class="blackboard-bar">칠판 (앞쪽)</div>
        {#if countdownNum > 0}
          <div class="cd-overlay t-playful">{countdownNum}</div>
        {/if}
        <div class="seat-grid" data-layout={seatLayout}>
          {#each seats as student, idx}
            {@const open = revealedSet.has(idx)}
            <button
              type="button"
              class="desk"
              class:is-hidden={!open}
              class:is-swap={swapFirst === idx}
              class:is-front={frontFixed && idx < 2}
              onclick={() => clickSeat(idx)}
            >
              <span class="desk-no t-mono">{idx + 1}</span>
              <strong>{open ? student : '클릭 공개'}</strong>
            </button>
          {/each}
        </div>
        <p class="seat-tip">배치 후에도 두 자리를 차례로 클릭하면 바로 자리를 맞바꿀 수 있어요.</p>
      </div>
    </div>
  {/if}
</div>

<style>
  .board-bezel {
    background: #101622;
    border: 2px solid rgba(255, 255, 255, 0.14);
    border-radius: 28px;
    padding: 18px;
    box-shadow: 0 30px 70px rgba(0, 0, 0, 0.48), inset 0 1px 0 rgba(255, 255, 255, 0.16);
    color: #f5f6fa;
    display: grid; gap: 16px;
  }
  .board-top { display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; }
  .board-tabs { display: flex; flex-wrap: wrap; gap: 8px; }
  .board-tabs button {
    padding: 9px 16px; border-radius: 999px;
    border: 1px solid rgba(255, 255, 255, 0.14); background: rgba(255, 255, 255, 0.05);
    color: rgba(245, 246, 250, 0.78); font-size: 13.5px; font-weight: 700; cursor: pointer;
    transition: transform 0.2s var(--ease-app-spring), background 0.15s;
  }
  .board-tabs button.is-on { background: #fbbf24; border-color: #fbbf24; color: #111827; }
  .board-sfx {
    padding: 7px 12px; border-radius: 999px;
    border: 1px solid rgba(255, 255, 255, 0.15); background: rgba(255, 255, 255, 0.06);
    color: #f5f6fa; font-size: 12px; font-weight: 600; cursor: pointer;
  }

  .stage-pane {
    background: #172030; border: 1px solid rgba(255, 255, 255, 0.1);
    border-radius: 20px; padding: 18px; display: grid; gap: 16px;
  }
  .stage-pane:focus-visible { outline: 2px solid #fbbf24; outline-offset: 2px; }
  .pane-bar { display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; }
  .pill-group { display: flex; flex-wrap: wrap; gap: 6px; }
  .pill-group button {
    padding: 6px 12px; border-radius: 999px; border: 1px solid rgba(255, 255, 255, 0.14);
    background: rgba(255, 255, 255, 0.05); color: rgba(245, 246, 250, 0.8);
    font-size: 12.5px; font-weight: 600; cursor: pointer;
  }
  .pill-group button.is-on { background: #34d399; border-color: #34d399; color: #052e16; }
  .pill-group button.is-broadcast { background: rgba(251, 191, 36, 0.16); border-color: rgba(251, 191, 36, 0.5); color: #fde68a; }
  .pill-group button.is-broadcast.is-on { background: #fbbf24; color: #111827; }

  .stage-cta {
    padding: 10px 20px; border-radius: 14px; border: 0;
    background: linear-gradient(135deg, #fbbf24, #d97706); color: #111827;
    font-size: 14px; font-weight: 800; cursor: pointer;
    box-shadow: 0 10px 24px rgba(217, 119, 6, 0.34);
    transition: transform 0.2s var(--ease-app-spring);
  }
  .stage-cta:hover:not(:disabled) { transform: translateY(-2px); }
  .stage-cta:disabled { opacity: 0.6; cursor: wait; }

  /* 모둠 뽑기 */
  .group-arena { display: grid; grid-template-columns: 1fr 1.35fr; gap: 16px; }
  @media (max-width: 820px) { .group-arena { grid-template-columns: 1fr; } }
  .arena-visual {
    padding: 22px 18px; border-radius: 18px;
    display: flex; flex-direction: column; justify-content: center; align-items: center; gap: 12px;
    text-align: center; min-height: 220px;
    background: linear-gradient(155deg, rgba(251, 191, 36, 0.18), rgba(52, 211, 153, 0.14));
    border: 1px solid rgba(255, 255, 255, 0.14);
  }
  .group-arena[data-stage='glacier'] .arena-visual { background: linear-gradient(155deg, rgba(56, 189, 248, 0.24), rgba(165, 243, 252, 0.1)); }
  .group-arena[data-stage='elevator'] .arena-visual { background: linear-gradient(155deg, rgba(244, 114, 182, 0.22), rgba(251, 191, 36, 0.14)); }
  .arena-badge {
    padding: 6px 14px; border-radius: 999px; background: rgba(15, 23, 42, 0.68);
    border: 1px solid rgba(255, 255, 255, 0.2); font-size: 14px; color: #fde68a;
  }
  .arena-sub { margin: 0; font-size: 13px; color: rgba(245, 246, 250, 0.78); }
  .arena-ctrls { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; justify-content: center; }
  .cnt-box {
    display: inline-flex; align-items: center; gap: 8px;
    padding: 5px 10px; border-radius: 12px; background: rgba(0, 0, 0, 0.35);
  }
  .cnt-box button {
    width: 26px; height: 26px; border-radius: 8px; border: 0;
    background: rgba(255, 255, 255, 0.14); color: #fff; font-weight: 700; cursor: pointer;
  }
  .group-slots { display: grid; grid-template-columns: repeat(2, 1fr); gap: 10px; }
  .g-card {
    background: rgba(255, 255, 255, 0.05); border: 1px solid rgba(255, 255, 255, 0.1);
    border-radius: 14px; padding: 12px; display: grid; gap: 8px; align-content: start;
  }
  .g-card header { display: flex; justify-content: space-between; font-size: 13px; color: #fde68a; }
  .g-members { display: flex; flex-wrap: wrap; gap: 5px; }
  .g-pill {
    padding: 4px 9px; border-radius: 999px; background: rgba(52, 211, 153, 0.18);
    border: 1px solid rgba(52, 211, 153, 0.35); color: #ecfdf5; font-size: 12.5px; font-weight: 600;
  }
  .g-empty { font-size: 12px; color: rgba(255, 255, 255, 0.38); }

  .single-arena { display: grid; gap: 12px; justify-items: center; padding: 16px; }
  .claw-machine {
    width: 100%; max-width: 520px; padding: 26px 20px; border-radius: 20px;
    background: radial-gradient(circle at top, rgba(251, 191, 36, 0.2), rgba(15, 23, 42, 0.8));
    border: 1px solid rgba(255, 255, 255, 0.15); text-align: center;
    display: grid; gap: 14px; justify-items: center;
  }
  .claw-arm { font-size: 38px; transition: transform 0.45s var(--ease-app-spring); }
  .claw-machine.is-moving .claw-arm { transform: translateY(18px) rotate(12deg); }
  .claw-winner { font-size: 26px; color: #fef3c7; }
  .history-line { margin: 0; font-size: 12.5px; color: rgba(245, 246, 250, 0.65); }

  .roster-strip { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; padding-top: 8px; border-top: 1px solid rgba(255, 255, 255, 0.08); }
  .roster-lbl { font-size: 12px; color: rgba(245, 246, 250, 0.6); }
  .r-chip {
    padding: 3px 9px; border-radius: 999px; border: 1px solid rgba(255, 255, 255, 0.15);
    background: rgba(255, 255, 255, 0.06); color: #f5f6fa; font-size: 12px; cursor: pointer;
  }
  .r-chip.is-out { opacity: 0.4; text-decoration: line-through; background: rgba(239, 68, 68, 0.2); }

  /* 투표 */
  .vote-status { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
  .v-count { padding: 4px 10px; border-radius: 999px; background: rgba(255, 255, 255, 0.1); font-size: 12.5px; font-weight: 700; }
  .v-focus { font-size: 12px; color: rgba(245, 246, 250, 0.6); }
  .v-focus.is-on { color: #6ee7b7; font-weight: 600; }

  .booth-box { display: grid; gap: 14px; }
  .cand-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 10px; }
  @media (max-width: 640px) { .cand-grid { grid-template-columns: 1fr; } }
  .cand-card {
    display: flex; align-items: center; gap: 12px; padding: 12px; border-radius: 14px;
    background: rgba(255, 255, 255, 0.05); border: 1px solid rgba(255, 255, 255, 0.1);
  }
  .cand-num {
    width: 34px; height: 34px; border-radius: 10px; background: var(--cc); color: #111827;
    display: grid; place-items: center; font-size: 17px; font-weight: 800; flex-shrink: 0;
  }
  .cand-card strong { display: block; font-size: 14px; }
  .cand-card small { font-size: 12px; color: rgba(245, 246, 250, 0.65); }

  .booth-screen {
    padding: 20px; border-radius: 18px; text-align: center;
    background: rgba(9, 12, 18, 0.68); border: 1px solid rgba(255, 255, 255, 0.12);
    display: grid; gap: 12px; justify-items: center; min-height: 158px; align-content: center;
  }
  .booth-lead { margin: 0; font-size: 18px; color: #fde68a; }
  .keypad { display: flex; flex-wrap: wrap; gap: 8px; justify-content: center; }
  .key-btn {
    padding: 10px 18px; border-radius: 12px; border: 1px solid rgba(255, 255, 255, 0.2);
    background: rgba(255, 255, 255, 0.1); color: #fff; font-size: 15px; font-weight: 700; cursor: pointer;
    transition: transform 0.15s var(--ease-app-spring), background 0.15s;
  }
  .key-btn:hover { background: #fbbf24; color: #111827; transform: translateY(-2px); }
  .key-btn.is-abs { background: rgba(255, 255, 255, 0.04); color: rgba(255, 255, 255, 0.72); }
  .keypad-note { font-size: 11.5px; color: rgba(245, 246, 250, 0.56); }
  .seal-anim { display: grid; gap: 6px; justify-items: center; }
  .seal-icon { font-size: 36px; }
  .seal-anim strong { font-size: 22px; color: #6ee7b7; }
  .seal-anim small { font-size: 12.5px; color: rgba(245, 246, 250, 0.72); }

  .tally-board { display: grid; gap: 14px; }
  .tally-head { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px; }
  .winner-pill { padding: 5px 13px; border-radius: 999px; background: #fbbf24; color: #111827; font-size: 14px; }
  .tally-bars { display: grid; gap: 10px; }
  .t-row { padding: 10px 12px; border-radius: 12px; background: rgba(255, 255, 255, 0.04); display: grid; gap: 6px; }
  .t-row.is-win { background: rgba(251, 191, 36, 0.14); outline: 1.5px solid #fbbf24; }
  .t-label { display: flex; justify-content: space-between; font-size: 13.5px; }
  .t-track { height: 12px; border-radius: 999px; background: rgba(255, 255, 255, 0.1); overflow: hidden; }
  .t-fill { height: 100%; border-radius: 999px; transition: width 0.35s var(--ease-out); }
  .abstain-note { margin: 0; font-size: 12px; color: rgba(245, 246, 250, 0.6); }

  /* 자리 배치 */
  .seat-opts { display: flex; flex-wrap: wrap; align-items: center; gap: 14px; font-size: 13px; }
  .seat-opts label { display: inline-flex; align-items: center; gap: 6px; cursor: pointer; }
  .seat-opts .stage-cta { margin-left: auto; }
  .seat-room { position: relative; display: grid; gap: 12px; }
  .blackboard-bar {
    text-align: center; padding: 7px; border-radius: 10px;
    background: #14532d; border: 1.5px solid #22c55e; color: #dcfce7; font-size: 12.5px; font-weight: 700;
  }
  .cd-overlay {
    position: absolute; inset: 0; z-index: 5; display: grid; place-items: center;
    background: rgba(9, 12, 18, 0.72); border-radius: 16px; font-size: 76px; color: #fbbf24;
  }
  .seat-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; }
  .seat-grid[data-layout='pair'] { gap: 10px 18px; }
  .seat-grid[data-layout='group'] { gap: 14px; }
  @media (max-width: 560px) { .seat-grid { grid-template-columns: repeat(2, 1fr); } }
  .desk {
    padding: 12px 8px; border-radius: 12px; border: 1.5px solid rgba(255, 255, 255, 0.14);
    background: rgba(255, 255, 255, 0.06); color: #f5f6fa; cursor: pointer;
    display: flex; flex-direction: column; align-items: center; gap: 3px;
    transition: transform 0.18s var(--ease-app-spring), border-color 0.15s;
  }
  .desk:hover { transform: translateY(-2px); border-color: #fbbf24; }
  .desk.is-hidden { background: rgba(251, 191, 36, 0.14); border-style: dashed; color: #fde68a; }
  .desk.is-swap { background: #34d399; color: #052e16; border-color: #6ee7b7; }
  .desk.is-front { border-color: rgba(165, 180, 252, 0.65); }
  .desk-no { font-size: 10.5px; opacity: 0.6; }
  .desk strong { font-size: 13.5px; }
  .seat-tip { margin: 0; font-size: 12px; color: rgba(245, 246, 250, 0.62); text-align: center; }
</style>
