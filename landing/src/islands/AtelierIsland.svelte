<script>
  import {
    TIDY_THEMES,
    THEME_GROUPS,
    FONT_CATALOG,
    getTidyTheme,
  } from '../app-pure/index.js';
  import { playSfx } from './sfx.js';

  // 웹에서 SIL OFL 1.1 라이선스로 직접 로드된 실제 서브셋 서체 매핑
  const WEB_LIVE_FONTS = {
    '페이퍼로지': "'TidyPaperlogy', sans-serif",
    '페이퍼로지 M': "'TidyPaperlogy', sans-serif",
    '페이퍼로지 SB': "'TidyPaperlogy', sans-serif",
    '페이퍼로지 B': "'TidyPaperlogy', sans-serif",
    '페이퍼로지 EB': "'TidyPaperlogy', sans-serif",
    '페이퍼로지 Bk': "'TidyPaperlogy', sans-serif",
    '프리젠테이션': "'TidyFreesentation', sans-serif",
    '프리젠테이션 R': "'TidyFreesentation', sans-serif",
    '프리젠테이션 M': "'TidyFreesentation', sans-serif",
    '프리젠테이션 SB': "'TidyFreesentation', sans-serif",
    '프리젠테이션 B': "'TidyFreesentation', sans-serif",
    '배달의민족 주아': "'TidyBMJUA', sans-serif",
    '배달의민족 도현': "'TidyBMDOHYEON', sans-serif",
    '배달의민족 을지로': "'Flap-BMEULJIRO', 'TidyBMDOHYEON', sans-serif",
    '배달의민족 연성': "'TidyBMYeonsung', cursive",
    'Cafe24 동동': "'TidyCafe24Dongdong', sans-serif",
    'Cafe24 쑥쑥': "'TidyCafe24Ssukssuk', cursive",
    'Cafe24 단정해': "'TidyCafe24Danjunghae', serif",
    '리디바탕': "'TidyRIDIBatang', serif",
    '을유1945': "'Flap-Eulyoo', 'TidyRIDIBatang', serif",
    '을유1945 SB': "'Flap-Eulyoo', 'TidyRIDIBatang', serif",
    '엘리스 DX 널리': "'Flap-Elice', 'TidyPaperlogy', sans-serif",
    '엘리스 DX 널리 M': "'Flap-Elice', 'TidyPaperlogy', sans-serif",
  };

  let themeId = $state('amber');
  let darkMode = $state(false);
  let headerStyle = $state('modern');
  let activeCatId = $state('all');
  let selectedFontName = $state('배달의민족 주아');
  let previewFontName = $state('');
  let customPhrase = $state('오늘 3교시 수학 모둠 활동 · 준비물 색연필!');
  let stageEl = $state(null);

  const activeTheme = $derived(getTidyTheme(themeId) || TIDY_THEMES[1]);
  const currentFont = $derived(previewFontName || selectedFontName);
  const currentLiveCss = $derived(WEB_LIVE_FONTS[currentFont] || null);
  const totalVariants = FONT_CATALOG.reduce((s, c) => s + c.families.reduce((x, f) => x + f.variants.length, 0), 0);

  const filteredCategories = $derived(
    activeCatId === 'all'
      ? FONT_CATALOG
      : FONT_CATALOG.filter((c) => c.id === activeCatId),
  );

  // 클릭 지점에서 원형 파동(View Transitions)으로 15종 테마 × 다크/라이트 30조합 전환
  function pickTheme(id, nextDark, event) {
    const apply = () => {
      themeId = id;
      darkMode = nextDark;
    };
    playSfx('ui-tap', true, 0.25);

    const reduced = document.documentElement.dataset.motion === 'reduced';
    if (!reduced && typeof document.startViewTransition === 'function' && stageEl && event?.clientX) {
      const r = stageEl.getBoundingClientRect();
      const x = Math.round(((event.clientX - r.left) / Math.max(1, r.width)) * 100);
      const y = Math.round(((event.clientY - r.top) / Math.max(1, r.height)) * 100);
      stageEl.style.setProperty('--vt-x', `${x}%`);
      stageEl.style.setProperty('--vt-y', `${y}%`);
      document.startViewTransition(apply);
    } else {
      apply();
    }
  }

  function resolveFontOrigin(catId, name) {
    if (WEB_LIVE_FONTS[name]) return { kind: 'live', label: '웹 즉시 체험 · SIL OFL' };
    if (catId === 'system') return { kind: 'sys', label: 'Windows 기본 글꼴' };
    return { kind: 'app', label: '앱 내장 전용 글꼴' };
  }

  function previewStyle(catId, name) {
    if (WEB_LIVE_FONTS[name]) return `font-family:${WEB_LIVE_FONTS[name]}`;
    if (catId === 'serif') return 'font-family:var(--f-serif)';
    if (catId === 'hand') return 'font-family:var(--f-hand)';
    if (catId === 'point' || catId === 'school') return 'font-family:var(--f-playful)';
    return 'font-family:var(--f-body)';
  }

  const stageStyle = $derived(() => {
    const t = activeTheme.tidy;
    if (darkMode) {
      return `--at-bg:#1c212b;--at-sec:#252b38;--at-border:#384152;--at-ink:#f1f5f9;--at-muted:#94a3b8;--at-accent:${t.accentDark};`;
    }
    return `--at-bg:${t.bg};--at-sec:${t.section};--at-border:${t.border};--at-ink:#18181b;--at-muted:#52525b;--at-accent:${t.accent};`;
  });
</script>

<div class="atelier-grid">
  <!-- 좌측: 15종 테마 스와치 × 라이트/다크 + 72종 글꼴 6카테고리 팝업 -->
  <div class="atelier-controls">
    <div class="ctrl-card">
      <div class="ctrl-head">
        <strong class="ctrl-title">15종 테마 × 라이트·다크 (30조합)</strong>
        <div class="mode-pills">
          <button type="button" class:is-on={!darkMode} onclick={(e) => pickTheme(themeId, false, e)}>라이트</button>
          <button type="button" class:is-on={darkMode} onclick={(e) => pickTheme(themeId, true, e)}>다크</button>
        </div>
      </div>

      {#each THEME_GROUPS as grp}
        <div class="theme-group">
          <span class="group-lbl">{grp.label}</span>
          <div class="swatch-row">
            {#each TIDY_THEMES.filter((t) => t.group === grp.id) as theme}
              <button
                type="button"
                class="swatch"
                class:is-on={themeId === theme.id}
                title={theme.label}
                aria-label={`${theme.label} 테마 적용`}
                aria-pressed={themeId === theme.id}
                onclick={(e) => pickTheme(theme.id, darkMode, e)}
              >
                <span class="sw-dot" style={`background:${theme.tidy.bg};border-color:${theme.tidy.accent};`}>
                  <i style={`background:${theme.tidy.accent};`}></i>
                </span>
                <span class="sw-name">{theme.label}</span>
              </button>
            {/each}
          </div>
        </div>
      {/each}

      <div class="header-toggle">
        <span>헤더 스타일</span>
        <div class="mode-pills">
          <button type="button" class:is-on={headerStyle === 'modern'} onclick={() => { headerStyle = 'modern'; }}>모던</button>
          <button type="button" class:is-on={headerStyle === 'classic'} onclick={() => { headerStyle = 'classic'; }}>클래식</button>
        </div>
      </div>
    </div>

    <!-- 72종 내장 글꼴 6카테고리 선택 팝업 -->
    <div class="ctrl-card font-card">
      <div class="ctrl-head">
        <strong class="ctrl-title">내장 글꼴 {totalVariants}종 · 6개 카테고리</strong>
        <span class="font-hint">마우스를 올리면 미리보기</span>
      </div>

      <div class="cat-tabs" role="tablist" aria-label="글꼴 카테고리">
        <button type="button" role="tab" aria-selected={activeCatId === 'all'} class:is-on={activeCatId === 'all'} onclick={() => { activeCatId = 'all'; }}>전체</button>
        {#each FONT_CATALOG as cat}
          <button
            type="button"
            role="tab"
            aria-selected={activeCatId === cat.id}
            class:is-on={activeCatId === cat.id}
            onclick={() => { activeCatId = cat.id; }}
          >
            {cat.tabLabel}
          </button>
        {/each}
      </div>

      <div class="font-scroll" role="listbox" aria-label="글꼴 목록">
        {#each filteredCategories as cat}
          <div class="font-cat-label">{cat.label}</div>
          {#each cat.families as fam}
            <div class="font-row" class:is-on={fam.variants.some((v) => v.name === selectedFontName)}>
              <button
                type="button"
                class="font-fam-btn"
                style={previewStyle(cat.id, fam.defaultVariant || fam.variants[0].name)}
                onmouseenter={() => { previewFontName = fam.defaultVariant || fam.variants[0].name; }}
                onmouseleave={() => { previewFontName = ''; }}
                onclick={() => { selectedFontName = fam.defaultVariant || fam.variants[0].name; playSfx('ui-tap', true, 0.2); }}
              >
                <span>{fam.label}</span>
                {#if WEB_LIVE_FONTS[fam.defaultVariant || fam.variants[0].name]}
                  <em class="live-dot" title="웹페이지에서 실제 서체로 렌더링됩니다">LIVE</em>
                {:else if cat.id === 'system'}
                  <em class="sys-dot">Windows</em>
                {:else}
                  <em class="app-dot">앱 내장</em>
                {/if}
              </button>
              {#if fam.variants.length > 1}
                <div class="variant-chips">
                  {#each fam.variants as variant}
                    <button
                      type="button"
                      class="v-chip"
                      class:is-on={selectedFontName === variant.name}
                      onmouseenter={() => { previewFontName = variant.name; }}
                      onmouseleave={() => { previewFontName = ''; }}
                      onclick={() => { selectedFontName = variant.name; playSfx('ui-tap', true, 0.18); }}
                    >
                      {variant.chip || variant.name}
                    </button>
                  {/each}
                </div>
              {/if}
            </div>
          {/each}
        {/each}
      </div>
    </div>
  </div>

  <!-- 우측: 실시간 라이브 테마 & 글꼴 미리보기 스테이지 -->
  <div class="atelier-stage" bind:this={stageEl} style={stageStyle()}>
    <div class="stage-meta">
      <span class="stage-chip t-mono">{activeTheme.label} · {darkMode ? 'Dark' : 'Light'}</span>
      <span class="stage-chip">{currentFont}</span>
      {#if !currentLiveCss}
        <span class="stage-note">
          {FONT_CATALOG.find((c) => c.id === 'system')?.families.some((f) => f.variants.some((v) => v.name === currentFont))
            ? 'Windows 기본 글꼴'
            : '앱 설치 시 전용 서체로 즉시 표시'}
        </span>
      {:else}
        <span class="stage-note is-live">실제 SIL OFL 서체 적용 중</span>
      {/if}
    </div>

    <div class="mock-app" class:is-classic={headerStyle === 'classic'}>
      <div class="mock-bar">
        <div class="mock-title">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 17v5M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16h14v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/></svg>
          <strong>Tidy Task</strong>
          {#if headerStyle === 'classic'}
            <span class="mock-classic-icons">새 노트 · 보관 · 휴지통 · 도움말</span>
          {/if}
        </div>
        <div class="mock-pills">
          <span class="mock-dday">✦ D-Day</span>
          <span class="mock-new">+ 새 노트</span>
        </div>
      </div>

      <div class="mock-body" style={currentLiveCss ? `font-family:${currentLiveCss}` : ''}>
        <label class="phrase-box">
          <span class="phrase-lbl">직접 문장을 입력해 서체 느낌을 확인해 보세요</span>
          <input
            type="text"
            class="phrase-input"
            style={currentLiveCss ? `font-family:${currentLiveCss}` : ''}
            bind:value={customPhrase}
            maxlength="60"
          />
        </label>

        <div class="mock-todos">
          <div class="mock-row"><span class="m-pill m-red">오늘</span><span>{customPhrase || '오늘 할 일을 입력해 보세요'}</span></div>
          <div class="mock-row"><span class="m-pill m-grn">D-4</span><span>학급 문집 표지 투표 & 결과 발표</span></div>
          <div class="mock-row"><span class="m-pill m-blu">다음 주</span><span>현장체험학습 조 편성 (모둠 열차)</span></div>
        </div>
      </div>
    </div>

    <div class="quick-ofl">
      <span class="q-lbl">웹에서 바로 써 보는 SIL OFL 대표 서체</span>
      <div class="q-chips">
        {#each ['배달의민족 주아', 'Cafe24 동동', 'Cafe24 쑥쑥', '배달의민족 연성', '리디바탕', '페이퍼로지 B'] as fname}
          <button
            type="button"
            class:is-on={selectedFontName === fname}
            style={`font-family:${WEB_LIVE_FONTS[fname]}`}
            onclick={() => { selectedFontName = fname; playSfx('bubble-pop-1', true, 0.22); }}
          >
            {fname}
          </button>
        {/each}
      </div>
    </div>
  </div>
</div>

<style>
  .atelier-grid {
    display: grid;
    grid-template-columns: minmax(0, 1.05fr) minmax(0, 1fr);
    gap: 24px;
    align-items: start;
  }
  @media (max-width: 960px) {
    .atelier-grid { grid-template-columns: 1fr; }
  }

  .atelier-controls { display: grid; gap: 16px; }
  .ctrl-card {
    background: rgba(255, 255, 255, 0.045);
    border: 1px solid rgba(255, 255, 255, 0.11);
    border-radius: 20px;
    padding: 16px;
    color: #f5f6fa;
  }
  .ctrl-head { display: flex; justify-content: space-between; align-items: center; gap: 10px; margin-bottom: 12px; }
  .ctrl-title { font-size: 14px; font-weight: 700; }
  .font-hint { font-size: 12px; color: rgba(245, 246, 250, 0.56); }

  .mode-pills {
    display: inline-flex; padding: 3px; border-radius: 999px;
    background: rgba(255, 255, 255, 0.08);
  }
  .mode-pills button {
    border: 0; background: transparent; color: rgba(245, 246, 250, 0.72);
    padding: 4px 10px; border-radius: 999px; font-size: 12px; font-weight: 600; cursor: pointer;
  }
  .mode-pills button.is-on { background: #fbbf24; color: #111827; }

  .theme-group { margin-bottom: 10px; }
  .group-lbl { display: block; font-size: 11px; color: rgba(245, 246, 250, 0.52); margin-bottom: 6px; letter-spacing: 0.04em; }
  .swatch-row { display: flex; flex-wrap: wrap; gap: 6px; }
  .swatch {
    display: inline-flex; align-items: center; gap: 6px;
    padding: 5px 9px; border-radius: 999px;
    border: 1px solid rgba(255, 255, 255, 0.12);
    background: rgba(255, 255, 255, 0.04);
    color: rgba(245, 246, 250, 0.86); font-size: 12px; cursor: pointer;
    transition: transform 0.16s var(--ease-app-spring), border-color 0.15s;
  }
  .swatch:hover { transform: translateY(-1px); border-color: rgba(251, 191, 36, 0.6); }
  .swatch.is-on { background: rgba(251, 191, 36, 0.16); border-color: #fbbf24; color: #fff; }
  .sw-dot {
    width: 16px; height: 16px; border-radius: 999px; border: 1.5px solid;
    display: grid; place-items: center; flex-shrink: 0;
  }
  .sw-dot i { width: 7px; height: 7px; border-radius: 999px; display: block; }
  .sw-name { white-space: nowrap; }

  .header-toggle {
    display: flex; justify-content: space-between; align-items: center;
    padding-top: 10px; margin-top: 6px; border-top: 1px solid rgba(255, 255, 255, 0.08);
    font-size: 12.5px; color: rgba(245, 246, 250, 0.72);
  }

  .cat-tabs { display: flex; flex-wrap: wrap; gap: 5px; margin-bottom: 10px; }
  .cat-tabs button {
    border: 1px solid rgba(255, 255, 255, 0.12); background: rgba(255, 255, 255, 0.04);
    color: rgba(245, 246, 250, 0.76); padding: 5px 10px; border-radius: 999px;
    font-size: 12px; font-weight: 600; cursor: pointer;
  }
  .cat-tabs button.is-on { background: #fbbf24; border-color: #fbbf24; color: #111827; }

  .font-scroll { max-height: 248px; overflow-y: auto; display: grid; gap: 4px; padding-right: 4px; }
  .font-cat-label { font-size: 11px; color: #fbbf24; padding: 8px 4px 2px; font-weight: 700; }
  .font-row {
    display: flex; align-items: center; justify-content: space-between; gap: 8px;
    padding: 5px 8px; border-radius: 10px;
    background: rgba(255, 255, 255, 0.03);
  }
  .font-row.is-on { background: rgba(251, 191, 36, 0.14); outline: 1px solid rgba(251, 191, 36, 0.45); }
  .font-fam-btn {
    border: 0; background: transparent; color: #f5f6fa; font-size: 14.5px;
    display: inline-flex; align-items: center; gap: 7px; cursor: pointer; text-align: left;
  }
  .font-fam-btn em {
    font-style: normal; font-family: var(--f-body); font-size: 10px; font-weight: 700;
    padding: 2px 6px; border-radius: 999px;
  }
  .live-dot { background: rgba(52, 211, 153, 0.2); color: #6ee7b7; }
  .app-dot { background: rgba(255, 255, 255, 0.1); color: rgba(255, 255, 255, 0.65); }
  .sys-dot { background: rgba(165, 180, 252, 0.18); color: #c7d2fe; }

  .variant-chips { display: flex; flex-wrap: wrap; gap: 4px; }
  .v-chip {
    border: 1px solid rgba(255, 255, 255, 0.16); background: rgba(255, 255, 255, 0.05);
    color: rgba(245, 246, 250, 0.85); font-size: 11px; padding: 2px 7px; border-radius: 7px; cursor: pointer;
  }
  .v-chip.is-on { background: #fbbf24; border-color: #fbbf24; color: #111827; font-weight: 700; }

  /* 우측 미리보기 스테이지 */
  .atelier-stage {
    background: linear-gradient(155deg, rgba(255, 255, 255, 0.07), rgba(255, 255, 255, 0.02));
    border: 1px solid rgba(255, 255, 255, 0.14);
    border-radius: 24px;
    padding: 20px;
    display: grid;
    gap: 16px;
    view-transition-name: tidy-atelier-stage;
  }
  .stage-meta { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
  .stage-chip {
    font-size: 12px; font-weight: 600; padding: 4px 10px; border-radius: 999px;
    background: rgba(255, 255, 255, 0.1); color: #f5f6fa;
  }
  .stage-note { font-size: 11.5px; color: rgba(245, 246, 250, 0.62); }
  .stage-note.is-live { color: #6ee7b7; font-weight: 600; }

  .mock-app {
    background: var(--at-bg);
    color: var(--at-ink);
    border: 1.5px solid var(--at-border);
    border-radius: 20px;
    overflow: hidden;
    box-shadow: 0 24px 52px rgba(0, 0, 0, 0.42);
    transition: background 0.28s ease, border-color 0.28s ease, color 0.28s ease;
  }
  .mock-bar {
    display: flex; justify-content: space-between; align-items: center;
    padding: 13px 16px;
    background: var(--at-sec);
    border-bottom: 1px solid var(--at-border);
  }
  .mock-title { display: flex; align-items: center; gap: 7px; font-size: 14.5px; }
  .mock-classic-icons { font-size: 12px; opacity: 0.72; margin-left: 4px; }
  .mock-pills { display: flex; gap: 6px; font-size: 11.5px; font-weight: 700; }
  .mock-dday { padding: 4px 10px; border-radius: 999px; background: #e11d48; color: #fff; }
  .mock-new { padding: 4px 10px; border-radius: 999px; background: var(--at-bg); border: 1px solid var(--at-border); color: var(--at-accent); }

  .mock-body { padding: 18px 16px; display: grid; gap: 14px; }
  .phrase-box { display: grid; gap: 6px; }
  .phrase-lbl { font-family: var(--f-body); font-size: 11.5px; color: var(--at-muted); }
  .phrase-input {
    width: 100%; padding: 11px 13px; border-radius: 12px;
    border: 1.5px solid var(--at-border); background: var(--at-sec); color: var(--at-ink);
    font-size: 18px; line-height: 1.35;
  }
  .mock-todos { display: grid; gap: 8px; }
  .mock-row {
    display: flex; align-items: center; gap: 10px;
    padding: 10px 12px; border-radius: 12px;
    background: color-mix(in srgb, var(--at-sec) 55%, var(--at-bg));
    font-size: 15.5px;
  }
  .m-pill {
    font-family: var(--f-body); font-size: 11px; font-weight: 700;
    padding: 3px 9px; border-radius: 999px; flex-shrink: 0;
  }
  .m-red { background: rgba(239, 68, 68, 0.16); color: #ef4444; }
  .m-grn { background: rgba(5, 150, 105, 0.16); color: #059669; }
  .m-blu { background: rgba(59, 130, 246, 0.16); color: #3b82f6; }

  .quick-ofl { display: grid; gap: 8px; }
  .q-lbl { font-size: 12px; color: rgba(245, 246, 250, 0.65); }
  .q-chips { display: flex; flex-wrap: wrap; gap: 7px; }
  .q-chips button {
    padding: 7px 13px; border-radius: 999px;
    border: 1px solid rgba(255, 255, 255, 0.18); background: rgba(255, 255, 255, 0.06);
    color: #fff; font-size: 14px; cursor: pointer;
    transition: transform 0.18s var(--ease-app-spring), background 0.15s;
  }
  .q-chips button.is-on { background: #fbbf24; border-color: #fbbf24; color: #111827; }
</style>
