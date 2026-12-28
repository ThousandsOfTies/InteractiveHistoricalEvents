// HistoryEarthPrototype — HUD・インスペクタ（Lv.1 IN→★→OUT / Lv.2 矢印の顕微鏡）・検索・プリセット制御

(function () {
  const DATA = window.HISTORY_EARTH_DATA;
  const { Engine, formatYear } = window.HistoryEarthEngine;
  const DeepDive = window.HistoryEarthDeepDive;

  const canvas = document.getElementById('earth-canvas');
  const miniCanvas = document.getElementById('minimap-canvas');

  const rollSlider = document.getElementById('roll-slider');
  const rollDegEl = document.getElementById('roll-deg');
  const gizmoRot = document.getElementById('gizmo-rot');
  const btnRollRegion = document.getElementById('btn-roll-region');
  const btnRollField = document.getElementById('btn-roll-field');

  const colorSelect = document.getElementById('color-select');
  const btnScaleSmart = document.getElementById('btn-scale-smart');
  const btnScaleLinear = document.getElementById('btn-scale-linear');
  const btnBridge = document.getElementById('btn-bridge');
  const btnTheme = document.getElementById('btn-theme');
  const btnBands = document.getElementById('btn-bands');
  const btnPlay = document.getElementById('btn-play');
  const btnLegend = document.getElementById('btn-legend');
  const legendPop = document.getElementById('legend-popover');

  const altLevelEl = document.getElementById('alt-level');
  const altRangeEl = document.getElementById('alt-range');

  const presetBar = document.getElementById('preset-bar');
  const bridgeBanner = document.getElementById('bridge-banner');
  const bridgeBannerText = document.getElementById('bridge-banner-text');

  const inspector = document.getElementById('inspector');
  const inspIcon = document.getElementById('insp-icon');
  const inspYear = document.getElementById('insp-year');
  const inspTitle = document.getElementById('insp-title');
  const inspTags = document.getElementById('insp-tags');
  const inspBody = document.getElementById('insp-body');
  const inspExpand = document.getElementById('insp-expand');
  const inspClose = document.getElementById('insp-close');

  const searchInput = document.getElementById('search-input');
  const searchResults = document.getElementById('search-results');

  let inspectorWide = false;
  let renderToken = 0;

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function safeUrl(url) {
    const s = String(url || '').trim();
    if (s.startsWith('https://') || s.startsWith('http://')) return s;
    return '#';
  }

  function syncRightInset() {
    if (!inspector.classList.contains('open')) {
      engine.setRightInset(0);
      return;
    }
    if (window.innerWidth > 1060) {
      engine.setRightInset(inspectorWide ? 488 : 364);
    } else if (window.innerWidth > 900) {
      engine.setRightInset(364);
    } else {
      engine.setRightInset(0);
    }
  }

  const engine = new Engine(canvas, miniCanvas, {
    onFrame(alt, rollDeg) {
      altLevelEl.textContent = alt.label;
      altRangeEl.textContent = `${formatYear(alt.y0)} 〜 ${formatYear(alt.y1)}（幅 約${Math.round(alt.span)}年）`;
      const rInt = Math.round(rollDeg);
      rollDegEl.textContent = `${rInt}°`;
      if (document.activeElement !== rollSlider) rollSlider.value = String(rInt);
      if (gizmoRot) gizmoRot.setAttribute('transform', `rotate(${rInt})`);
      btnRollRegion.classList.toggle('active', rInt < 20);
      btnRollField.classList.toggle('active', rInt > 70);
    },
    onSelect(sel, hopInfo) {
      renderInspector(sel, hopInfo);
    },
    onBridgeState(on, a, b, path) {
      btnBridge.classList.toggle('gold-active', on);
      if (!on) {
        bridgeBanner.classList.remove('show');
        return;
      }
      bridgeBanner.classList.add('show');
      if (!a) {
        bridgeBannerText.textContent = '🔗 2点つなぎ：1つ目のイベントをクリックしてください（例：綿織物、60進法、石炭など）';
      } else if (!b) {
        const evA = engine.eventMap[a];
        bridgeBannerText.textContent = `🔗 起点「${evA.icon} ${evA.name}」を選択済み → 2つ目のイベントをクリックしてください`;
      } else if (path) {
        const evA = engine.eventMap[a];
        const evB = engine.eventMap[b];
        bridgeBannerText.textContent = `🎱 「${evA.name}」→「${evB.name}」を ${path.orderedLinks.length} 跳ねで発見！`;
      } else {
        bridgeBannerText.textContent = 'この2点は直接の経路が見つかりませんでした。別の組み合わせをお試しください。';
      }
    },
    onPlayState(playing, year) {
      btnPlay.textContent = playing ? `⏸ ${formatYear(year)}` : '▶ 時間再生';
      btnPlay.classList.toggle('gold-active', playing);
    },
  });

  // ---- プリセット生成 ----
  DATA.PRESETS.forEach((p, idx) => {
    const btn = document.createElement('button');
    btn.className = 'preset-chip' + (idx === 0 ? ' active' : '');
    btn.textContent = p.label;
    btn.title = p.hint;
    btn.addEventListener('click', () => {
      document.querySelectorAll('.preset-chip').forEach(c => c.classList.remove('active'));
      btn.classList.add('active');
      engine.setBridgeMode(false);
      engine.setRoll(p.roll);
      engine.flyToYears(p.start, p.end);
      if (p.path) {
        engine.runBridge(p.path[0], p.path[1]);
      } else if (p.select) {
        engine.selectEvent(p.select, true);
      } else {
        engine.clearSelection();
      }
    });
    presetBar.appendChild(btn);
  });

  // ---- コントロールイベント ----
  rollSlider.addEventListener('input', () => {
    engine.setRoll(Number(rollSlider.value), true);
  });
  btnRollRegion.addEventListener('click', () => engine.setRoll(0));
  btnRollField.addEventListener('click', () => engine.setRoll(90));

  colorSelect.addEventListener('change', () => engine.setColorMode(colorSelect.value));

  btnScaleSmart.addEventListener('click', () => {
    engine.setScaleMode('smart');
    btnScaleSmart.classList.add('active');
    btnScaleLinear.classList.remove('active');
  });
  btnScaleLinear.addEventListener('click', () => {
    engine.setScaleMode('linear');
    btnScaleLinear.classList.add('active');
    btnScaleSmart.classList.remove('active');
  });

  btnBridge.addEventListener('click', () => {
    engine.setBridgeMode(!engine.bridgeMode);
  });

  document.getElementById('bridge-cancel').addEventListener('click', () => {
    engine.setBridgeMode(false);
    engine.clearSelection();
  });

  btnTheme.addEventListener('click', () => {
    const next = engine.theme === 'dark' ? 'light' : 'dark';
    engine.setTheme(next);
    document.body.classList.toggle('light', next === 'light');
    btnTheme.textContent = next === 'dark' ? '☀️ 地図帳' : '🌌 宇宙';
  });

  btnBands.addEventListener('click', () => {
    const next = !engine.showBands;
    engine.setShowBands(next);
    btnBands.classList.toggle('active', next);
  });

  btnPlay.addEventListener('click', () => engine.togglePlay());

  document.getElementById('btn-zoom-in').addEventListener('click', () => engine.zoomBy(0.55));
  document.getElementById('btn-zoom-out').addEventListener('click', () => engine.zoomBy(1.8));
  document.getElementById('btn-zoom-all').addEventListener('click', () => engine.flyToYears(-3500, 2026));

  btnLegend.addEventListener('click', () => legendPop.classList.toggle('open'));
  document.addEventListener('click', (e) => {
    if (!e.target.closest('#legend-popover') && !e.target.closest('#btn-legend')) {
      legendPop.classList.remove('open');
    }
    if (!e.target.closest('.search-wrap')) {
      searchResults.classList.remove('open');
    }
  });

  if (inspExpand) {
    inspExpand.addEventListener('click', () => {
      inspectorWide = !inspectorWide;
      inspector.classList.toggle('wide', inspectorWide);
      inspExpand.classList.toggle('active', inspectorWide);
      syncRightInset();
    });
  }

  inspClose.addEventListener('click', () => {
    engine.setBridgeMode(false);
    engine.clearSelection();
  });

  window.addEventListener('resize', syncRightInset);

  // ---- 検索 ----
  const searchPool = [
    ...DATA.EVENTS.map(e => ({ kind: 'event', id: e.id, icon: e.icon, name: e.name, sub: e.displayYear, text: `${e.name} ${e.tagline} ${e.summary}` })),
    ...DATA.BANDS.map(b => ({ kind: 'band', id: b.id, icon: '▬', name: b.name, sub: `${formatYear(b.start)}〜`, text: `${b.name} ${b.startReason} ${b.endReason}` })),
  ];

  searchInput.addEventListener('input', () => {
    const q = searchInput.value.trim().toLowerCase();
    if (!q) {
      searchResults.classList.remove('open');
      return;
    }
    const hits = searchPool.filter(x => x.text.toLowerCase().includes(q)).slice(0, 10);
    searchResults.innerHTML = '';
    if (!hits.length) {
      searchResults.innerHTML = '<div class="search-item">該当なし</div>';
    } else {
      hits.forEach(h => {
        const div = document.createElement('div');
        div.className = 'search-item';
        div.innerHTML = `<span>${esc(h.icon)}</span><span>${esc(h.name)}</span><small>${esc(h.sub)}</small>`;
        div.addEventListener('click', () => {
          searchResults.classList.remove('open');
          searchInput.value = '';
          if (h.kind === 'event') {
            const ev = engine.eventMap[h.id];
            const margin = ev.year > 1750 ? 90 : ev.year > 1000 ? 250 : 600;
            engine.flyToYears(ev.year - margin, ev.year + margin);
            engine.selectEvent(h.id, true);
          } else {
            const b = engine.bandMap[h.id];
            engine.flyToYears(b.start, b.end);
            engine.selectBand(h.id);
          }
        });
        searchResults.appendChild(div);
      });
    }
    searchResults.classList.add('open');
  });

  // ---- インスペクタ描画 ----
  function renderInspector(sel, hopInfo) {
    const token = ++renderToken;

    if (!sel) {
      inspector.classList.remove('open');
      syncRightInset();
      return;
    }
    inspector.classList.add('open');
    inspector.classList.toggle('wide', inspectorWide);
    if (inspExpand) inspExpand.classList.toggle('active', inspectorWide);
    syncRightInset();
    inspBody.innerHTML = '';
    inspTags.innerHTML = '';
    inspBody.scrollTop = 0;

    if (sel.kind === 'event') {
      renderEventLv1(sel.id);
    } else if (sel.kind === 'link') {
      renderLinkLv2(sel.link, sel.returnEventId, token);
    } else if (sel.kind === 'event-deep') {
      renderEventDeepLv2(sel.id, token);
    } else if (sel.kind === 'boundary') {
      renderBoundary(sel.id, sel.edge);
    } else if (sel.kind === 'band') {
      renderBand(sel.id);
    } else if (sel.kind === 'bridge') {
      renderBridge(sel);
    }
  }

  // ---- Lv.1：IN → ★焦点 → OUT パイプライン ----
  function renderEventLv1(eventId) {
    const ev = engine.eventMap[eventId];
    if (!ev) return;
    const reg = engine.regionMap[ev.region];
    const fld = engine.fieldMap[ev.field];

    inspIcon.textContent = ev.icon;
    inspYear.textContent = `${ev.displayYear} ／ 関係の俯瞰（Lv.1）`;
    inspTitle.textContent = ev.name;
    inspTags.innerHTML = `
      <span class="tag-pill" style="border-color:${esc(reg.color)}">${esc(reg.label)}</span>
      <span class="tag-pill" style="border-color:${esc(fld.color)}">${esc(fld.label)}</span>
    `;

    const upLinks = engine.inLinks[ev.id] || [];
    const downLinks = engine.outLinks[ev.id] || [];

    // 1. IN セクション
    if (upLinks.length) {
      inspBody.appendChild(buildCausalSection(
        `⬆️ IN（ここをもたらした矢印・${upLinks.length}件）`,
        'is-in',
        upLinks,
        'from',
        ev.id,
        true
      ));
      inspBody.insertAdjacentHTML('beforeend', '<div class="flow-connector" aria-hidden="true">↓</div>');
    }

    // 2. ★ 焦点カード（左太線なし・均一角丸枠）
    const focusCard = document.createElement('div');
    focusCard.className = 'focus-card';
    focusCard.innerHTML = `
      <div class="focus-card-head">
        <span>★ 焦点の出来事</span>
        <small>${esc(ev.displayYear)}</small>
      </div>
      <div class="insp-tagline">${esc(ev.tagline)}</div>
      <div class="insp-summary">${esc(ev.summary)}</div>
      <div class="insp-highlight"><b>💡 ビリヤード視点：</b>${esc(ev.highlight)}</div>
      <div class="insp-actions">
        <button class="ctrl-btn gold-active" id="act-replay">🎱 衝撃再生</button>
        <button class="ctrl-btn" id="act-zoom">🔍 ズーム</button>
        <button class="ctrl-btn" id="act-bridge">🔗 つなぐ</button>
      </div>
      <button class="deep-entry-btn" id="act-event-deep">📖 この出来事の背景を深掘り ▸</button>
    `;
    inspBody.appendChild(focusCard);

    focusCard.querySelector('#act-replay').addEventListener('click', () => engine.triggerBilliard(ev.id));
    focusCard.querySelector('#act-zoom').addEventListener('click', () => {
      const margin = ev.year > 1750 ? 55 : ev.year > 1000 ? 180 : 450;
      engine.flyToYears(ev.year - margin, ev.year + margin);
    });
    focusCard.querySelector('#act-bridge').addEventListener('click', () => {
      engine.setBridgeMode(true);
      engine.selectEvent(ev.id, false);
    });
    focusCard.querySelector('#act-event-deep').addEventListener('click', () => {
      engine.selectEventDeep(ev.id);
    });

    // 3. OUT セクション
    if (downLinks.length) {
      inspBody.insertAdjacentHTML('beforeend', '<div class="flow-connector" aria-hidden="true">↓</div>');
      inspBody.appendChild(buildCausalSection(
        `⬇️ OUT（ここから跳ねた矢印・${downLinks.length}件）`,
        'is-out',
        downLinks,
        'to',
        ev.id,
        false
      ));
    }

    inspBody.insertAdjacentHTML(
      'beforeend',
      '<div class="lv1-footer-note">矢印カード（または年表上の矢印ラベル）を押すと「間のつながり」へ1段潜ります</div>'
    );
  }

  function buildCausalSection(title, toneClass, links, otherProp, returnEventId, isIn) {
    const sec = document.createElement('div');
    sec.className = 'pipeline-sec';
    sec.innerHTML = `
      <div class="pipeline-sec-title ${toneClass}">
        <span>${esc(title)}</span>
      </div>
    `;
    links.forEach(l => {
      const other = engine.eventMap[l[otherProp]];
      if (!other) return;
      const lt = DATA.LINK_TYPES[l.type] || DATA.LINK_TYPES.enable;
      const card = document.createElement('div');
      card.className = `causal-card ${isIn ? 'is-in' : 'is-out'}`;
      card.setAttribute('role', 'button');
      card.setAttribute('tabindex', '0');
      card.innerHTML = `
        <div class="causal-card-top">
          <span class="causal-card-title">${esc(other.icon)} ${esc(other.name)}</span>
          <span class="causal-open-label">深掘り ▸</span>
        </div>
        <div class="causal-card-mid">
          <span class="rel-verb" style="background:${esc(lt.color)};margin-left:0">${esc(l.verb)}</span>
          <span class="causal-note">${esc(l.note)}</span>
        </div>
        <div class="causal-card-foot">
          <small style="color:var(--muted);font-size:10.5px">${esc(other.displayYear)}</small>
          <button type="button" class="jump-btn" title="${esc(other.name)}へ焦点を移す">↗ ${esc(other.name)}へ移動</button>
        </div>
      `;
      card.addEventListener('click', () => engine.selectLink(l, returnEventId));
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          engine.selectLink(l, returnEventId);
        }
      });
      card.querySelector('.jump-btn').addEventListener('click', (e) => {
        e.stopPropagation();
        const margin = other.year > 1750 ? 90 : other.year > 1000 ? 250 : 600;
        engine.flyToYears(other.year - margin, other.year + margin);
        engine.selectEvent(other.id, true);
      });
      sec.appendChild(card);
    });
    return sec;
  }

  // ---- Lv.2：矢印の顕微鏡（A ──▶ B） ----
  function renderLinkLv2(link, returnEventId, token) {
    const fromEv = engine.eventMap[link.from];
    const toEv = engine.eventMap[link.to];
    if (!fromEv || !toEv) return;
    const retEv = engine.eventMap[returnEventId] || fromEv;
    const lt = DATA.LINK_TYPES[link.type] || DATA.LINK_TYPES.enable;
    const hint = DeepDive.getHintForLink(fromEv, toEv, link);
    const cacheKey = `link:${link.from}->${link.to}`;

    inspIcon.textContent = '🔎';
    inspYear.textContent = `${fromEv.displayYear} → ${toEv.displayYear}`;
    inspTitle.textContent = `${fromEv.name} → ${toEv.name}`;
    inspTags.innerHTML = `
      <span class="tag-pill" style="border-color:${esc(lt.color)}">${esc(lt.label)}</span>
      <span class="tag-pill" style="border-color:${esc(lt.color)}">${esc(link.verb)}</span>
    `;

    // 戻るパンくずバー
    const drillBar = document.createElement('div');
    drillBar.className = 'drill-bar';
    drillBar.innerHTML = `
      <button type="button" class="drill-back-btn" id="btn-drill-back">← ${esc(retEv.icon)} ${esc(retEv.name)}へ戻る</button>
      <span class="drill-badge">Lv.2 矢印の顕微鏡</span>
    `;
    inspBody.appendChild(drillBar);
    drillBar.querySelector('#btn-drill-back').addEventListener('click', () => {
      engine.selectEvent(retEv.id, false);
    });

    // 因果ヒーローカード
    const hero = document.createElement('div');
    hero.className = 'link-hero';
    hero.innerHTML = `
      <div class="link-hero-pair">
        <span>${esc(fromEv.icon)} ${esc(fromEv.name)}</span>
        <span class="link-hero-arrow">──▶</span>
        <span>${esc(toEv.icon)} ${esc(toEv.name)}</span>
      </div>
      <div class="link-hero-note">${esc(link.note)}</div>
      <div class="link-hero-actions">
        <button type="button" class="ctrl-btn mini gold-active" id="btn-link-pulse">🎱 玉を飛ばす</button>
        <button type="button" class="ctrl-btn mini" id="btn-link-from">↗ ${esc(fromEv.name)}</button>
        <button type="button" class="ctrl-btn mini" id="btn-link-to">↗ ${esc(toEv.name)}</button>
      </div>
    `;
    inspBody.appendChild(hero);

    hero.querySelector('#btn-link-pulse').addEventListener('click', () => engine.triggerLinkPulse(link));
    hero.querySelector('#btn-link-from').addEventListener('click', () => engine.selectEvent(fromEv.id, true));
    hero.querySelector('#btn-link-to').addEventListener('click', () => engine.selectEvent(toEv.id, true));

    // 主役：AI解説＋質問ブロック
    const aiBlock = buildAiDeepBlock({
      title: '🤖 この2つがどう繋がったか',
      cacheKey,
      contextLabel: `${fromEv.name}（${fromEv.displayYear}）→ ${toEv.name}（${toEv.displayYear}） [${link.verb}]`,
      contextSummary: `${fromEv.summary} / ${link.note} / ${toEv.summary}`,
      placeholder: 'このつながりについて質問…',
      loadInitial: () => DeepDive.fetchLinkBridge(fromEv, toEv, link),
      token,
    });
    inspBody.appendChild(aiBlock);

    // 控えめな補足資料（必要なときだけ開く・遅延取得）
    inspBody.appendChild(buildSupplementSection(hint.wikiQuery, hint.ytQuery, token));
  }

  // ---- Lv.2：出来事本人の背景深掘り ----
  function renderEventDeepLv2(eventId, token) {
    const ev = engine.eventMap[eventId];
    if (!ev) return;
    const reg = engine.regionMap[ev.region];
    const fld = engine.fieldMap[ev.field];
    const hint = DeepDive.getHintForEvent(ev);
    const cacheKey = `event:${ev.id}`;
    const upLinks = engine.inLinks[ev.id] || [];
    const downLinks = engine.outLinks[ev.id] || [];

    inspIcon.textContent = ev.icon;
    inspYear.textContent = `${ev.displayYear} ／ 背景の深掘り`;
    inspTitle.textContent = ev.name;
    inspTags.innerHTML = `
      <span class="tag-pill" style="border-color:${esc(reg.color)}">${esc(reg.label)}</span>
      <span class="tag-pill" style="border-color:${esc(fld.color)}">${esc(fld.label)}</span>
    `;

    const drillBar = document.createElement('div');
    drillBar.className = 'drill-bar';
    drillBar.innerHTML = `
      <button type="button" class="drill-back-btn" id="btn-drill-back">← ${esc(ev.icon)} ${esc(ev.name)}へ戻る</button>
      <span class="drill-badge">Lv.2 背景の深掘り</span>
    `;
    inspBody.appendChild(drillBar);
    drillBar.querySelector('#btn-drill-back').addEventListener('click', () => {
      engine.selectEvent(ev.id, false);
    });

    const aiBlock = buildAiDeepBlock({
      title: '🤖 この出来事の背景と意義',
      cacheKey,
      contextLabel: `${ev.name}（${ev.displayYear}）`,
      contextSummary: `${ev.tagline} / ${ev.summary} / ${ev.highlight}`,
      placeholder: 'この出来事について質問…',
      loadInitial: () => DeepDive.fetchEventBackground(ev, upLinks, downLinks),
      token,
    });
    inspBody.appendChild(aiBlock);

    inspBody.appendChild(buildSupplementSection(hint.wikiQuery, hint.ytQuery, token));
  }

  // ---- 共通：AI解説ステップ＋質問チップ＋対話ブロック ----
  function buildAiDeepBlock({ title, cacheKey, contextLabel, contextSummary, placeholder, loadInitial, token }) {
    const card = document.createElement('div');
    card.className = 'ai-card';
    card.innerHTML = `
      <div class="ai-card-head">
        <span class="ai-card-title">${esc(title)}</span>
        <span class="ai-source-badge" data-role="badge">読み込み中…</span>
      </div>
      <div class="bridge-steps" data-role="steps">
        <div class="ai-loading">解説を整理しています…</div>
      </div>
      <div class="q-chips" data-role="chips"></div>
      <div class="qa-list" data-role="qa-list"></div>
      <form class="qa-form" data-role="form">
        <input type="text" class="qa-input" placeholder="${esc(placeholder)}" autocomplete="off" />
        <button type="submit" class="qa-send">送信</button>
      </form>
    `;

    const badgeEl = card.querySelector('[data-role="badge"]');
    const stepsEl = card.querySelector('[data-role="steps"]');
    const chipsEl = card.querySelector('[data-role="chips"]');
    const qaListEl = card.querySelector('[data-role="qa-list"]');
    const formEl = card.querySelector('[data-role="form"]');
    const inputEl = formEl.querySelector('.qa-input');
    const sendBtn = formEl.querySelector('.qa-send');

    let busy = false;

    function setBusy(on) {
      busy = on;
      sendBtn.disabled = on;
      inputEl.disabled = on;
      card.querySelectorAll('.q-chip').forEach(c => { c.disabled = on; });
    }

    function appendQaEntry(entry) {
      const u = document.createElement('div');
      u.className = 'qa-user';
      u.textContent = entry.q;
      qaListEl.appendChild(u);

      const a = document.createElement('div');
      a.className = 'qa-ai' + (entry.error ? ' is-error' : '');
      a.textContent = entry.a;

      if (entry.nextQuestions && entry.nextQuestions.length) {
        const nextWrap = document.createElement('div');
        nextWrap.className = 'qa-next';
        entry.nextQuestions.forEach(nq => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'q-chip';
          btn.textContent = `↪ ${nq}`;
          btn.addEventListener('click', () => handleAsk(nq));
          nextWrap.appendChild(btn);
        });
        a.appendChild(nextWrap);
      }
      qaListEl.appendChild(a);
    }

    // 既存会話履歴の復元
    DeepDive.getQaHistory(cacheKey).forEach(appendQaEntry);

    async function handleAsk(question) {
      const q = String(question || '').trim();
      if (!q || busy) return;
      inputEl.value = '';
      setBusy(true);

      const loadingEl = document.createElement('div');
      loadingEl.className = 'ai-loading';
      loadingEl.textContent = `「${q}」について考えています…`;
      qaListEl.appendChild(loadingEl);
      inspBody.scrollTop = inspBody.scrollHeight;

      const entry = await DeepDive.askFollowUp(cacheKey, contextLabel, contextSummary, q);
      if (token !== renderToken) return;
      loadingEl.remove();
      appendQaEntry(entry);
      setBusy(false);
      inspBody.scrollTop = inspBody.scrollHeight;
    }

    formEl.addEventListener('submit', (e) => {
      e.preventDefault();
      handleAsk(inputEl.value);
    });

    // 初期ステップを非同期取得
    Promise.resolve(loadInitial()).then(data => {
      if (token !== renderToken) return;
      badgeEl.textContent = data.source === 'gemini'
        ? 'AI解説'
        : data.source === 'local'
          ? '要約解説'
          : '基本メモ';

      stepsEl.innerHTML = '';
      (data.steps || []).forEach((s, idx) => {
        const row = document.createElement('div');
        row.className = 'bridge-step';
        row.innerHTML = `
          <span class="bridge-step-num">${idx + 1}</span>
          <span>${esc(s)}</span>
        `;
        stepsEl.appendChild(row);
      });

      chipsEl.innerHTML = '';
      (data.questions || []).forEach(q => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'q-chip';
        btn.textContent = q;
        btn.addEventListener('click', () => handleAsk(q));
        chipsEl.appendChild(btn);
      });
    });

    return card;
  }

  // ---- 共通：控えめな補足資料（初期閉・展開時に遅延取得） ----
  function buildSupplementSection(wikiQuery, ytQuery, token) {
    const sec = document.createElement('div');
    sec.className = 'supp-section';
    sec.innerHTML = '<div class="supp-title">補足資料（必要なときだけ開く）</div>';

    // Wikipedia 折りたたみ
    const wikiDet = document.createElement('details');
    wikiDet.className = 'supp-details';
    wikiDet.innerHTML = `
      <summary>🖼️ Wikipedia図版・概要</summary>
      <div class="supp-body" data-role="body"><div class="supp-empty">読み込み中…</div></div>
    `;
    let wikiLoaded = false;
    wikiDet.addEventListener('toggle', async () => {
      if (!wikiDet.open || wikiLoaded) return;
      wikiLoaded = true;
      const body = wikiDet.querySelector('[data-role="body"]');
      const res = await DeepDive.fetchWikipedia(wikiQuery);
      if (token !== renderToken) return;
      body.innerHTML = '';
      if (res.error || !res.items.length) {
        body.innerHTML = `
          <div class="supp-empty">該当する要約が見つかりませんでした。</div>
          <a class="ext-link" href="${esc(safeUrl(res.searchUrl))}" target="_blank" rel="noopener noreferrer">Wikipediaで「${esc(wikiQuery)}」を検索 ↗</a>
        `;
        return;
      }
      res.items.forEach(item => {
        const div = document.createElement('div');
        div.className = 'wiki-item';
        div.innerHTML = `
          ${item.thumbnail ? `<img class="wiki-thumb" src="${esc(safeUrl(item.thumbnail))}" alt="${esc(item.title)}" loading="lazy" />` : ''}
          <div class="wiki-meta">
            <div class="wiki-title">${esc(item.title)}</div>
            <div class="wiki-extract">${esc(item.extract || '記事ページで詳細を確認できます。')}</div>
            <a class="ext-link" href="${esc(safeUrl(item.url))}" target="_blank" rel="noopener noreferrer">Wikipediaを読む ↗</a>
          </div>
        `;
        body.appendChild(div);
      });
    });
    sec.appendChild(wikiDet);

    // YouTube 折りたたみ
    const ytDet = document.createElement('details');
    ytDet.className = 'supp-details';
    ytDet.innerHTML = `
      <summary>🎬 関連YouTube動画</summary>
      <div class="supp-body" data-role="body"><div class="supp-empty">読み込み中…</div></div>
    `;
    let ytLoaded = false;
    ytDet.addEventListener('toggle', async () => {
      if (!ytDet.open || ytLoaded) return;
      ytLoaded = true;
      const body = ytDet.querySelector('[data-role="body"]');
      const res = await DeepDive.fetchYouTube(ytQuery);
      if (token !== renderToken) return;
      body.innerHTML = '';
      if (res.error || !res.videos.length) {
        body.innerHTML = `
          <div class="supp-empty">${res.error ? '動画プロキシへ接続できませんでした（GitHub Pages / localhost:3000 で有効）。' : '関連動画が見つかりませんでした。'}</div>
          <a class="ext-link" href="${esc(safeUrl(res.searchUrl))}" target="_blank" rel="noopener noreferrer">YouTubeで「${esc(ytQuery)}」を検索 ↗</a>
        `;
        return;
      }
      res.videos.forEach(v => {
        const item = document.createElement('div');
        item.className = 'yt-item';
        const videoUrl = `https://www.youtube.com/watch?v=${encodeURIComponent(v.id)}`;
        const thumbUrl = safeUrl(v.thumbnail || `https://i.ytimg.com/vi/${encodeURIComponent(v.id)}/mqdefault.jpg`);
        item.innerHTML = `
          <div class="yt-row" data-role="toggle-play" title="クリックでミニ再生">
            <img class="yt-thumb" src="${esc(thumbUrl)}" alt="${esc(v.title)}" loading="lazy" />
            <div class="yt-meta">
              <div class="yt-title">${esc(v.title)}</div>
              <div class="yt-channel">${esc(v.channel || '')}</div>
            </div>
          </div>
          <div class="yt-actions">
            <button type="button" class="jump-btn" data-role="btn-play">▶ ミニ再生</button>
            <a class="ext-link" style="margin-top:0" href="${esc(videoUrl)}" target="_blank" rel="noopener noreferrer">YouTubeで開く ↗</a>
          </div>
          <div data-role="player-slot"></div>
        `;
        const slot = item.querySelector('[data-role="player-slot"]');
        const playBtn = item.querySelector('[data-role="btn-play"]');
        const toggleEmbed = () => {
          if (slot.firstChild) {
            slot.innerHTML = '';
            playBtn.textContent = '▶ ミニ再生';
          } else {
            const wrap = document.createElement('div');
            wrap.className = 'yt-embed-wrap';
            const iframe = document.createElement('iframe');
            iframe.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(v.id)}?rel=0`;
            iframe.title = v.title || 'YouTube video';
            iframe.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture';
            iframe.allowFullscreen = true;
            wrap.appendChild(iframe);
            slot.appendChild(wrap);
            playBtn.textContent = '■ 閉じる';
          }
        };
        item.querySelector('[data-role="toggle-play"]').addEventListener('click', toggleEmbed);
        playBtn.addEventListener('click', toggleEmbed);
        body.appendChild(item);
      });
    });
    sec.appendChild(ytDet);

    return sec;
  }

  // ---- 帯の境目 ----
  function renderBoundary(bandId, edge) {
    const b = engine.bandMap[bandId];
    if (!b) return;
    const isStart = edge === 'start';
    const yr = isStart ? b.start : b.end;
    const reg = engine.regionMap[b.region];
    const fld = engine.fieldMap[b.field];

    inspIcon.textContent = isStart ? '🌅' : '⚡';
    inspYear.textContent = `${formatYear(yr)} — 帯の${isStart ? '始まり' : '終わり'}`;
    inspTitle.textContent = `${b.name}（${isStart ? '開始' : '終了'}の境目）`;
    inspTags.innerHTML = `
      <span class="tag-pill" style="border-color:${esc(reg.color)}">${esc(reg.label)}</span>
      <span class="tag-pill" style="border-color:${esc(fld.color)}">${esc(fld.label)}</span>
    `;

    inspBody.insertAdjacentHTML('beforeend', `
      <div class="insp-tagline">歴史が動いた瞬間：なぜここで帯が切り替わった？</div>
      <div class="insp-summary">${esc(isStart ? b.startReason : b.endReason)}</div>
      <div class="insp-highlight"><b>🧭 子どもと眺めるヒント：</b>上の「地域↔分野」スライダーを回すと、この年（${esc(formatYear(yr))}）に他の分野で何が同時進行していたかが一気に見えます！</div>
      <div class="insp-actions">
        <button class="ctrl-btn" id="act-zoom-b">🔍 この境目にズーム</button>
        <button class="ctrl-btn" id="act-flip">🔄 軸を回して見る</button>
      </div>
    `);

    document.getElementById('act-zoom-b').addEventListener('click', () => {
      const margin = yr > 1750 ? 60 : yr > 1000 ? 180 : 400;
      engine.flyToYears(yr - margin, yr + margin);
    });
    document.getElementById('act-flip').addEventListener('click', () => {
      engine.setRoll(engine.targetRollDeg < 45 ? 90 : 0);
    });

    const windowYr = yr > 1750 ? 35 : yr > 1000 ? 120 : 300;
    const nearby = DATA.EVENTS
      .filter(e => Math.abs(e.year - yr) <= windowYr)
      .sort((a, c) => Math.abs(a.year - yr) - Math.abs(c.year - yr))
      .slice(0, 6);

    if (nearby.length) {
      const sec = document.createElement('div');
      sec.className = 'rel-section';
      sec.innerHTML = `<h4>🌐 この境目の前後（±${windowYr}年）に起きていたこと</h4><div class="rel-list"></div>`;
      const list = sec.querySelector('.rel-list');
      nearby.forEach(ev => {
        const diff = ev.year - yr;
        const diffTxt = diff === 0 ? '同年' : diff > 0 ? `${diff}年後` : `${Math.abs(diff)}年前`;
        const card = document.createElement('button');
        card.className = 'rel-card';
        card.innerHTML = `
          <div class="rel-card-top">
            <span>${esc(ev.icon)} ${esc(ev.name)}</span>
            <span class="rel-verb" style="background:#38bdf8">${esc(diffTxt)}</span>
          </div>
          <div class="rel-note">${esc(ev.tagline)}</div>
        `;
        card.addEventListener('click', () => engine.selectEvent(ev.id, true));
        list.appendChild(card);
      });
      inspBody.appendChild(sec);
    }
  }

  // ---- 状態帯（左太線なし・均一角丸枠） ----
  function renderBand(bandId) {
    const b = engine.bandMap[bandId];
    if (!b) return;
    const reg = engine.regionMap[b.region];
    const fld = engine.fieldMap[b.field];
    inspIcon.textContent = '▬';
    inspYear.textContent = `${formatYear(b.start)} 〜 ${formatYear(b.end)}（約${b.end - b.start}年間）`;
    inspTitle.textContent = b.name;
    inspTags.innerHTML = `
      <span class="tag-pill" style="border-color:${esc(reg.color)}">${esc(reg.label)}</span>
      <span class="tag-pill" style="border-color:${esc(fld.color)}">${esc(fld.label)}</span>
    `;
    inspBody.insertAdjacentHTML('beforeend', `
      <div class="insp-highlight"><b>🌅 始まり（${esc(formatYear(b.start))}）：</b>${esc(b.startReason)}</div>
      <div class="insp-highlight-end"><b>⚡ 終わり（${esc(formatYear(b.end))}）：</b>${esc(b.endReason)}</div>
      <div class="insp-actions">
        <button class="ctrl-btn" id="act-band-start">🌅 始まりの境目を見る</button>
        <button class="ctrl-btn" id="act-band-end">⚡ 終わりの境目を見る</button>
      </div>
    `);
    document.getElementById('act-band-start').addEventListener('click', () => engine.selectBoundary(b.id, 'start'));
    document.getElementById('act-band-end').addEventListener('click', () => engine.selectBoundary(b.id, 'end'));
  }

  // ---- 2点つなぎ ----
  function renderBridge(sel) {
    const evA = engine.eventMap[sel.a];
    const evB = engine.eventMap[sel.b];
    inspIcon.textContent = '🎱';
    inspYear.textContent = '2点つなぎ・ビリヤード連鎖';
    inspTitle.textContent = `${evA.name} → ${evB.name}`;
    if (!sel.path) {
      inspBody.innerHTML = '<div class="insp-summary">この2点を結ぶ登録済み経路が見つかりませんでした。</div>';
      return;
    }
    inspBody.insertAdjacentHTML('beforeend', `
      <div class="insp-tagline">${sel.path.orderedLinks.length} 回の衝突（跳ね）で繋がっています！</div>
      <div class="insp-actions">
        <button class="ctrl-btn gold-active" id="act-replay-path">🎱 連鎖を再生</button>
        <button class="ctrl-btn" id="act-fit-path">🔍 全体が入る縮尺へ</button>
      </div>
    `);
    document.getElementById('act-replay-path').addEventListener('click', () => engine.runBridge(sel.a, sel.b));
    document.getElementById('act-fit-path').addEventListener('click', () => {
      const yrs = sel.path.ordered.map(id => engine.eventMap[id].year);
      engine.flyToYears(Math.min(...yrs) - 80, Math.max(...yrs) + 80);
    });

    const sec = document.createElement('div');
    sec.className = 'rel-section';
    sec.innerHTML = '<h4>連鎖のステップ（矢印を押すとそのつながりを深掘り）</h4><div class="rel-list"></div>';
    const list = sec.querySelector('.rel-list');
    sel.path.ordered.forEach((id, i) => {
      const ev = engine.eventMap[id];
      const link = sel.path.orderedLinks[i];
      const card = document.createElement('button');
      card.className = 'rel-card';
      const lt = link ? (DATA.LINK_TYPES[link.type] || DATA.LINK_TYPES.enable) : null;
      const verbColor = lt ? (lt.color === '#f59e0b' && engine.theme === 'light' ? '#b45309' : lt.color) : '';
      card.innerHTML = `
        <div class="rel-card-top">
          <span>${i + 1}. ${esc(ev.icon)} ${esc(ev.name)}</span>
          <small style="color:var(--muted);margin-left:auto">${esc(ev.displayYear)}</small>
        </div>
        ${link ? `<div class="rel-note"><span style="color:${esc(verbColor)};font-weight:700">↓ ${esc(link.verb)}</span>：${esc(link.note)}</div>` : `<div class="rel-note">${esc(ev.tagline)}</div>`}
      `;
      card.addEventListener('click', () => {
        if (link) {
          engine.selectLink(link, ev.id);
        } else {
          const margin = ev.year > 1750 ? 80 : 300;
          engine.flyToYears(ev.year - margin, ev.year + margin);
          engine.selectEvent(ev.id, true);
        }
      });
      list.appendChild(card);
    });
    inspBody.appendChild(sec);
  }
})();
