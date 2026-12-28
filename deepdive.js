// HistoryEarthPrototype — Lv.2 深掘り（Gemini因果解説・対話 / Wikipedia図版 / YouTube動画）
// データ取得・メモリキャッシュ・CORS/オフライン時のフォールバックを担当

window.HistoryEarthDeepDive = (function () {
  const DATA = window.HISTORY_EARTH_DATA;
  const PROXY_BASE = 'https://youtube-proxy-server-466107255470.asia-northeast1.run.app';
  const GEMINI_MODEL = 'gemini-2.5-flash';

  const bridgeCache = new Map();
  const eventCache = new Map();
  const wikiCache = new Map();
  const ytCache = new Map();
  const qaHistory = new Map();

  function cleanTitle(name) {
    return String(name || '')
      .replace(/[（(][^）)]*[）)]/g, '')
      .replace(/[・〜~]/g, ' ')
      .trim();
  }

  function fetchWithTimeout(url, options = {}, timeoutMs = 12000) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    return fetch(url, { ...options, signal: ctrl.signal })
      .finally(() => clearTimeout(timer));
  }

  function extractJson(text) {
    if (!text) return null;
    const raw = String(text).trim();
    // コードブロック ```json ... ``` 優先
    const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
    const candidate = fenced ? fenced[1].trim() : raw;
    try {
      return JSON.parse(candidate);
    } catch (_) {
      const start = candidate.indexOf('{');
      const end = candidate.lastIndexOf('}');
      if (start !== -1 && end > start) {
        try {
          return JSON.parse(candidate.slice(start, end + 1));
        } catch (__) {
          return null;
        }
      }
      return null;
    }
  }

  function getHintForLink(fromEv, toEv, link) {
    const key = `${link.from}->${link.to}`;
    const stored = DATA.DEEP_DIVE_HINTS?.links?.[key];
    if (stored) {
      return {
        steps: stored.steps || [link.note],
        questions: stored.questions || ['なぜこのつながりが起きた？', '間の重要人物や出来事は？'],
        wikiQuery: stored.wikiQuery || `${cleanTitle(fromEv.name)} ${cleanTitle(toEv.name)}`,
        ytQuery: stored.ytQuery || `${cleanTitle(fromEv.name)} ${cleanTitle(toEv.name)} 歴史`,
      };
    }
    return {
      steps: [
        link.note,
        `${fromEv.displayYear}の「${fromEv.name}」と${toEv.displayYear}の「${toEv.name}」は「${link.verb}」という関係で結ばれています。`,
      ],
      questions: ['なぜこのつながりが起きた？', '間の重要人物や出来事は？'],
      wikiQuery: `${cleanTitle(fromEv.name)} ${cleanTitle(toEv.name)}`,
      ytQuery: `${cleanTitle(fromEv.name)} ${cleanTitle(toEv.name)} 歴史`,
    };
  }

  function getHintForEvent(ev) {
    const stored = DATA.DEEP_DIVE_HINTS?.events?.[ev.id];
    if (stored) {
      return {
        wikiQuery: stored.wikiQuery || cleanTitle(ev.name),
        ytQuery: stored.ytQuery || `${cleanTitle(ev.name)} 歴史`,
        questions: stored.questions || ['当時の暮らしはどう変わった？', '意外なきっかけや裏話は？'],
      };
    }
    return {
      wikiQuery: cleanTitle(ev.name),
      ytQuery: `${cleanTitle(ev.name)} 歴史`,
      questions: ['当時の暮らしはどう変わった？', '意外なきっかけや裏話は？'],
    };
  }

  function getQaHistory(cacheKey) {
    if (!qaHistory.has(cacheKey)) qaHistory.set(cacheKey, []);
    return qaHistory.get(cacheKey);
  }

  async function callGemini(prompt) {
    const res = await fetchWithTimeout(`${PROXY_BASE}/api/gemini`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: GEMINI_MODEL, prompt }),
    }, 14000);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (!data || !data.text) throw new Error('Empty Gemini response');
    return String(data.text);
  }

  async function fetchLinkBridge(fromEv, toEv, link) {
    const key = `${link.from}->${link.to}`;
    if (bridgeCache.has(key)) return bridgeCache.get(key);

    const hint = getHintForLink(fromEv, toEv, link);
    const hasCurated = Boolean(DATA.DEEP_DIVE_HINTS?.links?.[key]);

    const prompt = [
      'あなたは世界史・科学技術史の優秀な案内人です。',
      '年表上で次の2つの出来事を結ぶ「因果の矢印の中身」を、高校生にもわかる平易な日本語で説明してください。',
      `起点(IN): ${fromEv.name}（${fromEv.displayYear}）— ${fromEv.summary}`,
      `終点(OUT): ${toEv.name}（${toEv.displayYear}）— ${toEv.summary}`,
      `関係ラベル: ${link.verb}（補足: ${link.note}）`,
      '',
      '次のJSONのみを出力してください（余計な前置きや説明は不要）:',
      '{',
      '  "steps": ["1段階目(35〜55文字)", "2段階目(35〜55文字)", "3段階目(35〜55文字)"],',
      '  "questions": ["深掘り質問1(20文字以内)", "深掘り質問2(20文字以内)"]',
      '}',
    ].join('\n');

    try {
      const text = await callGemini(prompt);
      const parsed = extractJson(text);
      if (parsed && Array.isArray(parsed.steps) && parsed.steps.length >= 2) {
        const result = {
          steps: parsed.steps.slice(0, 4).map(s => String(s).trim()).filter(Boolean),
          questions: (Array.isArray(parsed.questions) && parsed.questions.length
            ? parsed.questions.slice(0, 3).map(q => String(q).trim()).filter(Boolean)
            : hint.questions),
          source: 'gemini',
          offlineHint: false,
        };
        bridgeCache.set(key, result);
        return result;
      }
      throw new Error('Invalid JSON structure');
    } catch (_) {
      const fallback = {
        steps: hint.steps,
        questions: hint.questions,
        source: hasCurated ? 'local' : 'fallback',
        offlineHint: true,
      };
      // 一時的なオフライン連打を防ぐためセッション中はキャッシュ（offlineHintフラグ付き）
      bridgeCache.set(key, fallback);
      return fallback;
    }
  }

  async function fetchEventBackground(ev, upLinks, downLinks) {
    const key = ev.id;
    if (eventCache.has(key)) return eventCache.get(key);

    const hint = getHintForEvent(ev);
    const upNames = (upLinks || []).map(l => `${DATA.EVENTS.find(e => e.id === l.from)?.name || ''}(${l.verb})`).join('、');
    const downNames = (downLinks || []).map(l => `${DATA.EVENTS.find(e => e.id === l.to)?.name || ''}(${l.verb})`).join('、');

    const prompt = [
      'あなたは世界史・科学技術史の優秀な案内人です。',
      '次の出来事について、歴史の流れの中での意味や背景を平易な日本語で3段階に整理してください。',
      `出来事: ${ev.name}（${ev.displayYear}）`,
      `概要: ${ev.summary}`,
      `視点: ${ev.highlight}`,
      upNames ? `上流(IN): ${upNames}` : '',
      downNames ? `下流(OUT): ${downNames}` : '',
      '',
      '次のJSONのみを出力してください:',
      '{',
      '  "steps": ["背景や動機(35〜55文字)", "仕組みや転換点(35〜55文字)", "現代への響き(35〜55文字)"],',
      '  "questions": ["深掘り質問1(20文字以内)", "深掘り質問2(20文字以内)"]',
      '}',
    ].filter(Boolean).join('\n');

    try {
      const text = await callGemini(prompt);
      const parsed = extractJson(text);
      if (parsed && Array.isArray(parsed.steps) && parsed.steps.length >= 2) {
        const result = {
          steps: parsed.steps.slice(0, 4).map(s => String(s).trim()).filter(Boolean),
          questions: (Array.isArray(parsed.questions) && parsed.questions.length
            ? parsed.questions.slice(0, 3).map(q => String(q).trim()).filter(Boolean)
            : hint.questions),
          source: 'gemini',
          offlineHint: false,
        };
        eventCache.set(key, result);
        return result;
      }
      throw new Error('Invalid JSON structure');
    } catch (_) {
      const fallback = {
        steps: [
          ev.tagline,
          ev.summary,
          ev.highlight,
        ].filter(Boolean),
        questions: hint.questions,
        source: 'local',
        offlineHint: true,
      };
      eventCache.set(key, fallback);
      return fallback;
    }
  }

  async function askFollowUp(cacheKey, contextLabel, contextSummary, question) {
    const hist = getQaHistory(cacheKey);
    const recent = hist.slice(-4).map(item => `Q: ${item.q}\nA: ${item.a}`).join('\n\n');

    const prompt = [
      'あなたは世界史・科学技術史の優秀な案内人です。',
      `対象: ${contextLabel}`,
      `前提: ${contextSummary}`,
      recent ? `\nこれまでの会話:\n${recent}` : '',
      `\n新しい質問: ${question}`,
      '',
      '次のJSONのみを出力してください。answerは3〜5行(120〜220文字程度)で簡潔・具体的に。',
      '{',
      '  "answer": "回答本文（改行可、マークダウン記号なし）",',
      '  "nextQuestions": ["次に聞きたくなる質問1(18文字以内)", "次に聞きたくなる質問2(18文字以内)"]',
      '}',
    ].join('\n');

    try {
      const text = await callGemini(prompt);
      const parsed = extractJson(text);
      const answer = parsed?.answer
        ? String(parsed.answer).trim()
        : text.replace(/```[\s\S]*?```/g, '').trim();
      const nextQuestions = Array.isArray(parsed?.nextQuestions)
        ? parsed.nextQuestions.slice(0, 2).map(q => String(q).trim()).filter(Boolean)
        : [];
      const entry = { q: question, a: answer, nextQuestions, error: false };
      hist.push(entry);
      return entry;
    } catch (err) {
      const isServer = err && String(err.message || '').startsWith('HTTP ');
      return {
        q: question,
        a: isServer
          ? `AIプロキシサーバー側でエラーが発生しました（${err.message}）。プロキシ側のAPIキー設定等をご確認ください。`
          : 'AIサーバーへ接続できませんでした。GitHub Pages または http://localhost:3000 で起動するとAI対話が有効になります。',
        nextQuestions: [],
        error: true,
      };
    }
  }

  async function fetchWikipedia(query) {
    const q = String(query || '').trim();
    if (!q) return { items: [], searchUrl: 'https://ja.wikipedia.org/', error: false };
    if (wikiCache.has(q)) return wikiCache.get(q);

    const searchUrl = `https://ja.wikipedia.org/w/index.php?search=${encodeURIComponent(q)}`;
    const apiUrl = `https://ja.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(q)}&gsrlimit=2&prop=pageimages|extracts|info&inprop=url&pithumbsize=320&exintro=1&explaintext=1&exsentences=3&format=json&origin=*`;

    try {
      const res = await fetchWithTimeout(apiUrl, {}, 10000);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      const pages = Object.values(json?.query?.pages || {})
        .sort((a, b) => (a.index || 0) - (b.index || 0))
        .map(p => ({
          title: p.title || '',
          extract: (p.extract || '').trim(),
          thumbnail: p.thumbnail?.source || null,
          url: p.fullurl || `https://ja.wikipedia.org/wiki/${encodeURIComponent(p.title || '')}`,
        }))
        .filter(p => p.title);
      const result = { items: pages, searchUrl, error: false };
      wikiCache.set(q, result);
      return result;
    } catch (_) {
      return { items: [], searchUrl, error: true };
    }
  }

  async function fetchYouTube(query) {
    const q = String(query || '').trim();
    const searchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`;
    if (!q) return { videos: [], searchUrl, error: false };
    if (ytCache.has(q)) return ytCache.get(q);

    try {
      const res = await fetchWithTimeout(`${PROXY_BASE}/api/search?q=${encodeURIComponent(q)}&limit=3`, {}, 10000);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const list = await res.json();
      const videos = Array.isArray(list) ? list.slice(0, 3) : [];
      const result = { videos, searchUrl, error: false };
      ytCache.set(q, result);
      return result;
    } catch (_) {
      return { videos: [], searchUrl, error: true };
    }
  }

  function clearRetryableCaches() {
    for (const [k, v] of bridgeCache.entries()) {
      if (v.offlineHint) bridgeCache.delete(k);
    }
    for (const [k, v] of eventCache.entries()) {
      if (v.offlineHint) eventCache.delete(k);
    }
  }

  return {
    getHintForLink,
    getHintForEvent,
    getQaHistory,
    fetchLinkBridge,
    fetchEventBackground,
    askFollowUp,
    fetchWikipedia,
    fetchYouTube,
    clearRetryableCaches,
  };
})();
