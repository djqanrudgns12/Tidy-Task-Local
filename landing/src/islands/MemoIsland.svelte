<script>
  import { onDestroy } from 'svelte';
  import {
    classifyDeadlineKind,
    resolveDeadlinePaletteSet,
    splitShortDateParts,
    createUndoToastModel,
    describeToast,
    moveTodoOrder,
    resolveArchiveMenuPalette,
    ARCHIVE_BUDDY_COLORS,
    DDAY_ICONS,
    DDAY_ICON_META,
    todayDateKey,
    calendarDiffDays,
    formatDotDate,
    computeDdayCounter,
    resolveToneColor,
  } from '../app-pure/index.js';
  import { playSfx } from './sfx.js';

  // 오늘 기준 상대 날짜 키 생성 (항상 5단계 마감일 뱃지가 선명하게 보이도록)
  function addDays(offset) {
    const d = new Date();
    d.setDate(d.getDate() + offset);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function shortDateLabel(dateKey) {
    if (!dateKey) return '';
    const d = new Date(`${dateKey}T00:00:00`);
    const days = ['일', '월', '화', '수', '목', '금', '토'];
    return `${d.getMonth() + 1}/${d.getDate()}(${days[d.getDay()]})`;
  }

  const STICKER_GLYPH = {
    flag: '🚩', cal: '📅', bell: '🔔', hourglass: '⏳', book: '📖', pencil: '✏️', puzzle: '🧩',
    trophy: '🏆', party: '🎉', cake: '🎂', gift: '🎁', heart: '💛', plane: '✈️', camera: '📷',
    sprout: '🌱', flower: '🌸', sun: '☀️', snow: '❄️', star: '⭐', sparkle: '✨', clover: '🍀',
  };

  const today = todayDateKey();
  const palette = resolveDeadlinePaletteSet('amber', false);
  const archivePal = resolveArchiveMenuPalette('amber', false);

  let nextId = 10;
  let todos = $state([
    { id: 't1', text: '주간 학급 소식지 발송 점검', date: addDays(-2), done: false, dday: false, icon: 'bell', tone: 'lilac' },
    { id: 't2', text: '교무기획 회의 자료 최종 제출', date: addDays(0), done: false, dday: true, icon: 'sparkle', tone: 'rose' },
    { id: 't3', text: '수학 퍼즐 페스티벌 아카이빙', date: addDays(2), done: false, dday: true, icon: 'puzzle', tone: 'emerald' },
    { id: 't4', text: 'AI 분야 동아리 운영일지 작성', date: addDays(5), done: false, dday: true, icon: 'flag', tone: 'accent' },
    { id: 't5', text: '겨울방학 권장 도서 목록 정리', date: addDays(14), done: false, dday: false, icon: 'book', tone: 'sky' },
  ]);

  let archived = $state([
    { id: 'a1', text: '학부모 공개수업 안내문 인쇄', date: addDays(-4), copied: false },
  ]);

  let newText = $state('');
  let newDate = $state(addDays(3));
  let selectMode = $state(false);
  let selectedIds = $state(new Set());
  let archiveMenuOpen = $state(false);
  let archiveFeedback = $state('');
  let showArchived = $state(false);
  let soundOn = $state(true);

  // D-Day 위젯 상태 (실제 앱 w1 플립 캘린더 / w4 폴라로이드 + 21종 스티커)
  let widgetSkin = $state('w4');
  let activeDdayIdx = $state(1);
  let pickerOpen = $state(false);

  // 6초 Undo Toast 상태 기계 (실제 앱 createUndoToastModel 직접 연결)
  let toastState = $state({
    phase: 'hidden', group: 0, bump: 0, entries: [], result: null,
    paused: false, remainingMs: 0, startedAt: 0,
  });

  const undoModel = createUndoToastModel({
    now: () => Date.now(),
    setTimer: (fn, ms) => setTimeout(fn, ms),
    clearTimer: (h) => clearTimeout(h),
    onChange: (next) => { toastState = next; },
  });

  onDestroy(() => undoModel.destroy());

  const ddayItems = $derived(todos.filter((t) => !t.done && t.dday && t.date));
  const currentDday = $derived(ddayItems[activeDdayIdx % Math.max(1, ddayItems.length)] || todos[0]);
  const currentDdayCounter = $derived(
    currentDday
      ? computeDdayCounter({ date: currentDday.date || today, countMode: 'countdown', repeatYearly: false }, today)
      : { label: 'D-Day', diff: 0, state: 'today' },
  );
  const toastCopy = $derived(describeToast(toastState));
  const activeTodos = $derived(todos.filter((t) => !t.done));
  const doneTodos = $derived(todos.filter((t) => t.done));

  function badgeStyleFor(dateKey) {
    const diff = dateKey ? calendarDiffDays(today, dateKey) : NaN;
    const kind = classifyDeadlineKind(dateKey, diff);
    const st = palette.states[kind] || palette.states.unset;
    return {
      kind,
      style: `background:${st.bg};color:${st.color};border-color:${st.border};`,
      parts: dateKey ? splitShortDateParts(shortDateLabel(dateKey)) : { main: '날짜', dow: '' },
    };
  }

  function addTodo(e) {
    e?.preventDefault();
    const text = newText.trim();
    if (!text) return;
    todos = [
      ...todos,
      { id: `t${++nextId}`, text, date: newDate || '', done: false, dday: false, icon: 'star', tone: 'accent' },
    ];
    newText = '';
    playSfx('bubble-pop-1', soundOn, 0.35);
  }

  function toggleDone(id) {
    todos = todos.map((t) => (t.id === id ? { ...t, done: !t.done } : t));
    playSfx('ui-toggle-on', soundOn, 0.32);
  }

  function updateDate(id, val) {
    todos = todos.map((t) => (t.id === id ? { ...t, date: val } : t));
    playSfx('ui-tap', soundOn, 0.28);
  }

  function toggleDday(id) {
    todos = todos.map((t) => (t.id === id ? { ...t, dday: !t.dday, date: t.date || addDays(3) } : t));
    playSfx('enter-chime', soundOn, 0.3);
  }

  function moveRow(id, dir) {
    const ids = todos.map((t) => t.id);
    const idx = ids.indexOf(id);
    const target = idx + dir;
    if (idx < 0 || target < 0 || target >= ids.length) return;
    const ordered = moveTodoOrder(ids, id, ids[target]);
    const byId = new Map(todos.map((t) => [t.id, t]));
    todos = ordered.map((k) => byId.get(k)).filter(Boolean);
    playSfx('place-card', soundOn, 0.25);
  }

  function removeTodo(item) {
    const idx = todos.findIndex((t) => t.id === item.id);
    if (idx < 0) return;
    todos = todos.filter((t) => t.id !== item.id);
    const nextSel = new Set(selectedIds);
    nextSel.delete(item.id);
    selectedIds = nextSel;
    undoModel.offer({
      record: { item, idx },
      kind: 'todo',
      count: 1,
      title: item.text,
      ddayEffect: item.dday ? 'kept' : null,
    });
    playSfx('ui-toggle-off', soundOn, 0.3);
  }

  function restoreDeleted() {
    const recs = undoModel.records();
    let restored = 0;
    const next = [...todos];
    for (const r of [...recs].reverse()) {
      if (!next.some((t) => t.id === r.item.id)) {
        next.splice(Math.min(r.idx, next.length), 0, r.item);
        restored++;
      }
    }
    todos = next;
    undoModel.markRestored({ restored, skipped: recs.length - restored });
    playSfx('enter-chime', soundOn, 0.36);
  }

  function toggleSelect(id) {
    const next = new Set(selectedIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    selectedIds = next;
    if (next.size > 0) selectMode = true;
    playSfx('ui-tap', soundOn, 0.22);
  }

  function clearSelection() {
    selectedIds = new Set();
    selectMode = false;
    archiveMenuOpen = false;
  }

  function runBulkArchive(mode) {
    const chosen = todos.filter((t) => selectedIds.has(t.id));
    if (!chosen.length) return;
    archived = [
      ...chosen.map((t) => ({ id: `ar-${Date.now()}-${t.id}`, text: t.text, date: t.date, copied: mode === 'copy' })),
      ...archived,
    ];
    if (mode === 'move') {
      todos = todos.filter((t) => !selectedIds.has(t.id));
    }
    archiveFeedback = mode === 'copy'
      ? `${chosen.length}개를 목록에 둔 채 아카이브에 복사했어요`
      : `${chosen.length}개를 아카이브로 깔끔히 옮겼어요`;
    showArchived = true;
    clearSelection();
    playSfx('emote-cheer', soundOn, 0.28);
    setTimeout(() => { archiveFeedback = ''; }, 3600);
  }

  function runBulkDday() {
    if (!selectedIds.size) return;
    todos = todos.map((t) => (selectedIds.has(t.id) ? { ...t, dday: true, date: t.date || addDays(3) } : t));
    archiveFeedback = `선택한 ${selectedIds.size}개를 D-Day 위젯에 고정했어요`;
    clearSelection();
    playSfx('enter-chime', soundOn, 0.32);
    setTimeout(() => { archiveFeedback = ''; }, 3200);
  }

  function pickSticker(iconId) {
    if (!currentDday) return;
    todos = todos.map((t) => (t.id === currentDday.id ? { ...t, icon: iconId } : t));
    pickerOpen = false;
    playSfx('bubble-pop-1', soundOn, 0.3);
  }

  function stepDday(delta) {
    if (!ddayItems.length) return;
    activeDdayIdx = (activeDdayIdx + delta + ddayItems.length) % ddayItems.length;
    playSfx('ui-tap', soundOn, 0.22);
  }
</script>

<div class="memo-studio">
  <!-- 좌측: 실제 앱과 같은 샴페인 앰버 메모 창 -->
  <div class="memo-win" aria-label="Tidy Task 할 일 메모 인터랙티브 체험판">
    <div class="memo-head">
      <div class="memo-brand">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#b45309" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 17v5M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16h14v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/></svg>
        <strong>Tidy Task</strong>
        <span class="memo-tag t-playful">실제 엔진 라이브</span>
      </div>
      <div class="memo-head-actions">
        <button
          type="button"
          class="memo-pill"
          class:is-on={selectMode}
          onclick={() => {
            selectMode = !selectMode;
            if (!selectMode) clearSelection();
            else if (selectedIds.size === 0 && activeTodos.length >= 2) {
              selectedIds = new Set([activeTodos[1].id, activeTodos[2].id]);
            }
            playSfx('ui-tap', soundOn, 0.25);
          }}
        >
          {selectMode ? '선택 완료' : '다중 선택'}
        </button>
        <button
          type="button"
          class="memo-icon-btn"
          aria-pressed={soundOn}
          title={soundOn ? '체험 효과음 끄기' : '체험 효과음 켜기'}
          onclick={() => { soundOn = !soundOn; }}
        >
          {soundOn ? '🔊' : '🔇'}
        </button>
      </div>
    </div>

    <!-- 메모 상단 D-Day 대표 배너 -->
    {#if currentDday}
      <div class="dday-banner">
        <span class="dday-banner-pill" style={`--tone:${resolveToneColor(currentDday.tone)}`}>
          <span>{STICKER_GLYPH[currentDday.icon] || '🚩'}</span>
          <strong class="t-mono">{currentDdayCounter.label}</strong>
        </span>
        <span class="dday-banner-title">{currentDday.text}</span>
        <span class="dday-banner-date t-mono">{formatDotDate(currentDday.date)}</span>
      </div>
    {/if}

    <!-- 다중 선택 인셋 도크 (6.1 실제 구조 + 아카이브 2가지 선택지 팝업) -->
    {#if selectMode || selectedIds.size > 0}
      <div class="bulk-dock" role="toolbar" aria-label="선택한 할 일 일괄 작업">
        <span class="bulk-count t-mono">{selectedIds.size}개 선택</span>
        <div class="bulk-btns">
          <div class="archive-wrap">
            <button
              type="button"
              class="bulk-btn is-accent"
              disabled={selectedIds.size === 0}
              aria-expanded={archiveMenuOpen}
              onclick={() => { archiveMenuOpen = !archiveMenuOpen; playSfx('ui-tap', soundOn, 0.25); }}
            >
              아카이브
            </button>
            {#if archiveMenuOpen && selectedIds.size > 0}
              <div
                class="archive-pop"
                style={`background:${archivePal.card};border-color:${archivePal.cardBorder};color:${archivePal.ink};`}
              >
                <div class="archive-pop-head">
                  <svg width="26" height="26" viewBox="0 0 28 28" aria-hidden="true">
                    <rect x="4" y="9" width="20" height="15" rx="3.5" fill={ARCHIVE_BUDDY_COLORS.body} stroke={ARCHIVE_BUDDY_COLORS.outline} stroke-width="1.6"/>
                    <path d="M4 11 L14 6 L24 11" fill={ARCHIVE_BUDDY_COLORS.flap} stroke={ARCHIVE_BUDDY_COLORS.outline} stroke-width="1.6"/>
                    <circle cx="11" cy="16.5" r="1.3" fill={ARCHIVE_BUDDY_COLORS.face}/>
                    <circle cx="17" cy="16.5" r="1.3" fill={ARCHIVE_BUDDY_COLORS.face}/>
                    <circle cx="8.8" cy="18.2" r="1.4" fill={archivePal.cheek}/>
                    <circle cx="19.2" cy="18.2" r="1.4" fill={archivePal.cheek}/>
                    <path d="M12.2 18.6 Q14 20.2 15.8 18.6" fill="none" stroke={ARCHIVE_BUDDY_COLORS.face} stroke-width="1.3" stroke-linecap="round"/>
                  </svg>
                  <span>할 일 <strong>{selectedIds.size}개</strong>를 아카이브에</span>
                </div>
                <div class="archive-choices">
                  <button type="button" class="archive-tile" onclick={() => runBulkArchive('copy')}>
                    <strong>복사해서 보관</strong>
                    <small>목록엔 그대로</small>
                  </button>
                  <button type="button" class="archive-tile" onclick={() => runBulkArchive('move')}>
                    <strong>옮겨서 보관</strong>
                    <small>목록에선 빠져요</small>
                  </button>
                </div>
              </div>
            {/if}
          </div>
          <button type="button" class="bulk-btn" disabled={selectedIds.size === 0} onclick={runBulkDday}>D-Day 고정</button>
          <button type="button" class="bulk-btn" onclick={clearSelection}>취소</button>
        </div>
      </div>
    {/if}

    {#if archiveFeedback}
      <p class="archive-toast" role="status">{archiveFeedback}</p>
    {/if}

    <!-- 할 일 행 리스트 -->
    <ul class="todo-list">
      {#each activeTodos as item, idx (item.id)}
        {@const b = badgeStyleFor(item.date)}
        <li class="todo-row" class:is-selected={selectedIds.has(item.id)}>
          {#if selectMode}
            <input
              type="checkbox"
              class="sel-check"
              checked={selectedIds.has(item.id)}
              aria-label={`${item.text} 선택`}
              onchange={() => toggleSelect(item.id)}
            />
          {/if}
          <button
            type="button"
            class="done-dot"
            aria-label={`${item.text} 완료 처리`}
            onclick={() => toggleDone(item.id)}
          ></button>

          <label class="date-badge" style={b.style} title="날짜를 바꾸면 5단계 색상이 자동 반영됩니다">
            <span class="t-mono">{b.parts.main}</span><span class="dow">{b.parts.dow}</span>
            <input
              type="date"
              class="date-input-hidden"
              value={item.date}
              aria-label={`${item.text} 마감일 변경`}
              onchange={(e) => updateDate(item.id, e.currentTarget.value)}
            />
          </label>

          <span class="todo-text">{item.text}</span>

          <div class="row-actions">
            <button
              type="button"
              class="row-dday"
              class:is-pinned={item.dday}
              aria-pressed={item.dday}
              title="D-Day 위젯 고정 토글"
              onclick={() => toggleDday(item.id)}
            >
              {item.dday ? 'D-Day' : '+D'}
            </button>
            <button type="button" class="row-mini" aria-label="위로 이동" disabled={idx === 0} onclick={() => moveRow(item.id, -1)}>↑</button>
            <button type="button" class="row-mini" aria-label="아래로 이동" disabled={idx === activeTodos.length - 1} onclick={() => moveRow(item.id, 1)}>↓</button>
            <button type="button" class="row-del" aria-label={`${item.text} 지우기`} title="지우기 (6초 안에 되돌리기 가능)" onclick={() => removeTodo(item)}>✕</button>
          </div>
        </li>
      {/each}
    </ul>

    <!-- 6초 휴지통 친구 Undo 토스트 -->
    {#if toastState.phase !== 'hidden'}
      <div
        class="undo-toast"
        role="status"
        onmouseenter={() => undoModel.pause('hover')}
        onmouseleave={() => undoModel.resume('hover')}
      >
        <span class="trash-buddy" aria-hidden="true">
          <svg width="26" height="26" viewBox="0 0 28 28">
            <rect x="6" y="8" width="16" height="16" rx="3.5" fill="#f7dec0" stroke="#9a642c" stroke-width="1.6"/>
            <path d="M4.5 8 H23.5 M10 5.5 H18" stroke="#9a642c" stroke-width="1.8" stroke-linecap="round"/>
            <circle cx="11.5" cy="14.5" r="1.2" fill="#4a2c11"/>
            <circle cx="16.5" cy="14.5" r="1.2" fill="#4a2c11"/>
            <path d="M12 18 Q14 19.6 16 18" fill="none" stroke="#4a2c11" stroke-width="1.3" stroke-linecap="round"/>
          </svg>
        </span>
        <span class="undo-msg">
          {#if toastCopy.quoted}
            ‘<span class="undo-quote">{toastCopy.quoted}</span>’ {toastCopy.title}
          {:else}
            <strong>{toastCopy.title}</strong>
          {/if}
        </span>
        {#if toastState.phase === 'shown'}
          <button type="button" class="undo-btn" onclick={restoreDeleted}>↩ 되돌리기</button>
        {/if}
      </div>
    {/if}

    <!-- 새 할 일 입력줄 -->
    <form class="todo-add" onsubmit={addTodo}>
      <input
        type="date"
        class="add-date"
        bind:value={newDate}
        aria-label="새 할 일 마감일"
      />
      <input
        type="text"
        class="add-input"
        placeholder="직접 할 일을 적고 Enter를 눌러 보세요…"
        maxlength="42"
        bind:value={newText}
      />
      <button type="submit" class="add-submit">+</button>
    </form>

    <!-- 하단 마감된 일 / 아카이브 아코디언 -->
    <div class="memo-foot">
      <button type="button" class="foot-toggle" onclick={() => { showArchived = !showArchived; }}>
        <span>마감된 일 ({doneTodos.length}) · 아카이브 ({archived.length})</span>
        <span>{showArchived ? '▲' : '▼'}</span>
      </button>
      {#if showArchived}
        <div class="foot-drawer">
          {#each doneTodos as d (d.id)}
            <div class="foot-item">
              <button type="button" class="foot-restore" onclick={() => toggleDone(d.id)}>↩</button>
              <span class="is-done">{d.text}</span>
            </div>
          {/each}
          {#each archived as a (a.id)}
            <div class="foot-item">
              <span class="foot-tag">{a.copied ? '복사 보관' : '이동 보관'}</span>
              <span>{a.text}</span>
            </div>
          {/each}
        </div>
      {/if}
    </div>
  </div>

  <!-- 우측: 실시간 동기화되는 바탕화면 D-Day 위젯 + 5단계 색 범례 -->
  <div class="dday-panel">
    <div class="dday-controls">
      <div class="skin-tabs" role="tablist" aria-label="D-Day 위젯 스킨 선택">
        <button
          type="button"
          role="tab"
          aria-selected={widgetSkin === 'w4'}
          class:is-on={widgetSkin === 'w4'}
          onclick={() => { widgetSkin = 'w4'; playSfx('ui-tap', soundOn, 0.25); }}
        >
          폴라로이드 (w4)
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={widgetSkin === 'w1'}
          class:is-on={widgetSkin === 'w1'}
          onclick={() => { widgetSkin = 'w1'; playSfx('ui-tap', soundOn, 0.25); }}
        >
          플립 캘린더 (w1)
        </button>
      </div>
      <button
        type="button"
        class="sticker-trigger"
        aria-expanded={pickerOpen}
        onclick={() => { pickerOpen = !pickerOpen; playSfx('ui-tap', soundOn, 0.22); }}
      >
        스티커 {DDAY_ICONS.length}종 바꾸기
      </button>
    </div>

    {#if pickerOpen}
      <div class="sticker-grid" role="listbox" aria-label="D-Day 파스텔 스티커 21종">
        {#each DDAY_ICONS as iconId}
          <button
            type="button"
            class="sticker-cell"
            class:is-on={currentDday?.icon === iconId}
            title={DDAY_ICON_META[iconId]?.label}
            onclick={() => pickSticker(iconId)}
          >
            <span>{STICKER_GLYPH[iconId]}</span>
          </button>
        {/each}
      </div>
    {/if}

    <!-- 실제 앱과 같은 w1 플립 / w4 폴라로이드 위젯 -->
    {#if currentDday}
      {@const accentHex = resolveToneColor(currentDday.tone)}
      <div class="widget-stage" style={`--w-accent:${accentHex}`}>
        {#if widgetSkin === 'w4'}
          <div class="widget-polaroid">
            <div class="w-tape" aria-hidden="true"></div>
            <div class="w-photo">
              <span class="w-sticker">{STICKER_GLYPH[currentDday.icon] || '🧩'}</span>
              <div class="w-big t-playful">{currentDdayCounter.label}</div>
              <span class="w-date-chip t-mono">{formatDotDate(currentDday.date)}</span>
            </div>
            <div class="w-caption">
              <strong class="w-title">{currentDday.text}</strong>
              <div class="w-pager">
                <button type="button" aria-label="이전 D-Day" onclick={() => stepDday(-1)}>‹</button>
                <span class="t-mono">{(activeDdayIdx % Math.max(1, ddayItems.length)) + 1}/{Math.max(1, ddayItems.length)}</span>
                <button type="button" aria-label="다음 D-Day" onclick={() => stepDday(1)}>›</button>
              </div>
            </div>
          </div>
        {:else}
          <div class="widget-flip">
            <div class="wf-rings" aria-hidden="true"><span></span><span></span></div>
            <div class="wf-top">
              <span class="w-sticker-sm">{STICKER_GLYPH[currentDday.icon] || '🚩'}</span>
              <span>기본 할 일</span>
            </div>
            <div class="wf-card">
              <div class="wf-split" aria-hidden="true"></div>
              <div class="w-big t-playful">{currentDdayCounter.label}</div>
            </div>
            <strong class="wf-title">{currentDday.text}</strong>
            <span class="wf-date t-mono">{formatDotDate(currentDday.date)}</span>
            <div class="w-pager">
              <button type="button" aria-label="이전 D-Day" onclick={() => stepDday(-1)}>‹</button>
              <span class="t-mono">{(activeDdayIdx % Math.max(1, ddayItems.length)) + 1}/{Math.max(1, ddayItems.length)}</span>
              <button type="button" aria-label="다음 D-Day" onclick={() => stepDday(1)}>›</button>
            </div>
          </div>
        {/if}
      </div>
    {/if}

    <!-- 날짜 기반 5단계 자동 색상 범례 (수동 선택 아닌 날짜 자동 파생 명시) -->
    <div class="legend-box">
      <p class="legend-cap">날짜를 고르면 5단계 색상이 자동 결정돼요</p>
      <div class="legend-pills">
        <span style={`background:${palette.states.overdue.bg};color:${palette.states.overdue.color};border-color:${palette.states.overdue.border}`}>지남 (보라)</span>
        <span style={`background:${palette.states.today.bg};color:${palette.states.today.color};border-color:${palette.states.today.border}`}>오늘 (빨강)</span>
        <span style={`background:${palette.states.soon.bg};color:${palette.states.soon.color};border-color:${palette.states.soon.border}`}>3일 이내 (주황)</span>
        <span style={`background:${palette.states.week.bg};color:${palette.states.week.color};border-color:${palette.states.week.border}`}>7일 이내 (초록)</span>
        <span style={`background:${palette.states.later.bg};color:${palette.states.later.color};border-color:${palette.states.later.border}`}>여유 (파랑)</span>
      </div>
    </div>
  </div>
</div>

<style>
  .memo-studio {
    display: grid;
    grid-template-columns: minmax(0, 1.35fr) minmax(260px, 0.85fr);
    gap: 24px;
    align-items: start;
  }
  @media (max-width: 880px) {
    .memo-studio { grid-template-columns: 1fr; }
  }

  .memo-win {
    position: relative;
    background: #fdfaf3;
    border: 1.5px solid #e6d9b8;
    border-radius: 22px;
    box-shadow: 0 22px 50px rgba(84, 58, 18, 0.14), inset 0 1px 0 rgba(255, 255, 255, 0.9);
    color: #1f2937;
    overflow: hidden;
  }
  .memo-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 13px 16px;
    background: #f6eed8;
    border-bottom: 1px solid #e8ddb7;
    gap: 8px;
  }
  .memo-brand { display: flex; align-items: center; gap: 8px; font-size: 15px; }
  .memo-tag {
    font-size: 12px;
    padding: 3px 9px;
    border-radius: 999px;
    background: #fef3c7;
    color: #92400e;
    border: 1px solid rgba(217, 119, 6, 0.28);
  }
  .memo-head-actions { display: flex; align-items: center; gap: 6px; }
  .memo-pill {
    font-size: 12.5px;
    font-weight: 600;
    padding: 5px 11px;
    border-radius: 999px;
    border: 1px solid #d9c599;
    background: #fffdf8;
    color: #6b4e16;
    cursor: pointer;
    transition: transform 0.18s var(--ease-app-spring), background 0.15s;
  }
  .memo-pill.is-on { background: #d97706; border-color: #b45309; color: #fff; }
  .memo-icon-btn {
    width: 30px; height: 30px; border-radius: 999px;
    border: 1px solid #d9c599; background: #fffdf8; cursor: pointer;
    display: grid; place-items: center; font-size: 13px;
  }

  .dday-banner {
    display: flex; align-items: center; gap: 10px;
    margin: 12px 14px 4px;
    padding: 9px 12px;
    border-radius: 13px;
    background: #fffdf9;
    border: 1px solid #eadec2;
  }
  .dday-banner-pill {
    display: inline-flex; align-items: center; gap: 5px;
    padding: 3px 9px; border-radius: 999px;
    background: color-mix(in srgb, var(--tone) 13%, #ffffff);
    color: var(--tone);
    border: 1px solid color-mix(in srgb, var(--tone) 32%, transparent);
    font-size: 12px;
    flex-shrink: 0;
  }
  .dday-banner-title { font-size: 13.5px; font-weight: 600; flex: 1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .dday-banner-date { font-size: 12px; color: #6b7280; flex-shrink: 0; }

  .bulk-dock {
    position: relative;
    display: flex; align-items: center; justify-content: space-between;
    margin: 10px 14px 4px; padding: 7px 10px;
    border-radius: 999px;
    background: #fbf1d8; border: 1.5px solid #e4c98d;
    gap: 8px;
  }
  .bulk-count { font-size: 12px; font-weight: 700; color: #92400e; padding-left: 6px; }
  .bulk-btns { display: flex; align-items: center; gap: 6px; }
  .bulk-btn {
    font-size: 12px; font-weight: 600; padding: 5px 10px; border-radius: 999px;
    border: 1px solid #d9bc82; background: #fff; color: #5b4118; cursor: pointer;
  }
  .bulk-btn.is-accent { background: #d97706; border-color: #b45309; color: #fff; }
  .bulk-btn:disabled { opacity: 0.45; cursor: not-allowed; }

  .archive-wrap { position: relative; }
  .archive-pop {
    position: absolute; top: calc(100% + 10px); right: -24px; z-index: 20;
    width: 264px; padding: 12px; border-radius: 16px; border: 1.5px solid;
    box-shadow: 0 18px 36px rgba(68, 46, 12, 0.22);
    animation: popIn 0.24s var(--ease-app-spring);
  }
  @keyframes popIn { from { opacity: 0; transform: translateY(-6px) scale(0.96); } to { opacity: 1; transform: none; } }
  .archive-pop-head { display: flex; align-items: center; gap: 8px; font-size: 13px; margin-bottom: 10px; }
  .archive-choices { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  .archive-tile {
    display: flex; flex-direction: column; align-items: center; gap: 3px;
    padding: 10px 6px; border-radius: 12px;
    border: 1.5px solid #e4cfa0; background: #fff; color: #3f2d14; cursor: pointer;
    transition: transform 0.16s var(--ease-app-spring), border-color 0.15s;
  }
  .archive-tile:hover { border-color: #d97706; transform: translateY(-2px); }
  .archive-tile strong { font-size: 12.5px; color: #92400e; }
  .archive-tile small { font-size: 11px; color: #6b7280; }
  .archive-toast {
    margin: 6px 14px 0; padding: 6px 11px; border-radius: 10px;
    background: #dcfce7; color: #065f46; font-size: 12.5px; font-weight: 600;
  }

  .todo-list { list-style: none; margin: 6px 0; padding: 4px 10px; display: grid; gap: 4px; }
  .todo-row {
    display: flex; align-items: center; gap: 8px;
    padding: 8px 8px; border-radius: 12px;
    transition: background 0.15s;
  }
  .todo-row:hover { background: rgba(217, 119, 6, 0.06); }
  .todo-row.is-selected { background: rgba(217, 119, 6, 0.12); }
  .sel-check { accent-color: #d97706; width: 16px; height: 16px; cursor: pointer; }
  .done-dot {
    width: 19px; height: 19px; border-radius: 999px; flex-shrink: 0;
    border: 2px solid #cbd5e1; background: #fff; cursor: pointer;
    transition: border-color 0.15s, transform 0.18s var(--ease-app-spring);
  }
  .done-dot:hover { border-color: #d97706; transform: scale(1.1); }

  .date-badge {
    position: relative;
    display: inline-flex; align-items: center; justify-content: center;
    min-width: 72px; height: 24px; padding: 0 7px;
    border-radius: 999px; border: 1px solid;
    font-size: 11px; font-weight: 700; cursor: pointer; flex-shrink: 0;
  }
  .date-badge .dow { opacity: 0.72; margin-left: 1px; font-weight: 600; }
  .date-input-hidden {
    position: absolute; inset: 0; opacity: 0; cursor: pointer; width: 100%; height: 100%;
  }
  .todo-text { flex: 1; font-size: 14px; font-weight: 500; line-height: 1.35; min-width: 0; }
  .row-actions { display: flex; align-items: center; gap: 3px; flex-shrink: 0; }
  .row-dday {
    font-size: 11px; font-weight: 700; padding: 3px 7px; border-radius: 999px;
    border: 1px solid #e5d4b0; background: #fff; color: #8c6a32; cursor: pointer;
  }
  .row-dday.is-pinned { background: #dc2626; border-color: #b91c1c; color: #fff; }
  .row-mini, .row-del {
    width: 24px; height: 24px; border-radius: 7px; border: 0;
    background: transparent; color: #64748b; cursor: pointer; font-size: 12px;
  }
  .row-mini:hover:not(:disabled) { background: rgba(0,0,0,0.06); color: #111827; }
  .row-mini:disabled { opacity: 0.25; cursor: default; }
  .row-del:hover { background: #fee2e2; color: #b91c1c; }

  .undo-toast {
    display: flex; align-items: center; gap: 10px;
    margin: 6px 14px 10px; padding: 8px 12px;
    border-radius: 999px;
    background: #fffcf5; border: 1.5px solid #e5cfa2;
    box-shadow: 0 10px 24px rgba(102, 66, 16, 0.16);
    animation: popIn 0.25s var(--ease-app-spring);
  }
  .undo-msg { font-size: 13px; flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .undo-quote { font-weight: 700; }
  .undo-btn {
    padding: 5px 12px; border-radius: 999px; border: 0;
    background: #d97706; color: #fff; font-size: 12.5px; font-weight: 700; cursor: pointer;
  }

  .todo-add {
    display: flex; gap: 6px; padding: 10px 14px;
    border-top: 1px solid #efe4cb; background: #fffdf8;
  }
  .add-date {
    border: 1px solid #e4d4b0; border-radius: 10px; padding: 6px 8px;
    font-size: 12px; background: #fdf9ef; color: #4b5563; max-width: 126px;
  }
  .add-input {
    flex: 1; min-width: 0; border: 1px solid #e4d4b0; border-radius: 10px;
    padding: 7px 11px; font-size: 13.5px; background: #fff; color: #18181b;
  }
  .add-submit {
    width: 36px; border-radius: 10px; border: 0;
    background: #d97706; color: #fff; font-size: 18px; font-weight: 700; cursor: pointer;
  }

  .memo-foot { background: #f6eed8; border-top: 1px solid #e8ddb7; }
  .foot-toggle {
    width: 100%; display: flex; justify-content: space-between; align-items: center;
    padding: 9px 16px; border: 0; background: transparent;
    font-size: 12.5px; font-weight: 600; color: #6b4e16; cursor: pointer;
  }
  .foot-drawer { padding: 4px 16px 12px; display: grid; gap: 6px; }
  .foot-item { display: flex; align-items: center; gap: 8px; font-size: 12.5px; color: #4b5563; }
  .foot-item .is-done { text-decoration: line-through; opacity: 0.7; }
  .foot-restore { border: 1px solid #d6c39b; background: #fff; border-radius: 6px; padding: 2px 6px; cursor: pointer; font-size: 11px; }
  .foot-tag { font-size: 11px; padding: 2px 7px; border-radius: 999px; background: #fef3c7; color: #92400e; }

  /* 우측 D-Day 스튜디오 패널 */
  .dday-panel { display: grid; gap: 14px; }
  .dday-controls { display: flex; flex-wrap: wrap; gap: 8px; justify-content: space-between; align-items: center; }
  .skin-tabs {
    display: inline-flex; padding: 3px; border-radius: 999px;
    background: rgba(24, 24, 27, 0.06); border: 1px solid rgba(24, 24, 27, 0.08);
  }
  .skin-tabs button {
    border: 0; background: transparent; padding: 6px 12px; border-radius: 999px;
    font-size: 12.5px; font-weight: 600; color: #52525b; cursor: pointer;
  }
  .skin-tabs button.is-on { background: #18181b; color: #fff; }
  .sticker-trigger {
    font-size: 12.5px; font-weight: 600; padding: 6px 12px; border-radius: 999px;
    border: 1px solid #dfc896; background: #fffbf0; color: #92400e; cursor: pointer;
  }

  .sticker-grid {
    display: grid; grid-template-columns: repeat(7, 1fr); gap: 6px;
    padding: 10px; border-radius: 16px; background: #fff; border: 1px solid #e5dcc8;
    box-shadow: 0 10px 24px rgba(0, 0, 0, 0.08);
  }
  .sticker-cell {
    height: 36px; border-radius: 10px; border: 1px solid transparent;
    background: #faf6ec; cursor: pointer; font-size: 18px;
    transition: transform 0.16s var(--ease-app-spring);
  }
  .sticker-cell:hover { transform: scale(1.14); border-color: #d97706; }
  .sticker-cell.is-on { background: #fef3c7; border-color: #d97706; }

  .widget-stage { display: grid; place-items: center; padding: 14px 6px; }

  .widget-polaroid {
    position: relative; width: 256px; padding: 14px 14px 16px;
    border-radius: 26px; background: #ffffff;
    border: 1.5px solid #e8e2d5;
    box-shadow: 0 24px 48px rgba(34, 26, 12, 0.15);
    transition: transform 0.3s var(--ease-app-spring);
  }
  .widget-polaroid:hover { transform: translateY(-4px) rotate(-0.8deg); }
  .w-tape {
    position: absolute; top: -8px; left: 50%; transform: translateX(-50%) rotate(-1.5deg);
    width: 72px; height: 18px; border-radius: 3px;
    background: repeating-linear-gradient(-45deg, color-mix(in srgb, var(--w-accent) 34%, #fff), color-mix(in srgb, var(--w-accent) 34%, #fff) 5px, color-mix(in srgb, var(--w-accent) 18%, #fff) 5px, color-mix(in srgb, var(--w-accent) 18%, #fff) 10px);
    opacity: 0.9;
  }
  .w-photo {
    position: relative; height: 196px; border-radius: 18px;
    display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px;
    background:
      radial-gradient(color-mix(in srgb, var(--w-accent) 26%, transparent) 1.5px, transparent 1.5px) 0 0 / 16px 16px,
      linear-gradient(155deg, color-mix(in srgb, var(--w-accent) 16%, #fff), color-mix(in srgb, var(--w-accent) 6%, #fff));
    border: 1px solid color-mix(in srgb, var(--w-accent) 26%, transparent);
  }
  .w-sticker {
    position: absolute; top: 10px; left: 10px;
    width: 34px; height: 34px; border-radius: 11px;
    display: grid; place-items: center; font-size: 18px;
    background: rgba(255, 255, 255, 0.9); box-shadow: 0 3px 10px rgba(0, 0, 0, 0.08);
  }
  .w-big { font-size: 52px; line-height: 1; color: var(--w-accent); }
  .w-date-chip {
    padding: 4px 11px; border-radius: 999px; background: #fff;
    font-size: 12px; font-weight: 700; color: #334155;
    box-shadow: 0 3px 10px rgba(0, 0, 0, 0.06);
  }
  .w-caption { display: flex; align-items: center; justify-content: space-between; margin-top: 12px; gap: 8px; }
  .w-title { font-size: 13.5px; color: #18181b; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

  .widget-flip {
    position: relative; width: 256px; padding: 14px 16px 16px;
    border-radius: 26px; background: #fdfaf3;
    border: 1.5px solid #e6d7b4;
    box-shadow: 0 24px 48px rgba(34, 26, 12, 0.15);
    text-align: center;
  }
  .wf-rings {
    position: absolute; top: -6px; left: 50%; transform: translateX(-50%);
    width: 116px; display: flex; justify-content: space-between;
  }
  .wf-rings span {
    width: 12px; height: 18px; border-radius: 999px;
    border: 3px solid #64748b; background: #fff;
  }
  .wf-top { display: flex; align-items: center; gap: 7px; font-size: 12.5px; font-weight: 700; color: #78531b; margin-bottom: 12px; }
  .w-sticker-sm { width: 28px; height: 28px; border-radius: 9px; background: #fff; display: grid; place-items: center; border: 1px solid #eadcb8; }
  .wf-card {
    position: relative; padding: 26px 12px; border-radius: 16px;
    background: linear-gradient(180deg, color-mix(in srgb, var(--w-accent) 9%, #fff) 0%, #fff 50%, color-mix(in srgb, var(--w-accent) 5%, #fff) 100%);
    border: 1px solid color-mix(in srgb, var(--w-accent) 26%, transparent);
    margin-bottom: 12px;
  }
  .wf-split { position: absolute; left: 0; right: 0; top: 50%; height: 1px; background: color-mix(in srgb, var(--w-accent) 22%, transparent); }
  .wf-title { display: block; font-size: 14px; color: #18181b; margin-bottom: 3px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .wf-date { display: block; font-size: 12px; color: #64748b; margin-bottom: 10px; }

  .w-pager { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; color: #64748b; }
  .w-pager button {
    width: 24px; height: 24px; border-radius: 999px; border: 0;
    background: #f1ede4; color: #334155; cursor: pointer; font-weight: 700;
  }

  .legend-box {
    padding: 12px 14px; border-radius: 16px;
    background: rgba(255, 255, 255, 0.78); border: 1px solid #e7decb;
  }
  .legend-cap { font-size: 12.5px; font-weight: 600; color: #52525b; margin: 0 0 8px; }
  .legend-pills { display: flex; flex-wrap: wrap; gap: 6px; }
  .legend-pills span {
    font-size: 11.5px; font-weight: 700; padding: 3px 9px;
    border-radius: 999px; border: 1px solid;
  }
</style>
