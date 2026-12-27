// HistoryEarthPrototype — HUD・インスペクタ・検索・プリセット制御

(function () {
  const DATA = window.HISTORY_EARTH_DATA;
  const { Engine, formatYear } = window.HistoryEarthEngine;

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
  const inspClose = document.getElementById('insp-close');

  const searchInput = document.getElementById('search-input');
  const searchResults = document.getElementById('search-results');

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

  inspClose.addEventListener('click', () => {
    engine.setBridgeMode(false);
    engine.clearSelection();
  });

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
        div.innerHTML = `<span>${h.icon}</span><span>${h.name}</span><small>${h.sub}</small>`;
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
    if (!sel) {
      inspector.classList.remove('open');
      engine.setRightInset(0);
      return;
    }
    inspector.classList.add('open');
    engine.setRightInset(window.innerWidth > 900 ? 364 : 0);
    inspBody.innerHTML = '';
    inspTags.innerHTML = '';

    if (sel.kind === 'event') {
      const ev = engine.eventMap[sel.id];
      const reg = engine.regionMap[ev.region];
      const fld = engine.fieldMap[ev.field];
      inspIcon.textContent = ev.icon;
      inspYear.textContent = ev.displayYear;
      inspTitle.textContent = ev.name;
      inspTags.innerHTML = `
        <span class="tag-pill" style="border-color:${reg.color}">${reg.label}</span>
        <span class="tag-pill" style="border-color:${fld.color}">${fld.label}</span>
      `;

      const upLinks = engine.inLinks[ev.id] || [];
      const downLinks = engine.outLinks[ev.id] || [];

      const topHtml = `
        <div class="insp-tagline">${ev.tagline}</div>
        <div class="insp-summary">${ev.summary}</div>
        <div class="insp-highlight"><b>💡 ビリヤード視点：</b>${ev.highlight}</div>
        <div class="insp-actions">
          <button class="ctrl-btn gold-active" id="act-replay">🎱 衝撃を再生</button>
          <button class="ctrl-btn" id="act-zoom">🔍 ここにズーム</button>
          <button class="ctrl-btn" id="act-bridge">🔗 他とつなぐ</button>
        </div>
      `;
      inspBody.insertAdjacentHTML('beforeend', topHtml);

      document.getElementById('act-replay').addEventListener('click', () => engine.triggerBilliard(ev.id));
      document.getElementById('act-zoom').addEventListener('click', () => {
        const margin = ev.year > 1750 ? 55 : ev.year > 1000 ? 180 : 450;
        engine.flyToYears(ev.year - margin, ev.year + margin);
      });
      document.getElementById('act-bridge').addEventListener('click', () => {
        engine.setBridgeMode(true);
        engine.selectEvent(ev.id, false);
      });

      if (upLinks.length) {
        inspBody.appendChild(buildRelSection('⬆️ これをもたらしたもの（上流の玉）', upLinks, 'from'));
      }
      if (downLinks.length) {
        inspBody.appendChild(buildRelSection('⬇️ ここから跳ねた影響（下流の玉）', downLinks, 'to'));
      }
    } else if (sel.kind === 'boundary') {
      const b = engine.bandMap[sel.id];
      const isStart = sel.edge === 'start';
      const yr = isStart ? b.start : b.end;
      const reg = engine.regionMap[b.region];
      const fld = engine.fieldMap[b.field];

      inspIcon.textContent = isStart ? '🌅' : '⚡';
      inspYear.textContent = `${formatYear(yr)} — 帯の${isStart ? '始まり' : '終わり'}`;
      inspTitle.textContent = `${b.name}（${isStart ? '開始' : '終了'}の境目）`;
      inspTags.innerHTML = `
        <span class="tag-pill" style="border-color:${reg.color}">${reg.label}</span>
        <span class="tag-pill" style="border-color:${fld.color}">${fld.label}</span>
      `;

      inspBody.insertAdjacentHTML('beforeend', `
        <div class="insp-tagline">歴史が動いた瞬間：なぜここで帯が切り替わった？</div>
        <div class="insp-summary">${isStart ? b.startReason : b.endReason}</div>
        <div class="insp-highlight"><b>🧭 子どもと眺めるヒント：</b>上の「地域↔分野」スライダーを回すと、この年（${formatYear(yr)}）に他の分野で何が同時進行していたかが一気に見えます！</div>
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

      // 同時代（±80年）に起きていたイベントを自動抽出！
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
              <span>${ev.icon} ${ev.name}</span>
              <span class="rel-verb" style="background:#38bdf8">${diffTxt}</span>
            </div>
            <div class="rel-note">${ev.tagline}</div>
          `;
          card.addEventListener('click', () => engine.selectEvent(ev.id, true));
          list.appendChild(card);
        });
        inspBody.appendChild(sec);
      }
    } else if (sel.kind === 'band') {
      const b = engine.bandMap[sel.id];
      const reg = engine.regionMap[b.region];
      const fld = engine.fieldMap[b.field];
      inspIcon.textContent = '▬';
      inspYear.textContent = `${formatYear(b.start)} 〜 ${formatYear(b.end)}（約${b.end - b.start}年間）`;
      inspTitle.textContent = b.name;
      inspTags.innerHTML = `
        <span class="tag-pill" style="border-color:${reg.color}">${reg.label}</span>
        <span class="tag-pill" style="border-color:${fld.color}">${fld.label}</span>
      `;
      inspBody.insertAdjacentHTML('beforeend', `
        <div class="insp-highlight"><b>🌅 始まり（${formatYear(b.start)}）：</b>${b.startReason}</div>
        <div class="insp-highlight" style="border-left-color:#f43f5e;background:rgba(244,63,94,0.10)"><b>⚡ 終わり（${formatYear(b.end)}）：</b>${b.endReason}</div>
        <div class="insp-actions">
          <button class="ctrl-btn" id="act-band-start">🌅 始まりの境目を見る</button>
          <button class="ctrl-btn" id="act-band-end">⚡ 終わりの境目を見る</button>
        </div>
      `);
      document.getElementById('act-band-start').addEventListener('click', () => engine.selectBoundary(b.id, 'start'));
      document.getElementById('act-band-end').addEventListener('click', () => engine.selectBoundary(b.id, 'end'));
    } else if (sel.kind === 'bridge') {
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
      sec.innerHTML = '<h4>連鎖のステップ</h4><div class="rel-list"></div>';
      const list = sec.querySelector('.rel-list');
      sel.path.ordered.forEach((id, i) => {
        const ev = engine.eventMap[id];
        const link = sel.path.orderedLinks[i];
        const card = document.createElement('button');
        card.className = 'rel-card';
        const lt = link ? (DATA.LINK_TYPES[link.type] || DATA.LINK_TYPES.enable) : null;
        card.innerHTML = `
          <div class="rel-card-top">
            <span>${i + 1}. ${ev.icon} ${ev.name}</span>
            <small style="color:var(--muted);margin-left:auto">${ev.displayYear}</small>
          </div>
          ${link ? `<div class="rel-note"><span style="color:${lt.color === '#f59e0b' && engine.theme === 'light' ? '#b45309' : lt.color};font-weight:700">↓ ${link.verb}</span>：${link.note}</div>` : `<div class="rel-note">${ev.tagline}</div>`}
        `;
        card.addEventListener('click', () => {
          const margin = ev.year > 1750 ? 80 : 300;
          engine.flyToYears(ev.year - margin, ev.year + margin);
        });
        list.appendChild(card);
      });
      inspBody.appendChild(sec);
    }
  }

  function buildRelSection(title, links, targetProp) {
    const sec = document.createElement('div');
    sec.className = 'rel-section';
    sec.innerHTML = `<h4>${title}</h4><div class="rel-list"></div>`;
    const list = sec.querySelector('.rel-list');
    links.forEach(l => {
      const other = engine.eventMap[l[targetProp]];
      if (!other) return;
      const lt = DATA.LINK_TYPES[l.type] || DATA.LINK_TYPES.enable;
      const card = document.createElement('button');
      card.className = 'rel-card';
      card.innerHTML = `
        <div class="rel-card-top">
          <span>${other.icon} ${other.name}</span>
          <span class="rel-verb" style="background:${lt.color}">${l.verb}</span>
        </div>
        <div class="rel-note">${l.note}</div>
      `;
      card.addEventListener('click', () => engine.selectEvent(other.id, true));
      list.appendChild(card);
    });
    return sec;
  }
})();
