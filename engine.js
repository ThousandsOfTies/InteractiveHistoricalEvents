// HistoryEarthPrototype — 60fps Canvas2D 空間年表エンジン
// 連続ズーム(Semantic Zoom / LOD)、T軸ロール(0°↔90°)、帯の境目、ビリヤード衝撃波、プレイヘッド再生

window.HistoryEarthEngine = (function () {
  const DATA = window.HISTORY_EARTH_DATA;
  const MIN_YEAR = -3500;
  const MAX_YEAR = 2026;
  const WARP_ANCHOR = 2050;
  const WARP_EXP = 0.42;
  const WARP_MAX_RAW = 1 - Math.pow((WARP_ANCHOR - MAX_YEAR) / (WARP_ANCHOR - MIN_YEAR), WARP_EXP);

  const LEFT_GUTTER = 128;
  const TOP_AXIS_H = 38;
  const BOTTOM_PAD = 14;

  // テーマ別カラーパレット
  const THEMES = {
    dark: {
      bg: '#0a101d',
      laneBgA: 'rgba(255,255,255,0.018)',
      laneBgB: 'rgba(255,255,255,0.042)',
      laneBorder: 'rgba(148,163,184,0.14)',
      gutterBg: '#0d1526',
      axisBg: '#0d1526',
      gridLine: 'rgba(148,163,184,0.11)',
      gridMajor: 'rgba(148,163,184,0.24)',
      text: '#f1f5f9',
      textMuted: '#94a3b8',
      pillBg: 'rgba(15,23,42,0.88)',
      pillBorder: 'rgba(148,163,184,0.3)',
      nodeBg: '#111c33',
      bandText: '#f8fafc',
      bandShadow: 'rgba(0,0,0,0.45)',
      ghostEdge: 'rgba(148,163,184,0.13)',
      playhead: '#fbbf24',
      notchFill: '#ffffff',
      notchRing: '#0f172a',
    },
    light: {
      bg: '#f7f5ef',
      laneBgA: 'rgba(15,23,42,0.012)',
      laneBgB: 'rgba(15,23,42,0.036)',
      laneBorder: 'rgba(71,85,105,0.16)',
      gutterBg: '#efece3',
      axisBg: '#efece3',
      gridLine: 'rgba(71,85,105,0.10)',
      gridMajor: 'rgba(71,85,105,0.25)',
      text: '#0f172a',
      textMuted: '#475569',
      pillBg: 'rgba(255,255,255,0.92)',
      pillBorder: 'rgba(100,116,139,0.32)',
      nodeBg: '#ffffff',
      bandText: '#0f172a',
      bandShadow: 'rgba(15,23,42,0.12)',
      ghostEdge: 'rgba(100,116,139,0.16)',
      playhead: '#d97706',
      notchFill: '#ffffff',
      notchRing: '#1e293b',
    },
  };

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function formatYear(y) {
    const r = Math.round(y);
    if (r < 0) return `前${Math.abs(r)}年`;
    if (r === 0) return '紀元1年';
    return `${r}年`;
  }

  function hexToRgba(hex, alpha) {
    const c = hex.replace('#', '');
    const r = parseInt(c.slice(0, 2), 16);
    const g = parseInt(c.slice(2, 4), 16);
    const b = parseInt(c.slice(4, 6), 16);
    return `rgba(${r},${g},${b},${alpha})`;
  }

  class Engine {
    constructor(canvas, minimapCanvas, callbacks) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.miniCanvas = minimapCanvas;
      this.miniCtx = minimapCanvas ? minimapCanvas.getContext('2d') : null;
      this.cb = callbacks || {};

      // インデックス化
      this.regionIdx = Object.fromEntries(DATA.REGIONS.map((r, i) => [r.id, i]));
      this.fieldIdx = Object.fromEntries(DATA.FIELDS.map((f, i) => [f.id, i]));
      this.regionMap = Object.fromEntries(DATA.REGIONS.map(r => [r.id, r]));
      this.fieldMap = Object.fromEntries(DATA.FIELDS.map(f => [f.id, f]));
      this.eventMap = Object.fromEntries(DATA.EVENTS.map(e => [e.id, e]));
      this.bandMap = Object.fromEntries(DATA.BANDS.map(b => [b.id, b]));

      // 隣接リスト
      this.outLinks = {};
      this.inLinks = {};
      DATA.EVENTS.forEach(e => { this.outLinks[e.id] = []; this.inLinks[e.id] = []; });
      DATA.LINKS.forEach(l => {
        if (this.outLinks[l.from]) this.outLinks[l.from].push(l);
        if (this.inLinks[l.to]) this.inLinks[l.to].push(l);
      });

      // イベント密度に応じた各レーン高さ配分（地域軸 / 分野軸それぞれ自動計算）
      this.regionLayout = this._buildWeightedLayout(DATA.REGIONS, 'region');
      this.fieldLayout = this._buildWeightedLayout(DATA.FIELDS, 'field');

      // 表示状態
      this.theme = 'dark';
      this.scaleMode = 'smart'; // 'smart' | 'linear'
      this.colorMode = 'auto';  // 'auto' | 'region' | 'field' | 'hops'
      this.showBands = true;
      this.showGhostLinks = true;
      this.showIcons = true;

      // カメラ（正規化座標 u ∈ [0, 1]）
      this.camU0 = 0;
      this.camU1 = 1;
      this.targetU0 = 0;
      this.targetU1 = 1;
      this.rightInset = 0;
      this.targetRightInset = 0;

      // T軸ロール角（0°=地域, 90°=分野）
      this.rollDeg = 0;
      this.targetRollDeg = 0;

      // 選択・ホバー
      this.selected = null; // { kind:'event'|'band'|'boundary', id, edge?:'start'|'end' }
      this.hovered = null;
      this.hopInfo = null; // { upstream: Map<id, dist>, downstream: Map<id, dist>, links: Set<link> }

      // 2点つなぎモード
      this.bridgeMode = false;
      this.bridgeA = null;
      this.bridgeB = null;
      this.bridgePath = null; // { nodes: Set<id>, links: Set<link>, ordered: id[], orderedLinks: link[] }

      // ビリヤード衝撃アニメーション（光の玉 & 波紋）
      this.pulses = [];  // { link, t, speed, delay, hop, color }
      this.ripples = []; // { id, year, x, y, r, maxR, alpha, color }

      // プレイヘッド（時間再生）
      this.playing = false;
      this.playYear = -3500;
      this.lastPlayYear = -3500;
      this.playSpeed = 1; // 倍速

      // 描画用キャッシュ（ヒットテストに使う）
      this.hitEvents = [];
      this.hitNotches = [];
      this.hitBands = [];
      this.hitLinks = [];
      this.hitLinkPills = [];

      // マウス操作状態
      this.dragging = false;
      this.dragMoved = false;
      this.dragStartX = 0;
      this.dragStartU0 = 0;
      this.dragStartU1 = 1;
      this.mouseX = -999;
      this.mouseY = -999;

      this.width = 1200;
      this.height = 700;
      this.dpr = window.devicePixelRatio || 1;
      this.lastTime = performance.now();

      this._bindEvents();
      this.resize();
      this._loop(performance.now());
    }

    // ---- 時間 ⇔ 正規化ワールド座標 ----
    yearToU(year) {
      const y = clamp(year, MIN_YEAR, MAX_YEAR);
      if (this.scaleMode === 'linear') {
        return (y - MIN_YEAR) / (MAX_YEAR - MIN_YEAR);
      }
      const raw = 1 - Math.pow((WARP_ANCHOR - y) / (WARP_ANCHOR - MIN_YEAR), WARP_EXP);
      return raw / WARP_MAX_RAW;
    }

    uToYear(u) {
      const cu = clamp(u, 0, 1);
      if (this.scaleMode === 'linear') {
        return MIN_YEAR + cu * (MAX_YEAR - MIN_YEAR);
      }
      const raw = cu * WARP_MAX_RAW;
      return WARP_ANCHOR - Math.pow(1 - raw, 1 / WARP_EXP) * (WARP_ANCHOR - MIN_YEAR);
    }

    uToX(u) {
      const plotW = Math.max(220, this.width - LEFT_GUTTER - 18 - this.rightInset);
      return LEFT_GUTTER + ((u - this.camU0) / (this.camU1 - this.camU0)) * plotW;
    }

    xToU(x) {
      const plotW = Math.max(220, this.width - LEFT_GUTTER - 18 - this.rightInset);
      return this.camU0 + ((x - LEFT_GUTTER) / plotW) * (this.camU1 - this.camU0);
    }

    setRightInset(px) {
      this.targetRightInset = px;
    }

    yearToX(year) {
      return this.uToX(this.yearToU(year));
    }

    xToYear(x) {
      return this.uToYear(this.xToU(x));
    }

    // ---- 縦座標（密度に応じた可変レーン高さ＋T軸ロール 0°↔90° モーフィング）----
    _buildWeightedLayout(lanes, key) {
      const rawWeights = lanes.map((ln) => {
        const evCount = DATA.EVENTS.filter(e => e[key] === ln.id).length;
        const hasSub2 = DATA.BANDS.some(b => b[key] === ln.id && b.sub === 1);
        const isPolAtField = (key === 'field' && ln.id === 'politics');
        // 最小の高さを確保しつつ、イベントが密なレーンほど広く確保する
        return 1.1 + evCount * 0.48 + (hasSub2 ? 0.35 : 0) + (isPolAtField ? 0.65 : 0);
      });
      const sumRaw = rawWeights.reduce((a, b) => a + b, 0);
      // 最小10.5%・最大27%に収めて再正規化
      const clamped = rawWeights.map(w => clamp(w / sumRaw, 0.105, 0.27));
      const sumClamped = clamped.reduce((a, b) => a + b, 0);
      let acc = 0;
      return clamped.map(h => {
        const nh = h / sumClamped;
        const box = { y0: acc, y1: acc + nh, h: nh, cy: acc + nh * 0.5 };
        acc += nh;
        return box;
      });
    }

    getLaneMetrics() {
      const count = 6;
      const usableH = Math.max(240, this.height - TOP_AXIS_H - BOTTOM_PAD);
      const t = this.rollDeg / 90;
      const ease = t * t * (3 - 2 * t);
      const lanes = [];
      for (let i = 0; i < count; i++) {
        const rB = this.regionLayout[i];
        const fB = this.fieldLayout[i];
        const y0 = TOP_AXIS_H + lerp(rB.y0, fB.y0, ease) * usableH;
        const y1 = TOP_AXIS_H + lerp(rB.y1, fB.y1, ease) * usableH;
        lanes.push({ y0, y1, h: y1 - y0, cy: (y0 + y1) * 0.5 });
      }
      return { count, usableH, top: TOP_AXIS_H, lanes, ease };
    }

    getRollY(regionId, fieldId, offsetFrac = 0.5) {
      const { usableH, top, ease } = this.getLaneMetrics();
      const rIdx = this.regionIdx[regionId] ?? 0;
      const fIdx = this.fieldIdx[fieldId] ?? 0;
      const rB = this.regionLayout[rIdx];
      const fB = this.fieldLayout[fIdx];
      const yReg = top + (rB.y0 + rB.h * offsetFrac) * usableH;
      const yFld = top + (fB.y0 + fB.h * offsetFrac) * usableH;
      const y = lerp(yReg, yFld, ease);
      const laneH = lerp(rB.h, fB.h, ease) * usableH;
      const t = this.rollDeg / 90;
      const depth = Math.sin(t * Math.PI) * (rIdx - fIdx) * 0.08;
      const scale = 1 - Math.abs(depth) * 0.35;
      return { y, scale, depth, laneH };
    }

    // ---- パブリック操作API ----
    resize() {
      const rect = this.canvas.parentElement.getBoundingClientRect();
      this.width = Math.max(320, rect.width);
      this.height = Math.max(300, rect.height);
      this.dpr = window.devicePixelRatio || 1;
      this.canvas.width = Math.round(this.width * this.dpr);
      this.canvas.height = Math.round(this.height * this.dpr);
      this.canvas.style.width = `${this.width}px`;
      this.canvas.style.height = `${this.height}px`;

      if (this.miniCanvas) {
        const mr = this.miniCanvas.parentElement.getBoundingClientRect();
        const mw = Math.max(180, mr.width);
        const mh = Math.max(32, mr.height);
        this.miniCanvas.width = Math.round(mw * this.dpr);
        this.miniCanvas.height = Math.round(mh * this.dpr);
        this.miniCanvas.style.width = `${mw}px`;
        this.miniCanvas.style.height = `${mh}px`;
      }
    }

    setTheme(theme) { this.theme = theme; }
    setColorMode(mode) { this.colorMode = mode; }
    setShowBands(v) { this.showBands = v; }
    setShowGhostLinks(v) { this.showGhostLinks = v; }

    setScaleMode(mode) {
      if (this.scaleMode === mode) return;
      const y0 = this.uToYear(this.targetU0);
      const y1 = this.uToYear(this.targetU1);
      this.scaleMode = mode;
      this.targetU0 = this.yearToU(y0);
      this.targetU1 = this.yearToU(y1);
      if (this.targetU1 - this.targetU0 < 0.008) {
        const mid = (this.targetU0 + this.targetU1) / 2;
        this.targetU0 = clamp(mid - 0.01, 0, 0.98);
        this.targetU1 = clamp(mid + 0.01, 0.02, 1);
      }
    }

    setRoll(deg, instant = false) {
      this.targetRollDeg = clamp(deg, 0, 90);
      if (instant) this.rollDeg = this.targetRollDeg;
    }

    flyToYears(startYear, endYear) {
      let u0 = this.yearToU(startYear);
      let u1 = this.yearToU(endYear);
      if (u1 - u0 < 0.005) {
        const m = (u0 + u1) / 2;
        u0 = m - 0.015;
        u1 = m + 0.015;
      }
      const pad = (u1 - u0) * 0.05;
      this.targetU0 = clamp(u0 - pad, 0, 0.99);
      this.targetU1 = clamp(u1 + pad, 0.01, 1);
    }

    zoomBy(factor, anchorX = null) {
      const cx = anchorX != null ? anchorX : LEFT_GUTTER + (this.width - LEFT_GUTTER) * 0.5;
      const anchorU = this.xToU(cx);
      const curSpan = this.targetU1 - this.targetU0;
      const newSpan = clamp(curSpan * factor, 0.004, 1.0);
      const ratio = (anchorU - this.targetU0) / curSpan;
      let u0 = anchorU - ratio * newSpan;
      let u1 = u0 + newSpan;
      if (u0 < 0) { u1 -= u0; u0 = 0; }
      if (u1 > 1) { u0 -= (u1 - 1); u1 = 1; }
      this.targetU0 = clamp(u0, 0, 1 - 0.004);
      this.targetU1 = clamp(u1, 0.004, 1);
    }

    // ---- 選択・ビリヤード連鎖計算 ----
    selectEvent(id, triggerPulse = true) {
      if (!id || !this.eventMap[id]) {
        this.clearSelection();
        return;
      }
      if (this.bridgeMode) {
        this._handleBridgePick(id);
        return;
      }
      this.bridgePath = null;
      this.selected = { kind: 'event', id };
      this.hopInfo = this._computeHops(id, 3);
      if (triggerPulse) this.triggerBilliard(id);
      if (this.cb.onSelect) this.cb.onSelect(this.selected, this.hopInfo);
    }

    selectEventDeep(id) {
      if (!id || !this.eventMap[id]) return;
      this.bridgePath = null;
      this.selected = { kind: 'event-deep', id };
      this.hopInfo = this._computeHops(id, 3);
      if (this.cb.onSelect) this.cb.onSelect(this.selected, this.hopInfo);
    }

    selectLink(link, returnEventId = null) {
      if (!link || !this.eventMap[link.from] || !this.eventMap[link.to]) return;
      this.bridgePath = null;
      this.hopInfo = null;
      this.selected = {
        kind: 'link',
        link,
        returnEventId: returnEventId || link.from,
      };
      this.triggerLinkPulse(link);
      if (this.cb.onSelect) this.cb.onSelect(this.selected, null);
    }

    triggerLinkPulse(link) {
      if (!link) return;
      const fromEv = this.eventMap[link.from];
      if (!fromEv) return;
      const lt = DATA.LINK_TYPES[link.type] || DATA.LINK_TYPES.enable;
      const fPos = this._getEventPos(fromEv);
      this.ripples.push({
        year: fromEv.year,
        y: fPos.y,
        r: 6,
        maxR: 48,
        alpha: 0.92,
        color: lt.color,
      });
      this.pulses = [{
        link,
        t: 0,
        speed: 0.95,
        delay: 0,
        hop: 0,
        color: lt.color,
        reverse: false,
      }];
    }

    selectBand(id) {
      const b = this.bandMap[id];
      if (!b) return;
      this.bridgePath = null;
      this.hopInfo = null;
      this.selected = { kind: 'band', id };
      if (this.cb.onSelect) this.cb.onSelect(this.selected, null);
    }

    selectBoundary(bandId, edge) {
      const b = this.bandMap[bandId];
      if (!b) return;
      this.bridgePath = null;
      this.hopInfo = null;
      this.selected = { kind: 'boundary', id: bandId, edge };
      const yr = edge === 'start' ? b.start : b.end;
      const pos = this.getRollY(b.region, b.field, 0.25);
      this.ripples.push({
        year: yr,
        y: pos.y,
        r: 4,
        maxR: 48,
        alpha: 0.95,
        color: '#fbbf24',
      });
      if (this.cb.onSelect) this.cb.onSelect(this.selected, null);
    }

    clearSelection() {
      this.selected = null;
      this.hopInfo = null;
      this.bridgePath = null;
      this.bridgeA = null;
      this.bridgeB = null;
      if (this.cb.onSelect) this.cb.onSelect(null, null);
    }

    setBridgeMode(on) {
      this.bridgeMode = on;
      this.bridgeA = null;
      this.bridgeB = null;
      if (!on) this.bridgePath = null;
      if (this.cb.onBridgeState) this.cb.onBridgeState(this.bridgeMode, this.bridgeA, this.bridgeB, this.bridgePath);
    }

    runBridge(idA, idB) {
      this.bridgeA = idA;
      this.bridgeB = idB;
      this.selected = { kind: 'event', id: idB };
      this.hopInfo = null;
      const path = this._findShortestPath(idA, idB);
      this.bridgePath = path;
      if (path) {
        this.pulses = [];
        path.orderedLinks.forEach((link, idx) => {
          const lt = DATA.LINK_TYPES[link.type] || DATA.LINK_TYPES.enable;
          this.pulses.push({
            link,
            t: 0,
            speed: 1.05,
            delay: idx * 0.52,
            hop: idx,
            color: lt.color,
            reverse: link.from !== path.ordered[idx],
          });
        });
      }
      if (this.cb.onBridgeState) this.cb.onBridgeState(this.bridgeMode, this.bridgeA, this.bridgeB, this.bridgePath);
      if (this.cb.onSelect) this.cb.onSelect({ kind: 'bridge', path, a: idA, b: idB }, null);
    }

    _handleBridgePick(id) {
      if (!this.bridgeA) {
        this.bridgeA = id;
        if (this.cb.onBridgeState) this.cb.onBridgeState(this.bridgeMode, this.bridgeA, null, null);
      } else if (this.bridgeA === id) {
        this.bridgeA = null;
        if (this.cb.onBridgeState) this.cb.onBridgeState(this.bridgeMode, null, null, null);
      } else {
        this.runBridge(this.bridgeA, id);
      }
    }

    _computeHops(startId, maxDepth = 3) {
      const upstream = new Map();
      const downstream = new Map();
      const links = new Set();

      // 下流BFS
      const qDown = [[startId, 0]];
      downstream.set(startId, 0);
      while (qDown.length) {
        const [curr, d] = qDown.shift();
        if (d >= maxDepth) continue;
        for (const l of (this.outLinks[curr] || [])) {
          links.add(l);
          if (!downstream.has(l.to)) {
            downstream.set(l.to, d + 1);
            qDown.push([l.to, d + 1]);
          }
        }
      }

      // 上流BFS
      const qUp = [[startId, 0]];
      upstream.set(startId, 0);
      while (qUp.length) {
        const [curr, d] = qUp.shift();
        if (d >= maxDepth) continue;
        for (const l of (this.inLinks[curr] || [])) {
          links.add(l);
          if (!upstream.has(l.from)) {
            upstream.set(l.from, d + 1);
            qUp.push([l.from, d + 1]);
          }
        }
      }

      return { root: startId, upstream, downstream, links };
    }

    _findShortestPath(startId, endId) {
      // まず有向探索、なければ無向探索
      const bfs = (directed) => {
        const q = [startId];
        const prev = new Map([[startId, null]]);
        const prevLink = new Map();
        while (q.length) {
          const curr = q.shift();
          if (curr === endId) {
            const ordered = [];
            const orderedLinks = [];
            let cur = endId;
            while (cur) {
              ordered.push(cur);
              if (prevLink.has(cur)) orderedLinks.push(prevLink.get(cur));
              cur = prev.get(cur);
            }
            ordered.reverse();
            orderedLinks.reverse();
            return {
              ordered,
              orderedLinks,
              nodes: new Set(ordered),
              links: new Set(orderedLinks),
            };
          }
          const neighbors = [];
          for (const l of (this.outLinks[curr] || [])) neighbors.push([l.to, l]);
          if (!directed) {
            for (const l of (this.inLinks[curr] || [])) neighbors.push([l.from, l]);
          }
          for (const [nxt, link] of neighbors) {
            if (!prev.has(nxt)) {
              prev.set(nxt, curr);
              prevLink.set(nxt, link);
              q.push(nxt);
            }
          }
        }
        return null;
      };
      return bfs(true) || bfs(false);
    }

    triggerBilliard(rootId) {
      const info = this._computeHops(rootId, 3);
      this.pulses = [];
      const rootEv = this.eventMap[rootId];
      if (!rootEv) return;

      // ルートから波紋
      const rPos = this._getEventPos(rootEv);
      this.ripples.push({
        year: rootEv.year,
        y: rPos.y,
        r: 6,
        maxR: 56,
        alpha: 0.95,
        color: '#fbbf24',
      });

      // 下流へ玉を飛ばす（跳ね数に応じたディレイ）
      const visited = new Set([rootId]);
      let frontier = [rootId];
      for (let hop = 0; hop < 3; hop++) {
        const nextFrontier = [];
        for (const u of frontier) {
          for (const l of (this.outLinks[u] || [])) {
            const lt = DATA.LINK_TYPES[l.type] || DATA.LINK_TYPES.enable;
            this.pulses.push({
              link: l,
              t: 0,
              speed: 1.15,
              delay: hop * 0.45,
              hop,
              color: lt.color,
              reverse: false,
            });
            if (!visited.has(l.to)) {
              visited.add(l.to);
              nextFrontier.push(l.to);
            }
          }
        }
        frontier = nextFrontier;
      }

      // 直接の上流からも1本だけルートへ向かって玉を飛ばす
      for (const l of (this.inLinks[rootId] || [])) {
        const lt = DATA.LINK_TYPES[l.type] || DATA.LINK_TYPES.enable;
        this.pulses.push({
          link: l,
          t: 0,
          speed: 1.3,
          delay: 0.0,
          hop: -1,
          color: lt.color,
          reverse: false,
        });
      }
    }

    // ---- プレイヘッド制御 ----
    togglePlay() {
      this.playing = !this.playing;
      if (this.playing) {
        const visStart = this.uToYear(this.camU0);
        const visEnd = this.uToYear(this.camU1);
        if (this.playYear < visStart || this.playYear >= visEnd - 2) {
          this.playYear = visStart;
          this.lastPlayYear = visStart;
        }
      }
      if (this.cb.onPlayState) this.cb.onPlayState(this.playing, this.playYear);
    }

    setPlayYear(year) {
      this.playYear = clamp(year, MIN_YEAR, MAX_YEAR);
      this.lastPlayYear = this.playYear;
      if (this.cb.onPlayState) this.cb.onPlayState(this.playing, this.playYear);
    }

    // ---- イベント座標計算（近接イベントの縦スタガー付き）----
    _getEventPos(ev) {
      const x = this.yearToX(ev.year);
      const stagger = this._staggerMap ? (this._staggerMap.get(ev.id) ?? 0.68) : 0.68;
      const { y, scale, laneH } = this.getRollY(ev.region, ev.field, stagger);
      return { x, y, scale, laneH };
    }

    _computeEventStaggers(alt) {
      // 同一レーン内で横方向に近すぎるイベントをレーン高さに応じた段数へ自然に分散する
      const map = new Map();
      const byLane = new Map();
      const { usableH, ease } = this.getLaneMetrics();
      const isReg = this.rollDeg < 45;

      for (const ev of DATA.EVENTS) {
        if (this._getEventVisibility(ev, alt) < 0.06) continue;
        const laneKey = isReg ? ev.region : ev.field;
        if (!byLane.has(laneKey)) byLane.set(laneKey, []);
        byLane.get(laneKey).push({ ev, x: this.yearToX(ev.year) });
      }
      for (const [laneKey, arr] of byLane.entries()) {
        arr.sort((a, b) => a.x - b.x);
        const idx = isReg ? (this.regionIdx[laneKey] ?? 0) : (this.fieldIdx[laneKey] ?? 0);
        const box = isReg ? this.regionLayout[idx] : this.fieldLayout[idx];
        const approxH = box.h * usableH;
        // 広いレーンほど段数を増やして余裕を持たせる（上部の帯ゾーンを避けて配置）
        const slots = approxH > 165
          ? [0.46, 0.63, 0.80, 0.92]
          : approxH > 125
            ? [0.50, 0.69, 0.86]
            : [0.58, 0.78];
        const lastX = slots.map(() => -9999);
        for (const item of arr) {
          let chosen = 0;
          for (let s = 0; s < slots.length; s++) {
            if (item.x - lastX[s] > 70) {
              chosen = s;
              break;
            }
            if (lastX[s] < lastX[chosen]) chosen = s;
          }
          lastX[chosen] = item.x;
          map.set(item.ev.id, slots[chosen]);
        }
      }
      this._staggerMap = map;
    }

    // ---- 色解決 ----
    _getEventColor(ev) {
      if (this.colorMode === 'region') return this.regionMap[ev.region]?.color || '#64748b';
      if (this.colorMode === 'field') return this.fieldMap[ev.field]?.color || '#64748b';
      if (this.colorMode === 'hops' && this.hopInfo) {
        if (ev.id === this.hopInfo.root) return '#fbbf24';
        if (this.hopInfo.downstream.has(ev.id)) {
          const d = this.hopInfo.downstream.get(ev.id);
          return d === 1 ? '#38bdf8' : d === 2 ? '#a855f7' : '#ec4899';
        }
        if (this.hopInfo.upstream.has(ev.id)) {
          return '#22c55e';
        }
        return '#475569';
      }
      // auto: 0°(地域レーン)では分野色、90°(分野レーン)では地域色で3次元同時表現！
      return this.rollDeg < 45
        ? (this.fieldMap[ev.field]?.color || '#38bdf8')
        : (this.regionMap[ev.region]?.color || '#38bdf8');
    }

    _getBandColor(b) {
      if (this.colorMode === 'field') return this.fieldMap[b.field]?.color || '#64748b';
      if (this.colorMode === 'region') return this.regionMap[b.region]?.color || '#64748b';
      if (this.colorMode === 'hops') return '#475569';
      // auto: 政治帯は地域色で鮮やかに、非政治帯は分野色（90°では地域色寄りに）
      if (this.rollDeg < 45) {
        return b.field === 'politics'
          ? (this.regionMap[b.region]?.color || '#64748b')
          : (this.fieldMap[b.field]?.color || '#64748b');
      }
      return this.regionMap[b.region]?.color || '#64748b';
    }

    // ---- 高度 / LOD 判定 ----
    getAltitudeInfo() {
      const y0 = this.uToYear(this.camU0);
      const y1 = this.uToYear(this.camU1);
      const span = Math.max(1, y1 - y0);
      let level = 1;
      let label = '🛰️ 高度 Lv.1：人類史マクロ';
      if (span < 160) {
        level = 4;
        label = '🔍 高度 Lv.4：現場クローズアップ';
      } else if (span < 650) {
        level = 3;
        label = '🚁 高度 Lv.3：転換点と衝突';
      } else if (span < 2400) {
        level = 2;
        label = '✈️ 高度 Lv.2：総合年表レベル';
      }
      return { y0, y1, span, level, label };
    }

    _getEventVisibility(ev, alt) {
      // 選択・ホバー・パス上のイベントは常にフル表示
      if ((this.selected?.kind === 'event' || this.selected?.kind === 'event-deep') && this.selected.id === ev.id) return 1;
      if (this.selected?.kind === 'link' && (this.selected.link.from === ev.id || this.selected.link.to === ev.id)) return 1;
      if (this.hovered?.kind === 'event' && this.hovered.id === ev.id) return 1;
      if (this.hovered?.kind === 'link' && (this.hovered.link.from === ev.id || this.hovered.link.to === ev.id)) return 1;
      if (this.bridgePath?.nodes.has(ev.id)) return 1;
      if (this.hopInfo && (this.hopInfo.upstream.has(ev.id) || this.hopInfo.downstream.has(ev.id))) return 1;

      if (ev.tier === 1) return 1;
      if (ev.tier === 2) {
        return clamp((3600 - alt.span) / 1400, 0.28, 1);
      }
      // tier 3: 近接ズームでふわっと出現
      return clamp((1100 - alt.span) / 550, 0, 1);
    }

    // ---- メインアニメーションループ ----
    _loop(now) {
      const dt = Math.min(0.05, (now - this.lastTime) / 1000);
      this.lastTime = now;

      // カメラ＆ロールの滑らか補間
      const k = 1 - Math.exp(-12 * dt);
      this.camU0 = lerp(this.camU0, this.targetU0, k);
      this.camU1 = lerp(this.camU1, this.targetU1, k);
      this.rollDeg = lerp(this.rollDeg, this.targetRollDeg, k);
      this.rightInset = lerp(this.rightInset, this.targetRightInset, k);
      if (Math.abs(this.rollDeg - this.targetRollDeg) < 0.05) this.rollDeg = this.targetRollDeg;
      if (Math.abs(this.rightInset - this.targetRightInset) < 0.5) this.rightInset = this.targetRightInset;

      // プレイヘッド進行
      if (this.playing) {
        const visStart = this.uToYear(this.camU0);
        const visEnd = this.uToYear(this.camU1);
        const span = Math.max(20, visEnd - visStart);
        // 表示幅を約14秒で駆け抜ける速度
        this.lastPlayYear = this.playYear;
        this.playYear += (span / 14) * this.playSpeed * dt;
        if (this.playYear >= visEnd) {
          this.playYear = visEnd;
          this.playing = false;
          if (this.cb.onPlayState) this.cb.onPlayState(false, this.playYear);
        } else {
          // 通過したイベントからビリヤード発火！
          for (const ev of DATA.EVENTS) {
            if (ev.year > this.lastPlayYear && ev.year <= this.playYear) {
              const p = this._getEventPos(ev);
              this.ripples.push({
                year: ev.year,
                y: p.y,
                r: 5,
                maxR: 42,
                alpha: 0.9,
                color: this._getEventColor(ev),
              });
              for (const l of (this.outLinks[ev.id] || [])) {
                const lt = DATA.LINK_TYPES[l.type] || DATA.LINK_TYPES.enable;
                this.pulses.push({
                  link: l, t: 0, speed: 1.4, delay: 0, hop: 0, color: lt.color, reverse: false,
                });
              }
            }
          }
          if (this.cb.onPlayState) this.cb.onPlayState(true, this.playYear);
        }
      }

      // パルス（ビリヤードの光の玉）更新
      for (let i = this.pulses.length - 1; i >= 0; i--) {
        const p = this.pulses[i];
        if (p.delay > 0) {
          p.delay -= dt;
          continue;
        }
        p.t += p.speed * dt;
        if (p.t >= 1) {
          // 着弾リップル！
          const targetId = p.reverse ? p.link.from : p.link.to;
          const tev = this.eventMap[targetId];
          if (tev) {
            const pos = this._getEventPos(tev);
            this.ripples.push({
              year: tev.year,
              y: pos.y,
              r: 6,
              maxR: 40,
              alpha: 0.85,
              color: p.color,
            });
          }
          this.pulses.splice(i, 1);
        }
      }

      // 波紋更新
      for (let i = this.ripples.length - 1; i >= 0; i--) {
        const rp = this.ripples[i];
        rp.r += 70 * dt;
        rp.alpha -= 1.45 * dt;
        if (rp.alpha <= 0 || rp.r >= rp.maxR) this.ripples.splice(i, 1);
      }

      this._render();
      this._renderMinimap();
      if (this.cb.onFrame) this.cb.onFrame(this.getAltitudeInfo(), this.rollDeg);

      requestAnimationFrame((t) => this._loop(t));
    }

    // ---- 描画メイン ----
    _render() {
      const ctx = this.ctx;
      const th = THEMES[this.theme];
      const alt = this.getAltitudeInfo();
      const { count, top, lanes } = this.getLaneMetrics();

      ctx.save();
      ctx.scale(this.dpr, this.dpr);

      // 背景
      ctx.fillStyle = th.bg;
      ctx.fillRect(0, 0, this.width, this.height);

      // レーン背景交互塗り（可変高さ）
      for (let i = 0; i < count; i++) {
        const ln = lanes[i];
        ctx.fillStyle = i % 2 === 0 ? th.laneBgA : th.laneBgB;
        ctx.fillRect(LEFT_GUTTER, ln.y0, this.width - LEFT_GUTTER, ln.h);
        ctx.strokeStyle = th.laneBorder;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, ln.y0);
        ctx.lineTo(this.width, ln.y0);
        ctx.stroke();
      }

      // 時間グリッド（ズームに応じた適切な刻み）
      this._drawTimeGrid(ctx, th, alt);

      // イベントの縦重なり回避オフセットを計算
      this._computeEventStaggers(alt);

      // 1. 状態帯（Bands）の描画
      this.hitBands = [];
      this.hitNotches = [];
      if (this.showBands) {
        this._drawBands(ctx, th, alt);
      }

      // 2. 因果リンク（ビリヤード弧線）の描画
      this._drawLinks(ctx, th, alt);

      // 3. 波紋＆ビリヤード光の玉
      this._drawRipplesAndPulses(ctx);

      // 4. 転換点イベント（アイコン＋ラベル）
      this.hitEvents = [];
      this._drawEvents(ctx, th, alt);

      // 5. プレイヘッド
      if (this.playing || this.playYear > MIN_YEAR) {
        const px = this.yearToX(this.playYear);
        if (px >= LEFT_GUTTER && px <= this.width) {
          ctx.save();
          ctx.strokeStyle = th.playhead;
          ctx.lineWidth = 2;
          ctx.setLineDash([5, 4]);
          ctx.beginPath();
          ctx.moveTo(px, TOP_AXIS_H);
          ctx.lineTo(px, this.height);
          ctx.stroke();
          ctx.setLineDash([]);
          // 上部ラベル
          const lbl = formatYear(this.playYear);
          ctx.font = '700 11px "Yu Gothic UI", "Meiryo", sans-serif';
          const tw = ctx.measureText(lbl).width + 14;
          ctx.fillStyle = th.playhead;
          this._roundRect(ctx, px - tw / 2, TOP_AXIS_H - 22, tw, 20, 6);
          ctx.fill();
          ctx.fillStyle = '#0f172a';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(lbl, px, TOP_AXIS_H - 12);
          ctx.restore();
        }
      }

      // 6. 左ガター（レーンラベル：0°地域 ↔ 90°分野 クロスフェード）
      this._drawLeftGutter(ctx, th, count, lanes, top);

      // 7. 上部時間軸ヘッダー
      this._drawTopAxis(ctx, th, alt);

      // 8. ホバーツールチップ
      if (this.hovered) {
        this._drawTooltip(ctx, th);
      }

      ctx.restore();
    }

    _getTickYears(alt) {
      // 表示範囲に合わせて見やすい目盛りを選ぶ
      const span = alt.span;
      let step = 500;
      if (span <= 60) step = 5;
      else if (span <= 140) step = 10;
      else if (span <= 350) step = 25;
      else if (span <= 800) step = 50;
      else if (span <= 1600) step = 100;
      else if (span <= 3200) step = 250;

      // スマート縮尺で広域表示のときは、時代感を伝える固定目盛りを混ぜる
      if (this.scaleMode === 'smart' && span > 2000) {
        return [-3500, -3000, -2000, -1000, -500, 1, 500, 1000, 1400, 1600, 1750, 1850, 1900, 1950, 2000, 2026];
      }
      const ticks = [];
      const first = Math.ceil(alt.y0 / step) * step;
      for (let y = first; y <= alt.y1; y += step) {
        ticks.push(y === 0 ? 1 : y);
      }
      return ticks;
    }

    _drawTimeGrid(ctx, th, alt) {
      const ticks = this._getTickYears(alt);
      let prevX = -999;
      ctx.save();
      for (const y of ticks) {
        const x = this.yearToX(y);
        if (x < LEFT_GUTTER || x > this.width) continue;
        if (x - prevX < 46) continue;
        prevX = x;
        const isMajor = (y === 1 || y % 1000 === 0 || y === 1500 || y === 1800 || y === 1900 || y === 2000);
        ctx.strokeStyle = isMajor ? th.gridMajor : th.gridLine;
        ctx.lineWidth = isMajor ? 1.2 : 1;
        ctx.beginPath();
        ctx.moveTo(x, TOP_AXIS_H);
        ctx.lineTo(x, this.height);
        ctx.stroke();
      }
      ctx.restore();
    }

    _drawTopAxis(ctx, th, alt) {
      ctx.save();
      ctx.fillStyle = th.axisBg;
      ctx.fillRect(LEFT_GUTTER, 0, this.width - LEFT_GUTTER, TOP_AXIS_H);
      ctx.strokeStyle = th.laneBorder;
      ctx.beginPath();
      ctx.moveTo(0, TOP_AXIS_H);
      ctx.lineTo(this.width, TOP_AXIS_H);
      ctx.stroke();

      const ticks = this._getTickYears(alt);
      let prevX = -999;
      ctx.font = '600 11px "Yu Gothic UI", "Meiryo", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const y of ticks) {
        const x = this.yearToX(y);
        if (x < LEFT_GUTTER + 24 || x > this.width - 20) continue;
        if (x - prevX < 54) continue;
        prevX = x;
        ctx.fillStyle = y === 1 ? '#fbbf24' : th.textMuted;
        ctx.fillText(formatYear(y), x, TOP_AXIS_H / 2 + 1);
        ctx.strokeStyle = th.gridMajor;
        ctx.beginPath();
        ctx.moveTo(x, TOP_AXIS_H - 6);
        ctx.lineTo(x, TOP_AXIS_H);
        ctx.stroke();
      }

      // 左上コーナー表示
      ctx.fillStyle = th.gutterBg;
      ctx.fillRect(0, 0, LEFT_GUTTER, TOP_AXIS_H);
      ctx.fillStyle = th.textMuted;
      ctx.font = '700 11px "Yu Gothic UI", "Meiryo", sans-serif';
      ctx.textAlign = 'center';
      const axisTitle = this.rollDeg < 30 ? '地域軸 (0°)' : this.rollDeg > 60 ? '分野軸 (90°)' : `回転中 (${Math.round(this.rollDeg)}°)`;
      ctx.fillText(axisTitle, LEFT_GUTTER / 2, TOP_AXIS_H / 2 + 1);
      ctx.restore();
    }

    _drawLeftGutter(ctx, th, count, lanes, top) {
      ctx.save();
      ctx.fillStyle = th.gutterBg;
      ctx.fillRect(0, top, LEFT_GUTTER, this.height - top);
      ctx.strokeStyle = th.laneBorder;
      ctx.beginPath();
      ctx.moveTo(LEFT_GUTTER, 0);
      ctx.lineTo(LEFT_GUTTER, this.height);
      ctx.stroke();

      const t = this.rollDeg / 90;
      const alphaReg = clamp(1 - t * 1.4, 0, 1);
      const alphaFld = clamp((t - 0.3) * 1.4, 0, 1);

      for (let i = 0; i < count; i++) {
        const ln = lanes[i];
        const ly = ln.y0;
        const lh = ln.h;
        const cy = ln.cy;

        // レーン区切り線
        ctx.strokeStyle = th.laneBorder;
        ctx.beginPath();
        ctx.moveTo(0, ly);
        ctx.lineTo(LEFT_GUTTER, ly);
        ctx.stroke();

        // 地域ラベル (0°)
        if (alphaReg > 0.02) {
          const r = DATA.REGIONS[i];
          ctx.globalAlpha = alphaReg;
          ctx.fillStyle = r.color;
          ctx.fillRect(0, ly + 4, 5, Math.max(8, lh - 8));
          ctx.fillStyle = th.text;
          ctx.font = '700 12.5px "Yu Gothic UI", "Meiryo", sans-serif';
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(r.label, 14, cy);
        }

        // 分野ラベル (90°)
        if (alphaFld > 0.02) {
          const f = DATA.FIELDS[i];
          ctx.globalAlpha = alphaFld;
          ctx.fillStyle = f.color;
          ctx.fillRect(0, ly + 4, 5, Math.max(8, lh - 8));
          ctx.fillStyle = th.text;
          ctx.font = '700 12px "Yu Gothic UI", "Meiryo", sans-serif';
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(f.label, 10, cy);
        }
        ctx.globalAlpha = 1;
      }
      ctx.restore();
    }

    _drawBands(ctx, th, alt) {
      const hasFocus = Boolean(this.selected || this.bridgePath);
      const rollFrac = this.rollDeg / 90;

      ctx.save();
      ctx.beginPath();
      ctx.rect(LEFT_GUTTER, TOP_AXIS_H, this.width - LEFT_GUTTER, this.height - TOP_AXIS_H);
      ctx.clip();

      for (const b of DATA.BANDS) {
        const x0 = this.yearToX(b.start);
        const x1 = this.yearToX(b.end);
        if (x1 < LEFT_GUTTER || x0 > this.width) continue;

        // 0°(地域軸)では政治帯を総合歴史年表としてスッキリ見せ、インフラ帯(暦・資源・情報)は回転とともに滑らかに出現！
        let roleFade = 1;
        if (b.field !== 'politics') {
          roleFade = clamp((this.rollDeg - 22) / 38, 0, 1);
          if (roleFade <= 0.02) continue;
        }

        // 90°(分野軸)では政治帯6地域分を「政治レーン上部の薄い6段リボン」へ整列させ、一切重ならない「総合歴史年表リボン」にする！
        const rIdx = this.regionIdx[b.region] ?? 0;
        const regSubOffset = b.sub === 1 ? 0.30 : 0.14;
        const polRibbonOffset = 0.08 + rIdx * 0.068;
        const subOffset = b.field === 'politics'
          ? lerp(regSubOffset, polRibbonOffset, rollFrac)
          : regSubOffset;

        const { y, scale, laneH } = this.getRollY(b.region, b.field, subOffset);
        const targetBh = b.field === 'politics'
          ? lerp(clamp(laneH * 0.16, 15, 22), clamp(laneH * 0.062, 6, 9), rollFrac)
          : clamp(laneH * 0.16, 14, 21);
        const bh = targetBh * scale;

        const drawX0 = Math.max(LEFT_GUTTER - 6, x0);
        const drawX1 = Math.min(this.width + 6, x1);
        const bw = Math.max(3, drawX1 - drawX0);

        const isSel = (this.selected?.kind === 'band' || this.selected?.kind === 'boundary') && this.selected.id === b.id;
        const isHov = (this.hovered?.kind === 'band' || this.hovered?.kind === 'boundary') && this.hovered.id === b.id;

        let baseAlpha = (this.theme === 'dark' ? 0.44 : 0.34) * roleFade;
        if (hasFocus && !isSel) baseAlpha *= 0.42;
        if (isSel || isHov) baseAlpha = this.theme === 'dark' ? 0.88 : 0.56;

        const col = this._getBandColor(b);
        const topY = y - bh / 2;

        ctx.fillStyle = hexToRgba(col, baseAlpha);
        this._roundRect(ctx, drawX0, topY, bw, bh, bh < 10 ? 2 : 5);
        ctx.fill();

        ctx.strokeStyle = isSel ? '#fbbf24' : hexToRgba(col, Math.min(1, baseAlpha + 0.35));
        ctx.lineWidth = isSel ? 2 : 1;
        ctx.stroke();

        // 帯タイトル（高さ・幅ともに十分なときだけ綺麗に表示）
        if (bw > 48 && bh >= 13) {
          ctx.save();
          ctx.beginPath();
          ctx.rect(drawX0 + 5, topY, bw - 10, bh);
          ctx.clip();
          ctx.fillStyle = th.bandText;
          ctx.font = `700 ${bh > 17 ? 11.5 : 10.5}px "Yu Gothic UI", "Meiryo", sans-serif`;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(b.name, drawX0 + 8, y + 0.5);
          ctx.restore();
        }

        this.hitBands.push({ band: b, x: drawX0, y: topY, w: bw, h: Math.max(bh, 10) });

        // 帯の「始まり・終わり」の境目ノッチ（○マーカー）！
        if (bw > 28 && bh >= 12 && (!hasFocus || isSel)) {
          const drawNotch = (nx, edge) => {
            if (nx < LEFT_GUTTER + 4 || nx > this.width - 4) return;
            const nSel = this.selected?.kind === 'boundary' && this.selected.id === b.id && this.selected.edge === edge;
            const nHov = this.hovered?.kind === 'boundary' && this.hovered.id === b.id && this.hovered.edge === edge;
            const nr = (nSel || nHov) ? 6.5 : 4.2;
            ctx.beginPath();
            ctx.arc(nx, y, nr, 0, Math.PI * 2);
            ctx.fillStyle = nSel ? '#fbbf24' : th.notchFill;
            ctx.fill();
            ctx.strokeStyle = nSel || nHov ? '#fbbf24' : col;
            ctx.lineWidth = nSel || nHov ? 2.5 : 1.8;
            ctx.stroke();
            this.hitNotches.push({ band: b, edge, x: nx, y, r: 10 });
          };
          drawNotch(x0, 'start');
          if (b.end < MAX_YEAR) drawNotch(x1, 'end');
        }
      }
      ctx.restore();
    }

    _getLinkCurve(l) {
      const a = this.eventMap[l.from];
      const b = this.eventMap[l.to];
      if (!a || !b) return null;
      const p1 = this._getEventPos(a);
      const p2 = this._getEventPos(b);
      const dx = p2.x - p1.x;
      const dy = p2.y - p1.y;
      const isFeedback = l.type === 'feedback' || dx < -10;
      const bendMag = Math.min(96, Math.abs(dx) * 0.28 + 30);
      const bend = isFeedback ? bendMag * 1.15 : (dy >= 0 ? -bendMag * 0.72 : bendMag * 0.72);
      const cx = (p1.x + p2.x) / 2;
      const cy = (p1.y + p2.y) / 2 + bend;
      const mx = 0.25 * p1.x + 0.5 * cx + 0.25 * p2.x;
      const my = 0.25 * p1.y + 0.5 * cy + 0.25 * p2.y;
      return { p1, p2, cx, cy, mx, my, dx, dy };
    }

    _drawLinks(ctx, th, alt) {
      this.hitLinks = [];
      this.hitLinkPills = [];

      ctx.save();
      ctx.beginPath();
      ctx.rect(LEFT_GUTTER, TOP_AXIS_H, this.width - LEFT_GUTTER, this.height - TOP_AXIS_H);
      ctx.clip();

      const selLink = this.selected?.kind === 'link' ? this.selected.link : null;
      const hovLink = this.hovered?.kind === 'link' ? this.hovered.link : null;

      const activeSet = selLink
        ? new Set([selLink])
        : this.bridgePath
          ? this.bridgePath.links
          : this.hopInfo
            ? this.hopInfo.links
            : null;

      // ホバー中の直接リンクもプレビュー表示
      let hoverLinks = null;
      if (!activeSet && this.hovered?.kind === 'event') {
        hoverLinks = new Set([
          ...(this.outLinks[this.hovered.id] || []),
          ...(this.inLinks[this.hovered.id] || []),
        ]);
      }

      const maxRight = this.width - this.rightInset - 12;

      const drawCurve = (l, highlight, direct) => {
        const cv = this._getLinkCurve(l);
        if (!cv) return;
        const { p1, p2, cx, cy, mx, my, dx, dy } = cv;
        if ((p1.x < LEFT_GUTTER - 200 && p2.x < LEFT_GUTTER - 200) ||
            (p1.x > this.width + 200 && p2.x > this.width + 200)) return;

        const lt = DATA.LINK_TYPES[l.type] || DATA.LINK_TYPES.enable;
        const isSelLink = selLink === l;
        const isHovLink = hovLink === l;

        ctx.save();
        if (highlight) {
          const strong = direct || isSelLink || isHovLink;
          ctx.strokeStyle = hexToRgba(lt.color, strong ? 0.98 : 0.55);
          ctx.lineWidth = isSelLink ? 3.8 : (isHovLink ? 3.2 : (direct ? 2.8 : 1.7));
          if (lt.dash.length) ctx.setLineDash(lt.dash);
          if (strong) {
            ctx.shadowColor = lt.color;
            ctx.shadowBlur = isSelLink ? 14 : (isHovLink ? 11 : 8);
          }
          this.hitLinks.push({ link: l, p1, cx, cy, p2, direct });
        } else {
          ctx.strokeStyle = isHovLink ? hexToRgba(lt.color, 0.72) : th.ghostEdge;
          ctx.lineWidth = isHovLink ? 2.2 : 1;
        }

        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.quadraticCurveTo(cx, cy, p2.x, p2.y);
        ctx.stroke();

        // 矢尻（ハイライト時）
        if (highlight) {
          ctx.setLineDash([]);
          ctx.shadowBlur = 0;
          // 終点から少し手前(t=0.88)の接線方向
          const t = 0.88;
          const ax = (1 - t) * (1 - t) * p1.x + 2 * (1 - t) * t * cx + t * t * p2.x;
          const ay = (1 - t) * (1 - t) * p1.y + 2 * (1 - t) * t * cy + t * t * p2.y;
          const ang = Math.atan2(p2.y - ay, p2.x - ax);
          const sz = isSelLink ? 9.5 : (direct || isHovLink ? 8 : 6);
          ctx.fillStyle = hexToRgba(lt.color, direct || isSelLink || isHovLink ? 0.98 : 0.6);
          ctx.beginPath();
          ctx.moveTo(ax + Math.cos(ang) * 4, ay + Math.sin(ang) * 4);
          ctx.lineTo(ax - Math.cos(ang - 0.55) * sz, ay - Math.sin(ang - 0.55) * sz);
          ctx.lineTo(ax - Math.cos(ang + 0.55) * sz, ay - Math.sin(ang + 0.55) * sz);
          ctx.closePath();
          ctx.fill();

          // 直接リンク・選択中リンクの動詞タグ（「可能にした」等の具体動詞・クリックでLv.2）
          if ((isSelLink || (direct && Math.hypot(dx, dy) > 85) || isHovLink)) {
            if (mx > LEFT_GUTTER + 24 && mx < Math.max(LEFT_GUTTER + 60, maxRight)) {
              ctx.font = '700 10.5px "Yu Gothic UI", "Meiryo", sans-serif';
              const tw = ctx.measureText(l.verb).width + 12;
              const px = clamp(mx - tw / 2, LEFT_GUTTER + 6, Math.max(LEFT_GUTTER + 6, maxRight - tw));
              ctx.fillStyle = th.pillBg;
              this._roundRect(ctx, px, my - 9, tw, 18, 9);
              ctx.fill();
              ctx.strokeStyle = isSelLink ? '#fbbf24' : hexToRgba(lt.color, isHovLink ? 1 : 0.85);
              ctx.lineWidth = isSelLink || isHovLink ? 1.8 : 1.2;
              ctx.stroke();
              ctx.fillStyle = th.text;
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText(l.verb, px + tw / 2, my + 0.5);
              this.hitLinkPills.push({ link: l, x: px - 4, y: my - 11, w: tw + 8, h: 22 });
            }
          }
        }
        ctx.restore();
      };

      // うっすら背景リンク
      if (this.showGhostLinks && !activeSet) {
        for (const l of DATA.LINKS) {
          if (hoverLinks && hoverLinks.has(l)) continue;
          drawCurve(l, false, false);
        }
      } else if (this.showGhostLinks && selLink) {
        // Lv.2 矢印の顕微鏡では他リンクをさらに薄く残して文脈を保つ
        ctx.save();
        ctx.globalAlpha = 0.25;
        for (const l of DATA.LINKS) {
          if (l === selLink) continue;
          drawCurve(l, false, false);
        }
        ctx.restore();
      }

      // ハイライトリンク
      const hiSet = activeSet || hoverLinks;
      if (hiSet) {
        const rootId = (this.bridgePath || selLink) ? null : (this.hopInfo?.root || this.hovered?.id);
        for (const l of hiSet) {
          const isDirect = (this.bridgePath || selLink)
            ? true
            : (l.from === rootId || l.to === rootId);
          drawCurve(l, true, isDirect);
        }
      }
      ctx.restore();
    }

    _drawRipplesAndPulses(ctx) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(LEFT_GUTTER, TOP_AXIS_H, this.width - LEFT_GUTTER, this.height - TOP_AXIS_H);
      ctx.clip();

      // 波紋
      for (const rp of this.ripples) {
        const rx = this.yearToX(rp.year);
        ctx.beginPath();
        ctx.arc(rx, rp.y, rp.r, 0, Math.PI * 2);
        ctx.strokeStyle = hexToRgba(rp.color, clamp(rp.alpha, 0, 1));
        ctx.lineWidth = 2.5;
        ctx.stroke();
      }

      // 光の玉（ビリヤード・パルス）
      for (const p of this.pulses) {
        if (p.delay > 0) continue;
        const cv = this._getLinkCurve(p.link);
        if (!cv) continue;
        const { p1, p2, cx, cy } = cv;

        const tt = p.reverse ? (1 - p.t) : p.t;
        const bx = (1 - tt) * (1 - tt) * p1.x + 2 * (1 - tt) * tt * cx + tt * tt * p2.x;
        const by = (1 - tt) * (1 - tt) * p1.y + 2 * (1 - tt) * tt * cy + tt * tt * p2.y;

        ctx.save();
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 14;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(bx, by, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }

    _drawEvents(ctx, th, alt) {
      const selLink = this.selected?.kind === 'link' ? this.selected.link : null;
      const hovLink = this.hovered?.kind === 'link' ? this.hovered.link : null;
      const hasFocus = Boolean(this.bridgePath || this.hopInfo || selLink);
      ctx.save();
      ctx.beginPath();
      ctx.rect(LEFT_GUTTER, TOP_AXIS_H, this.width - LEFT_GUTTER, this.height - TOP_AXIS_H);
      ctx.clip();

      // ラベル重なり防止用の使用済み矩形リスト
      const placedLabels = [];

      // 重要度・選択順に並べて大事なものを優先描画
      const sorted = [...DATA.EVENTS].sort((a, b) => {
        const aFocus = (this.selected?.id === a.id || (selLink && (selLink.from === a.id || selLink.to === a.id)) || this.bridgePath?.nodes.has(a.id)) ? 10 : 0;
        const bFocus = (this.selected?.id === b.id || (selLink && (selLink.from === b.id || selLink.to === b.id)) || this.bridgePath?.nodes.has(b.id)) ? 10 : 0;
        if (aFocus !== bFocus) return aFocus - bFocus;
        return b.tier - a.tier; // tier1を最後に（手前に）描画
      });

      for (const ev of sorted) {
        const vis = this._getEventVisibility(ev, alt);
        if (vis < 0.06) continue;

        const pos = this._getEventPos(ev);
        if (pos.x < LEFT_GUTTER - 30 || pos.x > this.width + 30) continue;

        const isSel = (this.selected?.kind === 'event' || this.selected?.kind === 'event-deep') && this.selected.id === ev.id;
        const isLinkEnd = Boolean(selLink && (selLink.from === ev.id || selLink.to === ev.id));
        const isHovLinkEnd = Boolean(hovLink && (hovLink.from === ev.id || hovLink.to === ev.id));
        const isHov = this.hovered?.kind === 'event' && this.hovered.id === ev.id;
        const isBridgeA = this.bridgeA === ev.id;
        const isInPath = this.bridgePath?.nodes.has(ev.id);
        const isConnected = this.hopInfo && (this.hopInfo.upstream.has(ev.id) || this.hopInfo.downstream.has(ev.id));

        let alpha = vis;
        if (hasFocus && !isSel && !isLinkEnd && !isHov && !isHovLinkEnd && !isInPath && !isConnected && !isBridgeA) {
          alpha *= selLink ? 0.2 : 0.22;
        }

        const col = this._getEventColor(ev);
        const baseR = ev.tier === 1 ? 17 : ev.tier === 2 ? 14.5 : 12.5;
        const r = baseR * pos.scale * (isSel || isHov || isLinkEnd ? 1.2 : 1.0);

        ctx.save();
        ctx.globalAlpha = alpha;

        // 選択／接続時のグロー
        if (isSel || isLinkEnd || isInPath || isBridgeA) {
          ctx.shadowColor = isSel || isBridgeA || isLinkEnd ? '#fbbf24' : col;
          ctx.shadowBlur = isSel || isLinkEnd ? 16 : 10;
        }

        // アイコン丸バッジ
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, r, 0, Math.PI * 2);
        ctx.fillStyle = th.nodeBg;
        ctx.fill();
        ctx.lineWidth = isSel || isBridgeA || isLinkEnd ? 3.2 : (isConnected || isInPath || isHovLinkEnd ? 2.4 : 1.8);
        ctx.strokeStyle = isSel || isBridgeA || isLinkEnd ? '#fbbf24' : col;
        ctx.stroke();
        ctx.shadowBlur = 0;

        // 絵文字アイコン
        ctx.font = `${Math.round(r * 1.1)}px "Segoe UI Emoji", "Apple Color Emoji", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(ev.icon, pos.x, pos.y + 1);

        // 跳ね数バッジ（選択中で関連するノードのみ）
        if (this.hopInfo && !isSel && isConnected) {
          const dDown = this.hopInfo.downstream.get(ev.id);
          const dUp = this.hopInfo.upstream.get(ev.id);
          const tag = dDown ? `+${dDown}` : dUp ? `-${dUp}` : '';
          if (tag) {
            ctx.fillStyle = dDown ? '#0ea5e9' : '#22c55e';
            ctx.beginPath();
            ctx.arc(pos.x + r * 0.78, pos.y - r * 0.78, 8, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#ffffff';
            ctx.font = '700 9px sans-serif';
            ctx.fillText(tag, pos.x + r * 0.78, pos.y - r * 0.78 + 0.5);
          }
        }

        // ラベル描画（衝突回避付き）
        const mustLabel = isSel || isLinkEnd || isHov || isHovLinkEnd || isInPath || isBridgeA || (isConnected && vis > 0.6);
        const allowLabel = mustLabel || (vis > 0.65 && (ev.tier === 1 || alt.level >= 2));
        if (allowLabel) {
          ctx.font = `${isSel || isLinkEnd || ev.tier === 1 ? 700 : 600} 11px "Yu Gothic UI", "Meiryo", sans-serif`;
          const textW = ctx.measureText(ev.name).width + 10;
          const maxRight = this.width - this.rightInset - 8;
          const lx = clamp(pos.x - textW / 2, LEFT_GUTTER + 6, Math.max(LEFT_GUTTER + 6, maxRight - textW));
          const ly = pos.y + r + 4;
          const lh = 17;

          const collides = !mustLabel && placedLabels.some(rc =>
            !(lx + textW < rc.x - 4 || lx > rc.x + rc.w + 4 || ly + lh < rc.y - 2 || ly > rc.y + rc.h + 2)
          );

          if (!collides) {
            placedLabels.push({ x: lx, y: ly, w: textW, h: lh });
            ctx.fillStyle = th.pillBg;
            this._roundRect(ctx, lx, ly, textW, lh, 5);
            ctx.fill();
            ctx.strokeStyle = isSel || isLinkEnd ? '#fbbf24' : th.pillBorder;
            ctx.lineWidth = isSel || isLinkEnd ? 1.4 : 0.8;
            ctx.stroke();
            ctx.fillStyle = th.text;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(ev.name, lx + textW / 2, ly + lh / 2 + 0.5);
          }
        }

        ctx.restore();
        this.hitEvents.push({ ev, x: pos.x, y: pos.y, r: Math.max(18, r + 4) });
      }

      ctx.restore();
    }

    _drawTooltip(ctx, th) {
      const h = this.hovered;
      let title = '';
      let sub = '';
      let accent = '#38bdf8';

      if (h.kind === 'event') {
        const ev = this.eventMap[h.id];
        if (!ev) return;
        title = `${ev.icon} ${ev.name}（${ev.displayYear}）`;
        sub = ev.tagline;
        accent = this._getEventColor(ev);
      } else if (h.kind === 'link') {
        const l = h.link;
        const a = this.eventMap[l.from];
        const b = this.eventMap[l.to];
        if (!a || !b) return;
        const lt = DATA.LINK_TYPES[l.type] || DATA.LINK_TYPES.enable;
        title = `${a.icon} ${a.name} → ${b.icon} ${b.name}`;
        sub = `【${l.verb}】クリックでつながりを深掘り`;
        accent = lt.color;
      } else if (h.kind === 'boundary') {
        const b = this.bandMap[h.id];
        if (!b) return;
        const isStart = h.edge === 'start';
        title = `⚡ 帯の境目：${b.name} ${isStart ? '開始' : '終了'}（${formatYear(isStart ? b.start : b.end)}）`;
        sub = isStart ? b.startReason : b.endReason;
        accent = '#fbbf24';
      } else if (h.kind === 'band') {
        const b = this.bandMap[h.id];
        if (!b) return;
        title = `▬ ${b.name}（${formatYear(b.start)} 〜 ${formatYear(b.end)}）`;
        sub = '両端の白い○（境目）を押すと「なぜ始まり・終わったか」が開きます';
        accent = this._getBandColor(b);
      } else {
        return;
      }

      ctx.save();
      ctx.font = '700 12.5px "Yu Gothic UI", "Meiryo", sans-serif';
      const w1 = ctx.measureText(title).width;
      ctx.font = '400 11.5px "Yu Gothic UI", "Meiryo", sans-serif';
      const w2 = ctx.measureText(sub).width;
      const boxW = clamp(Math.max(w1, w2) + 24, 180, 380);
      const boxH = 50;

      let bx = this.mouseX + 16;
      let by = this.mouseY - boxH - 12;
      if (bx + boxW > this.width - 12) bx = this.mouseX - boxW - 16;
      if (by < TOP_AXIS_H + 6) by = this.mouseY + 18;

      ctx.fillStyle = th.pillBg;
      ctx.shadowColor = 'rgba(0,0,0,0.35)';
      ctx.shadowBlur = 12;
      this._roundRect(ctx, bx, by, boxW, boxH, 9);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = th.text;
      ctx.font = '700 12.5px "Yu Gothic UI", "Meiryo", sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(title, bx + 12, by + 9, boxW - 24);

      ctx.fillStyle = th.textMuted;
      ctx.font = '400 11px "Yu Gothic UI", "Meiryo", sans-serif';
      ctx.fillText(sub, bx + 12, by + 28, boxW - 24);
      ctx.restore();
    }

    _renderMinimap() {
      if (!this.miniCtx) return;
      const ctx = this.miniCtx;
      const w = this.miniCanvas.width / this.dpr;
      const h = this.miniCanvas.height / this.dpr;
      const th = THEMES[this.theme];

      ctx.save();
      ctx.scale(this.dpr, this.dpr);
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = th.bg;
      ctx.fillRect(0, 0, w, h);

      // 小さなイベントドット群
      for (const ev of DATA.EVENTS) {
        const ux = this.yearToU(ev.year) * w;
        const box = this.rollDeg < 45
          ? this.regionLayout[this.regionIdx[ev.region]]
          : this.fieldLayout[this.fieldIdx[ev.field]];
        const uy = (box ? box.cy : 0.5) * h;
        ctx.fillStyle = this._getEventColor(ev);
        ctx.globalAlpha = 0.75;
        ctx.fillRect(ux - 1.2, uy - 1.2, 2.4, 2.4);
      }
      ctx.globalAlpha = 1;

      // 現在のビューポート枠
      const vx0 = this.camU0 * w;
      const vx1 = this.camU1 * w;
      ctx.fillStyle = 'rgba(56,189,248,0.16)';
      ctx.fillRect(vx0, 0, Math.max(4, vx1 - vx0), h);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(vx0, 0.75, Math.max(4, vx1 - vx0), h - 1.5);
      ctx.restore();
    }

    _roundRect(ctx, x, y, w, h, r) {
      const rr = Math.min(r, w / 2, h / 2);
      ctx.beginPath();
      ctx.moveTo(x + rr, y);
      ctx.arcTo(x + w, y, x + w, y + h, rr);
      ctx.arcTo(x + w, y + h, x, y + h, rr);
      ctx.arcTo(x, y + h, x, y, rr);
      ctx.arcTo(x, y, x + w, y, rr);
      ctx.closePath();
    }

    _distToQuadBezier(px, py, p1, cx, cy, p2) {
      const steps = 12;
      let minDist = Infinity;
      let prevX = p1.x;
      let prevY = p1.y;
      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        const omt = 1 - t;
        const x = omt * omt * p1.x + 2 * omt * t * cx + t * t * p2.x;
        const y = omt * omt * p1.y + 2 * omt * t * cy + t * t * p2.y;
        const dx = x - prevX;
        const dy = y - prevY;
        const lenSq = dx * dx + dy * dy;
        const u = lenSq > 0 ? clamp(((px - prevX) * dx + (py - prevY) * dy) / lenSq, 0, 1) : 0;
        const d = Math.hypot(px - (prevX + u * dx), py - (prevY + u * dy));
        if (d < minDist) minDist = d;
        prevX = x;
        prevY = y;
      }
      return minDist;
    }

    // ---- ヒットテスト ----
    _hitTest(mx, my) {
      if (mx < LEFT_GUTTER || my < TOP_AXIS_H) return null;
      // 1. イベント最優先（手前から）
      for (let i = this.hitEvents.length - 1; i >= 0; i--) {
        const it = this.hitEvents[i];
        if (Math.hypot(mx - it.x, my - it.y) <= it.r) {
          return { kind: 'event', id: it.ev.id };
        }
      }
      // 2. 矢印の動詞バッジ（クリックでLv.2つながり深掘り）
      for (let i = this.hitLinkPills.length - 1; i >= 0; i--) {
        const lp = this.hitLinkPills[i];
        if (mx >= lp.x && mx <= lp.x + lp.w && my >= lp.y && my <= lp.y + lp.h) {
          return { kind: 'link', link: lp.link };
        }
      }
      // 3. 帯の境目ノッチ
      for (let i = this.hitNotches.length - 1; i >= 0; i--) {
        const nt = this.hitNotches[i];
        if (Math.hypot(mx - nt.x, my - nt.y) <= nt.r) {
          return { kind: 'boundary', id: nt.band.id, edge: nt.edge };
        }
      }
      // 4. 因果リンク曲線（ハイライト中のみ）
      for (let i = this.hitLinks.length - 1; i >= 0; i--) {
        const lk = this.hitLinks[i];
        if (this._distToQuadBezier(mx, my, lk.p1, lk.cx, lk.cy, lk.p2) <= 10) {
          return { kind: 'link', link: lk.link };
        }
      }
      // 5. 状態帯
      for (let i = this.hitBands.length - 1; i >= 0; i--) {
        const b = this.hitBands[i];
        if (mx >= b.x && mx <= b.x + b.w && my >= b.y && my <= b.y + b.h) {
          return { kind: 'band', id: b.band.id };
        }
      }
      return null;
    }

    // ---- 入力イベント ----
    _bindEvents() {
      const c = this.canvas;

      c.addEventListener('wheel', (e) => {
        e.preventDefault();
        const rect = c.getBoundingClientRect();
        const mx = e.clientX - rect.left;
        const factor = e.deltaY > 0 ? 1.18 : 1 / 1.18;
        this.zoomBy(factor, mx);
      }, { passive: false });

      c.addEventListener('pointerdown', (e) => {
        const rect = c.getBoundingClientRect();
        this.dragging = true;
        this.dragMoved = false;
        this.dragStartX = e.clientX - rect.left;
        this.dragStartU0 = this.targetU0;
        this.dragStartU1 = this.targetU1;
        c.setPointerCapture(e.pointerId);
      });

      c.addEventListener('pointermove', (e) => {
        const rect = c.getBoundingClientRect();
        const mx = e.clientX - rect.left;
        const my = e.clientY - rect.top;
        this.mouseX = mx;
        this.mouseY = my;

        if (this.dragging) {
          const dx = mx - this.dragStartX;
          if (Math.abs(dx) > 4) this.dragMoved = true;
          const plotW = Math.max(220, this.width - LEFT_GUTTER - 18 - this.rightInset);
          const span = this.dragStartU1 - this.dragStartU0;
          const du = -(dx / plotW) * span;
          let u0 = this.dragStartU0 + du;
          let u1 = this.dragStartU1 + du;
          if (u0 < 0) { u1 -= u0; u0 = 0; }
          if (u1 > 1) { u0 -= (u1 - 1); u1 = 1; }
          this.targetU0 = clamp(u0, 0, 1 - span);
          this.targetU1 = clamp(u1, span, 1);
          c.style.cursor = 'grabbing';
          return;
        }

        this.hovered = this._hitTest(mx, my);
        c.style.cursor = this.hovered ? 'pointer' : 'grab';
      });

      c.addEventListener('pointerup', (e) => {
        if (!this.dragging) return;
        this.dragging = false;
        c.releasePointerCapture(e.pointerId);
        const rect = c.getBoundingClientRect();
        const mx = e.clientX - rect.left;
        const my = e.clientY - rect.top;

        if (!this.dragMoved) {
          const hit = this._hitTest(mx, my);
          if (!hit) {
            if (!this.bridgeMode) this.clearSelection();
          } else if (hit.kind === 'event') {
            this.selectEvent(hit.id, true);
          } else if (hit.kind === 'link') {
            if (!this.bridgeMode) {
              const curId = (this.selected?.kind === 'event' || this.selected?.kind === 'event-deep')
                ? this.selected.id
                : (this.selected?.kind === 'link' ? this.selected.returnEventId : null);
              const retId = (curId === hit.link.from || curId === hit.link.to) ? curId : hit.link.from;
              this.selectLink(hit.link, retId);
            }
          } else if (hit.kind === 'boundary') {
            this.selectBoundary(hit.id, hit.edge);
          } else if (hit.kind === 'band') {
            this.selectBand(hit.id);
          }
        }
        c.style.cursor = this.hovered ? 'pointer' : 'grab';
      });

      c.addEventListener('pointerleave', () => {
        this.hovered = null;
      });

      // ダブルクリックでGoogle Earth風にズバッとズームイン！
      c.addEventListener('dblclick', (e) => {
        const rect = c.getBoundingClientRect();
        const mx = e.clientX - rect.left;
        const my = e.clientY - rect.top;
        const hit = this._hitTest(mx, my);
        if (hit?.kind === 'event') {
          const ev = this.eventMap[hit.id];
          const margin = ev.year > 1750 ? 60 : ev.year > 1000 ? 180 : 450;
          this.flyToYears(ev.year - margin, ev.year + margin);
          this.selectEvent(hit.id, true);
        } else if (hit?.kind === 'band') {
          const b = this.bandMap[hit.id];
          this.flyToYears(b.start, b.end);
          this.selectBand(hit.id);
        } else {
          this.zoomBy(0.45, mx);
        }
      });

      // ミニマップのクリック・ドラッグで移動
      if (this.miniCanvas) {
        let miniDrag = false;
        const moveMini = (e) => {
          const r = this.miniCanvas.getBoundingClientRect();
          const u = clamp((e.clientX - r.left) / r.width, 0, 1);
          const span = this.targetU1 - this.targetU0;
          let u0 = u - span / 2;
          let u1 = u + span / 2;
          if (u0 < 0) { u1 -= u0; u0 = 0; }
          if (u1 > 1) { u0 -= (u1 - 1); u1 = 1; }
          this.targetU0 = clamp(u0, 0, 1 - span);
          this.targetU1 = clamp(u1, span, 1);
        };
        this.miniCanvas.addEventListener('pointerdown', (e) => {
          miniDrag = true;
          this.miniCanvas.setPointerCapture(e.pointerId);
          moveMini(e);
        });
        this.miniCanvas.addEventListener('pointermove', (e) => {
          if (miniDrag) moveMini(e);
        });
        this.miniCanvas.addEventListener('pointerup', (e) => {
          miniDrag = false;
          this.miniCanvas.releasePointerCapture(e.pointerId);
        });
      }

      window.addEventListener('resize', () => this.resize());
    }
  }

  return { Engine, formatYear };
})();
