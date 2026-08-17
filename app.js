(() => {
  const data = Array.isArray(window.VOCAB_DATA) ? window.VOCAB_DATA : [];
  const $ = (id) => document.getElementById(id);
  const today = new Date().toISOString().slice(0, 10);
  const storage = {
    get(key, fallback) { try { return JSON.parse(localStorage.getItem(`wordroom:${key}`)) ?? fallback; } catch { return fallback; } },
    set(key, value) { localStorage.setItem(`wordroom:${key}`, JSON.stringify(value)); }
  };
  const dailyKey = `daily:${today}`;
  const state = {
    level: '全部', unit: '全部', query: '', mode: 'learn', goal: storage.get('goal', 40),
    current: data[0] || null, revealed: false, gridLimit: 40,
    daily: new Set(storage.get(dailyKey, [])), learned: new Set(storage.get('learned', [])),
    review: new Set(storage.get('review', [])),
    streak: storage.get('streak', 0), lastStudy: storage.get('lastStudy', '')
  };

  const filtered = () => data.filter(item => {
    const levelOK = state.level === '全部' || item.level === state.level;
    const unitOK = state.unit === '全部' || item.unit === state.unit;
    const q = state.query.trim().toLowerCase();
    const searchOK = !q || [item.word, item.meaning, item.unit].some(v => String(v).toLowerCase().includes(q));
    return levelOK && unitOK && searchOK;
  });

  const setDaily = () => storage.set(dailyKey, [...state.daily]);
  const touchStreak = () => {
    if (state.lastStudy === today) return;
    const previous = new Date(); previous.setDate(previous.getDate() - 1);
    const prevKey = previous.toISOString().slice(0, 10);
    state.streak = state.lastStudy === prevKey ? state.streak + 1 : 1;
    state.lastStudy = today;
    storage.set('streak', state.streak); storage.set('lastStudy', today);
  };

  function populateUnits() {
    const select = $('unitSelect');
    const units = [...new Set(data.filter(item => state.level === '全部' || item.level === state.level).map(item => item.unit))];
    if (!units.includes(state.unit)) state.unit = '全部';
    select.innerHTML = '<option value="全部">全部单元</option>' + units.map(unit => `<option value="${escapeHtml(unit)}">${escapeHtml(unit)}</option>`).join('');
    select.value = state.unit;
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  }

  function showCurrent(item, fromTile = false) {
    if (!item) return;
    state.current = item; state.revealed = false;
    $('wordText').textContent = item.word;
    $('meaningText').textContent = item.meaning || '回看原释义页，写下你自己的核心义。';
    $('levelTag').textContent = item.level;
    $('unitLabel').textContent = item.unit || '未标注单元';
    $('wordKicker').textContent = `WORD ${String(item.id).padStart(4, '0')}`;
    $('revealText').textContent = '显示释义';
    $('meaningPanel').classList.add('is-hidden');
    $('flipHint').textContent = '点击卡片显示释义';
    const list = filtered();
    const pos = Math.max(0, list.findIndex(x => x.id === item.id));
    $('cardIndex').textContent = `${String(pos + 1).padStart(2, '0')} / ${Math.max(list.length, 1)}`;
    document.querySelectorAll('.word-tile').forEach(tile => tile.classList.toggle('current', Number(tile.dataset.id) === item.id));
    if (fromTile) $('studyCard').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function toggleReveal() {
    state.revealed = !state.revealed;
    $('meaningPanel').classList.toggle('is-hidden', !state.revealed);
    $('revealText').textContent = state.revealed ? '隐藏释义' : '显示释义';
    $('flipHint').textContent = state.revealed ? '再想一次这个词的用法' : '点击卡片显示释义';
  }

  function nextWord() {
    const list = filtered(); if (!list.length) return;
    const currentIndex = list.findIndex(item => item.id === state.current?.id);
    showCurrent(list[(currentIndex + 1 + list.length) % list.length]);
  }

  function markKnown() {
    if (!state.current) return;
    state.daily.add(state.current.id); state.learned.add(state.current.id); state.review.delete(state.current.id);
    setDaily(); storage.set('learned', [...state.learned]); storage.set('review', [...state.review]); touchStreak();
    nextWord(); renderStats(); renderQueue(); renderGrid();
  }

  function markReview() {
    if (!state.current) return;
    state.review.add(state.current.id); storage.set('review', [...state.review]);
    nextWord(); renderStats(); renderQueue();
  }

  function renderStats() {
    const done = state.daily.size;
    const percent = Math.min(100, Math.round(done / Math.max(state.goal, 1) * 100));
    $('goalValue').textContent = `${state.goal} 词`; $('progressGoal').textContent = state.goal;
    $('progressDone').textContent = done; $('progressPercent').textContent = `${percent}%`;
    $('progressBar').style.width = `${percent}%`; $('progressRing').style.setProperty('--progress', `${percent}%`);
    $('learnedToday').textContent = done; $('reviewCount').textContent = state.review.size; $('streakCount').textContent = state.streak;
    $('goalFill').style.width = `${Math.min(100, state.goal / 100 * 100)}%`;
    $('queueCount').textContent = state.review.size;
  }

  function renderQueue() {
    const items = [...state.review].map(id => data.find(item => item.id === id)).filter(Boolean).slice(0, 6);
    $('queueList').innerHTML = items.length ? items.map(item => `<div class="queue-item" data-id="${item.id}"><span class="queue-word">${escapeHtml(item.word)}</span><span class="queue-due">待复习</span></div>`).join('') : '<div class="empty-state">还没有待复习词条<br><small>今天学过的词会在之后回来</small></div>';
    $('queueList').querySelectorAll('.queue-item').forEach(item => item.addEventListener('click', () => {
      const found = data.find(word => word.id === Number(item.dataset.id));
      showCurrent(found, true);
    }));
  }

  function renderGrid() {
    const list = filtered();
    $('searchCount').textContent = list.length.toLocaleString('zh-CN'); $('browseCount').textContent = `${list.length.toLocaleString('zh-CN')} 个词条`;
    const visible = list.slice(0, state.gridLimit);
    $('wordGrid').innerHTML = visible.map(item => `<button class="word-tile ${item.id === state.current?.id ? 'current' : ''}" data-id="${item.id}" type="button"><span class="tile-word">${escapeHtml(item.word)}</span><span class="tile-meaning">${escapeHtml(item.meaning || '待补释义')}</span><span class="tile-level">${escapeHtml(item.level)} · P.${item.page}</span></button>`).join('') || '<div class="empty-state">没有匹配词条</div>';
    $('wordGrid').querySelectorAll('.word-tile').forEach(tile => tile.addEventListener('click', () => {
      showCurrent(data.find(item => item.id === Number(tile.dataset.id)), true);
    }));
    $('loadMore').style.display = list.length > state.gridLimit ? 'block' : 'none';
  }

  function setMode(mode) {
    state.mode = mode;
    document.querySelectorAll('.mode-btn').forEach(button => button.classList.toggle('active', button.dataset.mode === mode));
    if (mode === 'browse') $('browseSection').scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (mode === 'quiz' && !state.revealed) $('flipHint').textContent = '先在心里说出释义，再点击揭晓';
  }

  function init() {
    $('dateChip').textContent = new Date().toLocaleDateString('zh-CN', { month: 'long', day: 'numeric', weekday: 'short' });
    populateUnits(); showCurrent(state.current); renderStats(); renderQueue(); renderGrid();
    document.querySelectorAll('.level-btn').forEach(button => button.addEventListener('click', () => {
      state.level = button.dataset.level; document.querySelectorAll('.level-btn').forEach(x => x.classList.toggle('active', x === button));
      populateUnits(); state.gridLimit = 40; const list = filtered(); showCurrent(list[0] || data[0]); renderGrid();
    }));
    $('unitSelect').addEventListener('change', event => { state.unit = event.target.value; state.gridLimit = 40; const list = filtered(); showCurrent(list[0] || data[0]); renderGrid(); });
    $('searchInput').addEventListener('input', event => { state.query = event.target.value; state.gridLimit = 40; const list = filtered(); showCurrent(list[0] || data[0]); renderGrid(); });
    document.querySelectorAll('.mode-btn').forEach(button => button.addEventListener('click', () => setMode(button.dataset.mode)));
    $('wordStage').addEventListener('click', toggleReveal); $('wordStage').addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); toggleReveal(); } });
    $('revealBtn').addEventListener('click', toggleReveal); $('knowBtn').addEventListener('click', markKnown); $('skipBtn').addEventListener('click', markReview); $('focusBtn').addEventListener('click', () => document.body.classList.toggle('focus-mode'));
    $('loadMore').addEventListener('click', () => { state.gridLimit += 40; renderGrid(); });
    $('goalDown').addEventListener('click', () => { state.goal = Math.max(10, state.goal - 10); storage.set('goal', state.goal); renderStats(); });
    $('goalUp').addEventListener('click', () => { state.goal = Math.min(100, state.goal + 10); storage.set('goal', state.goal); renderStats(); });
    $('themeBtn').addEventListener('click', () => document.body.classList.toggle('light-ink'));
    $('resetBtn').addEventListener('click', () => { if (!confirm('清除本机的学习记录和今日进度？')) return; localStorage.clear(); location.reload(); });
  }
  init();
})();
