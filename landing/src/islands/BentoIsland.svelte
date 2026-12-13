<script>
  import { onDestroy } from 'svelte';
  import {
    TOOL_REGISTRY,
    TOOLKIT_THEMES,
    toolkitColors,
    springLinear,
    rollValues,
    formatResult,
    matchKind,
    MATCH_LABELS,
  } from '../app-pure/index.js';
  import { playSfx } from './sfx.js';

  const TOOL_EMOJI = {
    timer: '⏱️', clock: '🕒', picker: '🎯', noticeboard: '📋', tournament: '🏆',
    'focus-bell': '🔔', dice: '🎲', scoreboard: '📊', thermometer: '🌡️',
    dday: '📅', vote: '🗳️', seating: '🪑', roster: '👥',
  };

  let tkThemeId = $state('sage');
  let tkDark = $state(false);
  let dockCollapsed = $state(false);
  let dockVertical = $state(false);
  let activeToolId = $state('timer');
  let soundOn = $state(true);

  const colors = $derived(toolkitColors(tkThemeId, tkDark));
  const springEase = springLinear({ bounce: 0.28, settle: 5.5 }, 28);

  // 1) 4종 타이머
  let timerMode = $state('digital'); // digital | analog | hourglass | stopwatch
  let timerTotal = $state(300);
  let timerSec = $state(300);
  let timerRunning = $state(false);
  let timerInterval = null;

  function setPreset(sec) {
    stopTimer();
    timerTotal = sec;
    timerSec = timerMode === 'stopwatch' ? 0 : sec;
    playSfx('ui-tap', soundOn, 0.22);
  }
  function stopTimer() {
    timerRunning = false;
    if (timerInterval) { clearInterval(timerInterval); timerInterval = null; }
  }
  function toggleTimer() {
    if (timerRunning) { stopTimer(); playSfx('ui-toggle-off', soundOn, 0.24); return; }
    if (timerMode !== 'stopwatch' && timerSec <= 0) timerSec = timerTotal;
    timerRunning = true;
    playSfx('ui-toggle-on', soundOn, 0.28);
    timerInterval = setInterval(() => {
      if (timerMode === 'stopwatch') {
        timerSec += 1;
      } else if (timerSec > 1) {
        timerSec -= 1;
      } else {
        timerSec = 0;
        stopTimer();
        playSfx('enter-chime', soundOn, 0.42);
      }
    }, 1000);
  }
  function fmtTime(s) {
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  }
  const timerRatio = $derived(timerMode === 'stopwatch' ? (timerSec % 60) / 60 : Math.max(0, Math.min(1, timerSec / Math.max(1, timerTotal))));

  // 2) 주사위 (앱 dice/engine.js 실제 로직)
  let diceCount = $state(3);
  let diceVals = $state([1, 6, 3]);
  let diceRolling = $state(false);
  const diceResult = $derived(formatResult(diceVals));
  const diceMatch = $derived(matchKind(diceVals));

  function rollDice() {
    diceRolling = true;
    playSfx('place-card', soundOn, 0.34);
    setTimeout(() => {
      diceVals = rollValues(diceCount);
      diceRolling = false;
      if (matchKind(diceVals)) playSfx('emote-cheer', soundOn, 0.36);
    }, 240);
  }

  // 주사위 눈 좌표 (3x3 그리드 인덱스)
  const PIP_MAP = {
    1: [4],
    2: [0, 8],
    3: [0, 4, 8],
    4: [0, 2, 6, 8],
    5: [0, 2, 4, 6, 8],
    6: [0, 2, 3, 5, 6, 8],
  };

  // 3) 학급 협동 온도계
  let thermoVal = $state(70);
  let thermoBurst = $state(false);
  function stepThermo(delta) {
    const next = Math.max(0, Math.min(100, thermoVal + delta));
    thermoVal = next;
    if (next === 100) {
      thermoBurst = true;
      playSfx('emote-cheer', soundOn, 0.4);
      setTimeout(() => { thermoBurst = false; }, 1800);
    } else {
      playSfx(delta > 0 ? 'bubble-pop-1' : 'ui-tap', soundOn, 0.28);
    }
  }

  // 4) 모둠 점수판
  let scores = $state([
    { id: 1, name: '1모둠', score: 12, bg: '#fce4ec', accent: '#c2185b' },
    { id: 2, name: '2모둠', score: 8, bg: '#fde9dc', accent: '#d84315' },
    { id: 3, name: '3모둠', score: 15, bg: '#fef3d4', accent: '#b45309' },
    { id: 4, name: '4모둠', score: 11, bg: '#e0f4e8', accent: '#1b6b45' },
  ]);
  const topScore = $derived(Math.max(...scores.map((s) => s.score)));
  function bumpScore(id, d) {
    scores = scores.map((s) => (s.id === id ? { ...s, score: Math.max(0, s.score + d) } : s));
    playSfx(d > 0 ? 'bubble-pop-1' : 'ui-tap', soundOn, 0.25);
  }
  function bumpAll() {
    scores = scores.map((s) => ({ ...s, score: s.score + 1 }));
    playSfx('enter-chime', soundOn, 0.34);
  }

  // 5) 집중벨 4종 + 실시간 KST 시계
  const BELLS = [
    { id: 'chime', label: '차임벨', sfx: 'enter-chime' },
    { id: 'clap', label: '박수 집중', sfx: 'emote-cheer' },
    { id: 'soft', label: '부드러운 종', sfx: 'zoom-in' },
    { id: 'pop', label: '톡톡 신호', sfx: 'bubble-pop-1' },
  ];
  let ringingBell = $state('');
  let nowText = $state('');
  function updateClock() {
    nowText = new Date().toLocaleTimeString('ko-KR', {
      timeZone: 'Asia/Seoul', hour12: true, hour: '2-digit', minute: '2-digit', second: '2-digit',
    });
  }
  updateClock();
  const clockTimer = setInterval(updateClock, 1000);

  function ringBell(b) {
    ringingBell = b.id;
    playSfx(b.sfx, soundOn, 0.42);
    setTimeout(() => { if (ringingBell === b.id) ringingBell = ''; }, 900);
  }

  // 6) 알림장 화이트보드 확대 (50~300%, 기본 200%) + NEIS 급식 알레르기
  let boardZoom = $state(200);
  let activeAllergy = $state(null);
  const MEAL_ITEMS = [
    { name: '친환경 찰현미밥', tags: [] },
    { name: '소고기 미역국', tags: [5, 6, 16] },
    { name: '춘천 닭갈비', tags: [5, 6, 13, 15] },
    { name: '아삭 오이무침', tags: [5, 6] },
    { name: '달콤한 포도', tags: [] },
  ];
  const ALLERGENS = [
    { id: 5, label: '5 대두' },
    { id: 6, label: '6 밀' },
    { id: 15, label: '15 닭고기' },
    { id: 16, label: '16 쇠고기' },
  ];

  onDestroy(() => {
    stopTimer();
    clearInterval(clockTimer);
  });

  const tkStyle = $derived(
    `--tk-bg:${colors.bg};--tk-panel:${colors.panel};--tk-soft:${colors.soft};--tk-line:${colors.line};` +
    `--tk-ink:${colors.ink};--tk-muted:${colors.muted};--tk-accent:${colors.accent};--tk-action:${colors.action};--tk-spring:${springEase};`,
  );
</script>

<div class="bento-shell" style={tkStyle}>
  <!-- 상단: 실제 13종 TOOL_REGISTRY 독 + 6종 TOOLKIT_THEMES 제어 바 -->
  <div class="dock-stage">
    <div class="dock-controls">
      <div class="tk-themes" role="group" aria-label="툴킷 6종 테마">
        {#each TOOLKIT_THEMES as th}
          <button
            type="button"
            class="tk-sw"
            class:is-on={tkThemeId === th.id}
            title={th.label}
            aria-label={`${th.label} 툴킷 테마`}
            onclick={() => { tkThemeId = th.id; playSfx('ui-tap', soundOn, 0.2); }}
          >
            <span style={`background:${th.swatch}`}></span>
            <small>{th.label}</small>
          </button>
        {/each}
      </div>
      <div class="dock-toggles">
        <button type="button" onclick={() => { tkDark = !tkDark; }}>{tkDark ? '라이트 모드' : '다크 모드'}</button>
        <button type="button" onclick={() => { dockVertical = !dockVertical; }}>{dockVertical ? '가로 독' : '세로 독'}</button>
        <button type="button" onclick={() => { dockCollapsed = !dockCollapsed; }}>{dockCollapsed ? '독 펼치기' : '독 접기'}</button>
        <button type="button" aria-pressed={soundOn} onclick={() => { soundOn = !soundOn; }}>{soundOn ? '효과음 ON' : '음소거'}</button>
      </div>
    </div>

    <div class="tk-dock" class:is-vertical={dockVertical} class:is-collapsed={dockCollapsed} aria-label="Tidy 툴킷 13가지 도구 독">
      <div class="dock-badge">
        <strong>Tidy 툴킷</strong>
        <span class="t-mono">{TOOL_REGISTRY.length}</span>
      </div>
      {#if !dockCollapsed}
        <div class="dock-items">
          {#each TOOL_REGISTRY as tool}
            <button
              type="button"
              class="dock-btn"
              class:is-on={activeToolId === tool.id}
              onclick={() => { activeToolId = tool.id; playSfx('ui-tap', soundOn, 0.2); }}
            >
              <span aria-hidden="true">{TOOL_EMOJI[tool.id] || '✨'}</span>
              <span>{tool.label}</span>
            </button>
          {/each}
        </div>
      {/if}
    </div>
  </div>

  <!-- 하단: 6종 Living Bento 인터랙티브 카드 -->
  <div class="bento-grid">
    <!-- 카드 1: 4종 타이머 -->
    <article class="b-card b-card--wide" class:is-focus={activeToolId === 'timer'}>
      <header class="b-head">
        <div>
          <span class="b-eyebrow">4종 수업 타이머</span>
          <h3>전광판 · 아날로그 · 모래시계 · 스톱워치</h3>
        </div>
        <div class="seg">
          {#each [['digital', '전광판'], ['analog', '아날로그'], ['hourglass', '모래시계'], ['stopwatch', '스톱워치']] as [id, lbl]}
            <button
              type="button"
              class:is-on={timerMode === id}
              onclick={() => {
                stopTimer();
                timerMode = id;
                timerSec = id === 'stopwatch' ? 0 : timerTotal;
                playSfx('ui-tap', soundOn, 0.2);
              }}
            >{lbl}</button>
          {/each}
        </div>
      </header>

      <div class="timer-body">
        {#if timerMode === 'digital' || timerMode === 'stopwatch'}
          <div class="chalkboard">
            <span class="chalk-lbl">{timerMode === 'stopwatch' ? '경과 시간' : '남은 시간'}</span>
            <strong class="chalk-num t-mono">{fmtTime(timerSec)}</strong>
            <div class="chalk-bar"><i style={`transform:scaleX(${timerRatio.toFixed(3)})`}></i></div>
          </div>
        {:else if timerMode === 'analog'}
          <div class="analog-wrap">
            <svg viewBox="0 0 120 120" width="128" height="128" aria-hidden="true">
              <circle cx="60" cy="60" r="52" fill="var(--tk-soft)" stroke="var(--tk-line)" stroke-width="4"/>
              <circle
                cx="60" cy="60" r="44" fill="none" stroke="var(--tk-action)" stroke-width="10"
                stroke-dasharray="276.46"
                stroke-dashoffset={(276.46 * (1 - timerRatio)).toFixed(1)}
                transform="rotate(-90 60 60)"
                stroke-linecap="round"
              />
            </svg>
            <strong class="analog-num t-mono">{fmtTime(timerSec)}</strong>
          </div>
        {:else}
          <div class="hourglass-wrap">
            <svg viewBox="0 0 84 116" width="84" height="116" aria-hidden="true">
              <path d="M14 10 H70 L46 58 L70 106 H14 L38 58 Z" fill="var(--tk-soft)" stroke="var(--tk-action)" stroke-width="3.5" stroke-linejoin="round"/>
              <rect x="18" y={14 + (1 - timerRatio) * 38} width="48" height={timerRatio * 38} fill="var(--tk-action)" opacity="0.82"/>
              <rect x="18" y={102 - (1 - timerRatio) * 40} width="48" height={(1 - timerRatio) * 40} fill="#d97706" opacity="0.86"/>
            </svg>
            <strong class="t-mono hg-num">{fmtTime(timerSec)}</strong>
          </div>
        {/if}

        <div class="timer-ctrls">
          <div class="preset-row">
            <button type="button" onclick={() => setPreset(60)}>1분</button>
            <button type="button" onclick={() => setPreset(180)}>3분</button>
            <button type="button" onclick={() => setPreset(300)}>5분</button>
            <button type="button" onclick={() => setPreset(600)}>10분</button>
          </div>
          <div class="run-row">
            <button type="button" class="btn-primary" onclick={toggleTimer}>{timerRunning ? '⏸ 일시정지' : '▶ 시작'}</button>
            <button type="button" class="btn-ghost" onclick={() => setPreset(timerTotal)}>↺ 다시</button>
          </div>
        </div>
      </div>
    </article>

    <!-- 카드 2: 파스텔 주사위 1~3개 -->
    <article class="b-card" class:is-focus={activeToolId === 'dice'}>
      <header class="b-head">
        <div>
          <span class="b-eyebrow">균등 확률 주사위</span>
          <h3>1~3개 합산 · 더블/트리플</h3>
        </div>
        <div class="seg">
          {#each [1, 2, 3] as n}
            <button
              type="button"
              class:is-on={diceCount === n}
              onclick={() => { diceCount = n; diceVals = rollValues(n); playSfx('ui-tap', soundOn, 0.2); }}
            >{n}개</button>
          {/each}
        </div>
      </header>

      <div class="dice-stage">
        <div class="dice-row" class:is-rolling={diceRolling}>
          {#each diceVals as face, i}
            <div class="die" class:die-0={i === 0} class:die-1={i === 1} class:die-2={i === 2} aria-label={`주사위 ${face}`}>
              {#each [0,1,2,3,4,5,6,7,8] as cell}
                <span class:pip={PIP_MAP[face]?.includes(cell)} class:heart={face === 1 && cell === 4}></span>
              {/each}
            </div>
          {/each}
        </div>
        <div class="dice-foot">
          <strong class="t-mono dice-eq">{diceResult.text}</strong>
          {#if diceMatch}
            <span class="dice-badge t-playful">{MATCH_LABELS[diceMatch]}</span>
          {/if}
          <button type="button" class="btn-primary" onclick={rollDice}>주사위 던지기</button>
        </div>
      </div>
    </article>

    <!-- 카드 3: 학급 협동 온도계 -->
    <article class="b-card" class:is-focus={activeToolId === 'thermometer'}>
      <header class="b-head">
        <div>
          <span class="b-eyebrow">칭찬 · 협동 목표</span>
          <h3>학급 온도계</h3>
        </div>
        <span class="t-mono thermo-read">{thermoVal}°</span>
      </header>
      <div class="thermo-body">
        <div class="thermo-tube">
          <div class="thermo-fill" style={`height:${thermoVal}%`}></div>
          <div class="thermo-bulb" aria-hidden="true">{thermoVal >= 100 ? '🥳' : thermoVal >= 60 ? '😊' : '🙂'}</div>
        </div>
        <div class="thermo-info">
          <p class="thermo-goal">{thermoVal >= 100 ? '🎉 100° 목표 달성! 도장 쾅!' : `목표 100°까지 ${100 - thermoVal}° 남았어요`}</p>
          {#if thermoBurst}
            <span class="stamp-pop t-playful">약속 지킴 ★</span>
          {/if}
          <div class="thermo-btns">
            <button type="button" class="btn-ghost" onclick={() => stepThermo(-10)}>-10°</button>
            <button type="button" class="btn-primary" onclick={() => stepThermo(10)}>+10° 올리기</button>
          </div>
        </div>
      </div>
    </article>

    <!-- 카드 4: 모둠 점수판 -->
    <article class="b-card" class:is-focus={activeToolId === 'scoreboard'}>
      <header class="b-head">
        <div>
          <span class="b-eyebrow">개인 · 모둠 · 커스텀 3종</span>
          <h3>모둠 점수판</h3>
        </div>
        <button type="button" class="btn-ghost btn-sm" onclick={bumpAll}>모두 +1</button>
      </header>
      <div class="score-grid">
        {#each scores as s (s.id)}
          <div class="score-tile" style={`background:${s.bg};--sc:${s.accent}`}>
            <div class="sc-top">
              <span>{s.name}</span>
              {#if s.score === topScore && s.score > 0}<span class="crown" title="현재 1위">👑</span>{/if}
            </div>
            <strong class="sc-num t-mono">{s.score}</strong>
            <div class="sc-btns">
              <button type="button" aria-label={`${s.name} 감점`} onclick={() => bumpScore(s.id, -1)}>-1</button>
              <button type="button" class="is-plus" aria-label={`${s.name} 가점`} onclick={() => bumpScore(s.id, 1)}>+1</button>
            </div>
          </div>
        {/each}
      </div>
    </article>

    <!-- 카드 5: 집중벨 4종 & 실시간 KST 시계 -->
    <article class="b-card" class:is-focus={activeToolId === 'focus-bell' || activeToolId === 'clock'}>
      <header class="b-head">
        <div>
          <span class="b-eyebrow">수업 전환 & 표준시</span>
          <h3>집중벨 4종 · KST 시계</h3>
        </div>
        <span class="kst-pill t-mono">{nowText}</span>
      </header>
      <div class="bell-grid">
        {#each BELLS as b}
          <button
            type="button"
            class="bell-btn"
            class:is-ring={ringingBell === b.id}
            onclick={() => ringBell(b)}
          >
            <span class="bell-wave" aria-hidden="true">🔔</span>
            <span>{b.label}</span>
          </button>
        {/each}
      </div>
    </article>

    <!-- 카드 6: 알림장 화이트보드 확대(50~300%) + NEIS 급식 알레르기 -->
    <article class="b-card b-card--wide" class:is-focus={activeToolId === 'noticeboard'}>
      <header class="b-head">
        <div>
          <span class="b-eyebrow">전자칠판 알림장 & NEIS 급식</span>
          <h3>글자 50~300% 확대 · 알레르기 강조</h3>
        </div>
        <div class="zoom-ctrls">
          <button type="button" onclick={() => { boardZoom = Math.max(50, boardZoom - 25); }}>-25%</button>
          <span class="t-mono">{boardZoom}%</span>
          <button type="button" onclick={() => { boardZoom = Math.min(300, boardZoom + 25); }}>+25%</button>
        </div>
      </header>
      <div class="notice-meal-split">
        <div class="notice-board">
          <div class="nb-inner" style={`font-size:${Math.round(11 + (boardZoom / 100) * 4.5)}px`}>
            <strong>오늘의 알림장</strong>
            <p>1. 독서록 2쪽 읽고 소감 나누기<br/>2. 내일 미술 준비물: 색연필, 가위, 풀</p>
          </div>
        </div>
        <div class="meal-mini">
          <div class="allergy-row">
            {#each ALLERGENS as al}
              <button
                type="button"
                class:is-on={activeAllergy === al.id}
                onclick={() => { activeAllergy = activeAllergy === al.id ? null : al.id; playSfx('ui-tap', soundOn, 0.2); }}
              >{al.label}</button>
            {/each}
          </div>
          <ul class="meal-list">
            {#each MEAL_ITEMS as m}
              <li class:is-alert={activeAllergy !== null && m.tags.includes(activeAllergy)}>
                <span>{m.name}</span>
                {#if m.tags.length}
                  <small class="t-mono">{m.tags.join('·')}</small>
                {/if}
              </li>
            {/each}
          </ul>
        </div>
      </div>
    </article>
  </div>
</div>

<style>
  .bento-shell { display: grid; gap: 20px; color: var(--tk-ink); }

  .dock-stage {
    background: var(--tk-bg);
    border: 1.5px solid var(--tk-line);
    border-radius: 22px;
    padding: 16px;
    display: grid; gap: 14px;
    transition: background 0.25s, border-color 0.25s;
  }
  .dock-controls { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 10px; }
  .tk-themes { display: flex; flex-wrap: wrap; gap: 6px; }
  .tk-sw {
    display: inline-flex; align-items: center; gap: 6px;
    padding: 5px 10px; border-radius: 999px;
    border: 1px solid var(--tk-line); background: var(--tk-panel); color: var(--tk-ink);
    font-size: 12px; cursor: pointer;
  }
  .tk-sw span { width: 12px; height: 12px; border-radius: 999px; }
  .tk-sw.is-on { border-color: var(--tk-action); box-shadow: 0 0 0 2px color-mix(in srgb, var(--tk-action) 25%, transparent); font-weight: 700; }
  .dock-toggles { display: flex; flex-wrap: wrap; gap: 6px; }
  .dock-toggles button {
    padding: 5px 10px; border-radius: 999px; border: 1px solid var(--tk-line);
    background: var(--tk-panel); color: var(--tk-ink); font-size: 12px; font-weight: 600; cursor: pointer;
  }

  .tk-dock {
    display: flex; align-items: center; gap: 10px;
    padding: 10px 12px; border-radius: 18px;
    background: var(--tk-panel); border: 1.5px solid var(--tk-line);
    box-shadow: 0 12px 28px rgba(0, 0, 0, 0.08);
    overflow-x: auto;
  }
  .tk-dock.is-vertical { flex-direction: column; align-items: flex-start; max-width: 240px; }
  .dock-badge {
    display: inline-flex; align-items: center; gap: 6px; flex-shrink: 0;
    padding: 6px 11px; border-radius: 12px; background: var(--tk-action); color: #fff; font-size: 12.5px;
  }
  .dock-items { display: flex; flex-wrap: wrap; gap: 6px; }
  .tk-dock.is-vertical .dock-items { flex-direction: column; width: 100%; }
  .dock-btn {
    display: inline-flex; align-items: center; gap: 5px;
    padding: 6px 10px; border-radius: 11px;
    border: 1px solid transparent; background: var(--tk-soft); color: var(--tk-ink);
    font-size: 12.5px; font-weight: 600; cursor: pointer; white-space: nowrap;
    transition: transform 0.2s var(--tk-spring), background 0.15s;
  }
  .dock-btn:hover { transform: translateY(-2px); border-color: var(--tk-line); }
  .dock-btn.is-on { background: var(--tk-action); color: #fff; }

  .bento-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 16px;
  }
  @media (max-width: 860px) {
    .bento-grid { grid-template-columns: 1fr; }
  }
  .b-card {
    background: var(--tk-panel);
    border: 1.5px solid var(--tk-line);
    border-radius: 22px;
    padding: 18px;
    display: grid; gap: 14px;
    box-shadow: 0 12px 30px rgba(0, 0, 0, 0.06);
    transition: border-color 0.2s, transform 0.25s var(--tk-spring);
  }
  .b-card.is-focus { border-color: var(--tk-action); box-shadow: 0 0 0 2px color-mix(in srgb, var(--tk-action) 20%, transparent), 0 16px 34px rgba(0, 0, 0, 0.1); }
  .b-card--wide { grid-column: span 2; }
  @media (max-width: 860px) { .b-card--wide { grid-column: span 1; } }

  .b-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; flex-wrap: wrap; }
  .b-eyebrow { display: block; font-size: 11px; font-weight: 700; color: var(--tk-accent); margin-bottom: 2px; }
  .b-head h3 { margin: 0; font-size: 16px; color: var(--tk-ink); }

  .seg { display: inline-flex; padding: 3px; border-radius: 999px; background: var(--tk-soft); gap: 2px; }
  .seg button {
    border: 0; background: transparent; color: var(--tk-muted); padding: 5px 10px;
    border-radius: 999px; font-size: 12px; font-weight: 600; cursor: pointer;
  }
  .seg button.is-on { background: var(--tk-action); color: #fff; }

  .btn-primary {
    padding: 8px 16px; border-radius: 12px; border: 0;
    background: var(--tk-action); color: #fff; font-size: 13px; font-weight: 700; cursor: pointer;
    transition: transform 0.18s var(--tk-spring);
  }
  .btn-primary:active { transform: scale(0.95); }
  .btn-ghost {
    padding: 8px 13px; border-radius: 12px; border: 1px solid var(--tk-line);
    background: var(--tk-soft); color: var(--tk-ink); font-size: 13px; font-weight: 600; cursor: pointer;
  }
  .btn-sm { padding: 5px 10px; font-size: 12px; }

  /* 타이머 */
  .timer-body { display: grid; grid-template-columns: 1.2fr 1fr; gap: 18px; align-items: center; }
  @media (max-width: 680px) { .timer-body { grid-template-columns: 1fr; } }
  .chalkboard {
    background: #1b513d; color: #f8fafc; border-radius: 18px; padding: 20px 22px;
    border: 3px solid #2d6c54; box-shadow: inset 0 2px 12px rgba(0, 0, 0, 0.28);
    text-align: center;
  }
  .chalk-lbl { display: block; font-size: 12px; color: #a7f3d0; margin-bottom: 4px; }
  .chalk-num { display: block; font-size: clamp(40px, 5vw, 56px); line-height: 1.05; letter-spacing: 0.04em; }
  .chalk-bar { height: 7px; border-radius: 999px; background: rgba(255,255,255,0.18); margin-top: 14px; overflow: hidden; }
  .chalk-bar i { display: block; height: 100%; background: #fbbf24; transform-origin: left center; transition: transform 0.3s linear; }
  .analog-wrap, .hourglass-wrap { display: flex; flex-direction: column; align-items: center; gap: 8px; }
  .analog-num, .hg-num { font-size: 26px; color: var(--tk-ink); }
  .timer-ctrls { display: grid; gap: 10px; }
  .preset-row { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; }
  .preset-row button {
    padding: 8px 6px; border-radius: 10px; border: 1px solid var(--tk-line);
    background: var(--tk-soft); color: var(--tk-ink); font-size: 12.5px; font-weight: 600; cursor: pointer;
  }
  .run-row { display: flex; gap: 8px; }
  .run-row .btn-primary { flex: 1; }

  /* 주사위 */
  .dice-stage { display: grid; gap: 14px; justify-items: center; }
  .dice-row { display: flex; gap: 14px; padding: 10px 0; transition: transform 0.24s var(--tk-spring); }
  .dice-row.is-rolling { transform: rotate(-10deg) scale(0.9); }
  .die {
    width: 66px; height: 66px; border-radius: 16px; padding: 10px;
    display: grid; grid-template-columns: repeat(3, 1fr); grid-template-rows: repeat(3, 1fr); place-items: center;
    box-shadow: inset 0 3px 6px rgba(255, 255, 255, 0.75), 0 8px 18px rgba(0, 0, 0, 0.12);
    border: 1.5px solid rgba(0, 0, 0, 0.08);
  }
  .die-0 { background: linear-gradient(145deg, #ffd1c7, #fba99d); }
  .die-1 { background: linear-gradient(145deg, #c6f7e2, #8ce5c4); }
  .die-2 { background: linear-gradient(145deg, #fff1b8, #fad775); }
  .die span { width: 10px; height: 10px; border-radius: 999px; }
  .die span.pip { background: #263238; }
  .die span.heart { background: #be123c; width: 14px; height: 14px; }
  .dice-foot { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; justify-content: center; }
  .dice-eq { font-size: 20px; color: var(--tk-ink); }
  .dice-badge { padding: 4px 10px; border-radius: 999px; background: #fef3c7; color: #b45309; font-size: 13px; }

  /* 온도계 */
  .thermo-read { font-size: 22px; font-weight: 800; color: var(--tk-action); }
  .thermo-body { display: flex; align-items: center; gap: 20px; }
  .thermo-tube {
    position: relative; width: 32px; height: 136px; border-radius: 999px;
    background: var(--tk-soft); border: 2px solid var(--tk-line);
    display: flex; align-items: flex-end; overflow: visible; flex-shrink: 0; margin-bottom: 14px;
  }
  .thermo-fill {
    width: 100%; border-radius: 999px;
    background: linear-gradient(180deg, #3b82f6, #2563eb);
    transition: height 0.55s var(--tk-spring);
  }
  .thermo-bulb {
    position: absolute; bottom: -16px; left: 50%; transform: translateX(-50%);
    width: 44px; height: 44px; border-radius: 999px;
    background: #3b82f6; display: grid; place-items: center; font-size: 22px;
    box-shadow: 0 6px 14px rgba(37, 99, 235, 0.35);
  }
  .thermo-info { flex: 1; display: grid; gap: 10px; }
  .thermo-goal { margin: 0; font-size: 13.5px; color: var(--tk-ink); font-weight: 600; }
  .stamp-pop {
    justify-self: start; padding: 4px 11px; border-radius: 10px;
    background: #fef3c7; color: #b45309; border: 2px solid #f59e0b; transform: rotate(-4deg);
  }
  .thermo-btns { display: flex; gap: 8px; }

  /* 점수판 */
  .score-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 10px; }
  .score-tile {
    padding: 12px; border-radius: 16px; color: #1e293b;
    display: grid; gap: 6px; border: 1px solid rgba(0, 0, 0, 0.06);
  }
  .sc-top { display: flex; justify-content: space-between; font-size: 12.5px; font-weight: 700; color: var(--sc); }
  .sc-num { font-size: 30px; line-height: 1; text-align: center; }
  .sc-btns { display: grid; grid-template-columns: 1fr 1.5fr; gap: 6px; }
  .sc-btns button {
    padding: 5px; border-radius: 9px; border: 0; background: rgba(255, 255, 255, 0.78);
    color: #1e293b; font-weight: 700; cursor: pointer;
  }
  .sc-btns button.is-plus { background: var(--sc); color: #fff; }

  /* 집중벨 */
  .kst-pill {
    font-size: 12.5px; padding: 4px 10px; border-radius: 999px;
    background: var(--tk-soft); color: var(--tk-action); font-weight: 700;
  }
  .bell-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px; }
  .bell-btn {
    display: flex; align-items: center; justify-content: center; gap: 7px;
    padding: 13px 10px; border-radius: 14px; border: 1px solid var(--tk-line);
    background: var(--tk-soft); color: var(--tk-ink); font-size: 13.5px; font-weight: 700; cursor: pointer;
    transition: transform 0.2s var(--tk-spring), background 0.15s;
  }
  .bell-btn.is-ring { background: var(--tk-action); color: #fff; transform: scale(1.04); }

  /* 알림장 & 급식 */
  .zoom-ctrls { display: inline-flex; align-items: center; gap: 6px; font-size: 12.5px; }
  .zoom-ctrls button {
    padding: 4px 9px; border-radius: 8px; border: 1px solid var(--tk-line);
    background: var(--tk-soft); color: var(--tk-ink); font-weight: 700; cursor: pointer;
  }
  .notice-meal-split { display: grid; grid-template-columns: 1.25fr 1fr; gap: 14px; }
  @media (max-width: 720px) { .notice-meal-split { grid-template-columns: 1fr; } }
  .notice-board {
    padding: 14px 16px; border-radius: 16px; background: var(--tk-bg); border: 1px solid var(--tk-line);
    min-height: 112px; display: flex; align-items: center;
  }
  .nb-inner strong { display: block; margin-bottom: 4px; color: var(--tk-action); }
  .nb-inner p { margin: 0; line-height: 1.5; }
  .meal-mini { display: grid; gap: 8px; }
  .allergy-row { display: flex; flex-wrap: wrap; gap: 5px; }
  .allergy-row button {
    padding: 3px 8px; border-radius: 999px; border: 1px solid var(--tk-line);
    background: var(--tk-soft); color: var(--tk-ink); font-size: 11.5px; font-weight: 600; cursor: pointer;
  }
  .allergy-row button.is-on { background: #dc2626; border-color: #b91c1c; color: #fff; }
  .meal-list { list-style: none; margin: 0; padding: 0; display: grid; gap: 5px; }
  .meal-list li {
    display: flex; justify-content: space-between; align-items: center;
    padding: 6px 10px; border-radius: 10px; background: var(--tk-bg); font-size: 13px;
  }
  .meal-list li.is-alert { background: #fee2e2; color: #991b1b; font-weight: 700; outline: 1.5px solid #ef4444; }
  .meal-list small { opacity: 0.7; font-size: 11px; }
</style>
