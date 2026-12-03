/* WORD RUSH — 90-second chain-word arcade.
 * The twist: CHAIN. After your first word, every word must start with the
 * last letter of the previous word (chain bonus x1.5). COMBO: submit again
 * within 8 seconds to grow the multiplier x2, x3... One grid a day: the
 * daily seed is the calendar date, so everyone plays the same board.
 * Works offline: no network, no libraries, system fonts only. */
(function () {
  'use strict';

  var SIZE = 5;
  var ROUND_SECONDS = 90;
  var COMBO_WINDOW_MS = 8000;
  var MIN_LEN = 3;
  var BEST_KEY = 'wordrush-best';

  /* ---------- seeded RNG (mulberry32) ---------- */
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function dailySeed(date) {
    return date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate();
  }
  function seedLabel(date) {
    var m = String(date.getMonth() + 1).padStart(2, '0');
    var d = String(date.getDate()).padStart(2, '0');
    return '#' + m + d;
  }

  /* ---------- letter frequencies (English, vowels boosted) ---------- */
  var LETTER_BAG =
    'EEEEEEEEEEEEAAAAAAAAAIIIIIIIIIOOOOOOOOTTTTTTTTTNNNNNNNRRRRRRSSSSSSLLLLCCCCUUUDDDDPPMMHHGG' +
    'BBFFYYWWKKVVXZJQ';
  function randomLetter(rng) {
    return LETTER_BAG[Math.floor(rng() * LETTER_BAG.length)];
  }

  /* ---------- grid generation: plant seed words, then fill ---------- */
  function randomPath(rng, len) {
    var cells = [];
    var r = Math.floor(rng() * SIZE), c = Math.floor(rng() * SIZE);
    cells.push([r, c]);
    while (cells.length < len) {
      var dirs = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
      var options = [];
      for (var i = 0; i < dirs.length; i++) {
        var nr = cells[cells.length - 1][0] + dirs[i][0];
        var nc = cells[cells.length - 1][1] + dirs[i][1];
        if (nr < 0 || nr >= SIZE || nc < 0 || nc >= SIZE) continue;
        var used = false;
        for (var j = 0; j < cells.length; j++) if (cells[j][0] === nr && cells[j][1] === nc) { used = true; break; }
        if (!used) options.push([nr, nc]);
      }
      if (options.length === 0) return null;
      cells.push(options[Math.floor(rng() * options.length)]);
    }
    return cells;
  }

  function buildGrid(seed) {
    var rng = mulberry32(seed);
    var grid = [];
    for (var i = 0; i < SIZE * SIZE; i++) grid.push(randomLetter(rng));
    /* Plant 4 dictionary words on the board so good words are always there. */
    var planted = 0, tries = 0;
    while (planted < 4 && tries < 60) {
      tries++;
      var word = WORDS[Math.floor(rng() * WORDS.length)];
      if (word.length < 4 || word.length > 6) continue;
      var path = randomPath(rng, word.length);
      if (!path) continue;
      for (var k = 0; k < path.length; k++) grid[path[k][0] * SIZE + path[k][1]] = word[k].toUpperCase();
      planted++;
    }
    return grid;
  }

  /* ---------- solver: every dictionary word reachable on this grid ---------- */
  var NEIGHBORS = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
  function findableWords(grid) {
    var found = [];
    var byFirst = {};
    for (var w = 0; w < WORDS.length; w++) {
      var word = WORDS[w];
      if (word.length < MIN_LEN || word.length > 7) continue;
      var first = word[0].toUpperCase();
      (byFirst[first] = byFirst[first] || []).push(word);
    }
    function dfs(word, idx, r, c, used) {
      if (idx === word.length) return true;
      for (var d = 0; d < NEIGHBORS.length; d++) {
        var nr = r + NEIGHBORS[d][0], nc = c + NEIGHBORS[d][1];
        if (nr < 0 || nr >= SIZE || nc < 0 || nc >= SIZE) continue;
        var pos = nr * SIZE + nc;
        if (used[pos]) continue;
        if (grid[pos] !== word[idx].toUpperCase()) continue;
        used[pos] = true;
        if (dfs(word, idx + 1, nr, nc, used)) return true;
        used[pos] = false;
      }
      return false;
    }
    for (var i = 0; i < SIZE * SIZE; i++) {
      var starts = byFirst[grid[i]] || [];
      for (var s = 0; s < starts.length; s++) {
        var word = starts[s];
        if (found.indexOf(word) !== -1) continue;
        var used = {};
        used[i] = true;
        if (word.length === 1 || dfs(word, 1, Math.floor(i / SIZE), i % SIZE, used)) found.push(word);
      }
    }
    return found;
  }
  function bestGridFor(seed) {
    var best = null, bestCount = -1;
    for (var attempt = 0; attempt < 12; attempt++) {
      var grid = buildGrid(seed + attempt * 7919);
      var count = findableWords(grid).length;
      if (count > bestCount) { best = grid; bestCount = count; }
      if (count >= 40) break;
    }
    return { grid: best, findable: bestCount };
  }

  /* ---------- scoring ---------- */
  var BASE_POINTS = { 3: 30, 4: 50, 5: 80, 6: 120, 7: 170 };
  function wordPoints(word, combo, chained) {
    var base = BASE_POINTS[word.length] || 170 + (word.length - 7) * 40;
    var pts = base * combo;
    if (chained) pts = Math.round(pts * 1.5);
    return pts;
  }

  /* ---------- sound (tiny WebAudio blips, no files) ---------- */
  var audioCtx = null, muted = false;
  function beep(freq, ms) {
    if (muted) return;
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      var osc = audioCtx.createOscillator(), gain = audioCtx.createGain();
      osc.type = 'sine'; osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.12, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + ms / 1000);
      osc.connect(gain); gain.connect(audioCtx.destination);
      osc.start(); osc.stop(audioCtx.currentTime + ms / 1000);
    } catch (e) { /* audio is garnish; a silent game still plays */ }
  }

  /* ---------- state ---------- */
  var state = {
    grid: [], findable: 0, seed: 0,
    path: [],                 // indices of selected cells, in order
    dragging: false,
    score: 0, combo: 1, topCombo: 1,
    lastSubmitAt: 0, chainLetter: null,   // chainLetter: next word must start with this
    found: [],                // {word, points, chained}
    bestWord: null,
    timeLeft: ROUND_SECONDS, running: false, over: false,
    timerId: null, streakId: null,
    kb: { r: 2, c: 2 },       // keyboard cursor
  };
  var $ = function (id) { return document.getElementById(id); };

  function fmtTime(sec) {
    var m = Math.floor(sec / 60), s = sec % 60;
    return m + ':' + String(s).padStart(2, '0');
  }
  function wordOfPath() {
    return state.path.map(function (i) { return state.grid[i]; }).join('');
  }
  function adjacent(a, b) {
    var ar = Math.floor(a / SIZE), ac = a % SIZE, br = Math.floor(b / SIZE), bc = b % SIZE;
    return Math.abs(ar - br) <= 1 && Math.abs(ac - bc) <= 1 && a !== b;
  }

  /* ---------- rendering ---------- */
  function renderGrid() {
    var gridEl = $('grid');
    gridEl.innerHTML = '';
    state.grid.forEach(function (letter, i) {
      var b = document.createElement('button');
      b.className = 'tile';
      b.textContent = letter;
      b.dataset.index = i;
      b.disabled = !state.running;
      b.setAttribute('aria-label', 'Letter ' + letter);
      gridEl.appendChild(b);
    });
    drawPath();
  }
  function drawPath() {
    var svg = $('path-svg');
    svg.innerHTML = '';
    if (state.path.length < 2) return;
    var gridEl = $('grid');
    var rect = gridEl.getBoundingClientRect();
    var tiles = gridEl.children;
    var pts = state.path.map(function (i) {
      var r = tiles[i].getBoundingClientRect();
      return [r.left - rect.left + r.width / 2, r.top - rect.top + r.height / 2];
    });
    var path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    var d = 'M ' + pts.map(function (p) { return p[0].toFixed(1) + ' ' + p[1].toFixed(1); }).join(' L ');
    path.setAttribute('d', d);
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', '#14a08a');
    path.setAttribute('stroke-width', '7');
    path.setAttribute('stroke-linecap', 'round');
    path.setAttribute('stroke-linejoin', 'round');
    path.setAttribute('opacity', '0.85');
    svg.appendChild(path);
  }
  function renderHud() {
    $('timer').textContent = fmtTime(Math.max(0, state.timeLeft));
    $('hud-timer').classList.toggle('low', state.running && state.timeLeft <= 10);
    $('score').textContent = state.score.toLocaleString('en-US');
    $('combo-mult').textContent = '×' + state.combo;
    $('combo-mult').classList.toggle('hot', state.combo >= 3);
    var chain = $('chain-line');
    if (state.chainLetter) {
      chain.innerHTML = '🔗 Chain: your next word must start with <b>' + state.chainLetter + '</b> — chain words earn ×1.5';
    } else {
      chain.textContent = '🔗 Chain: any word to start — then each word must begin with the last letter of the previous word.';
    }
    var word = wordOfPath();
    $('cw-text').textContent = word || '—';
    var cw = $('current-word');
    if (word.length >= MIN_LEN) {
      var chained = !!state.chainLetter && word[0] === state.chainLetter;
      var pts = wordPoints(word, state.combo, chained);
      $('cw-points').textContent = '+' + pts + (chained ? ' (chain!)' : '');
      cw.classList.toggle('invalid', !WORD_SET.has(word.toLowerCase()));
    } else {
      $('cw-points').textContent = '';
      cw.classList.remove('invalid');
    }
    $('found-count').textContent = state.found.length;
    $('best-word').textContent = 'Best: ' + (state.bestWord ? state.bestWord.toUpperCase() : '—');
    var list = $('found-list');
    if (state.found.length === 0) {
      list.innerHTML = '<span class="found-empty">No words yet — drag across letters to spell one.</span>';
    } else {
      list.innerHTML = state.found.map(function (f) {
        return '<span class="chip' + (f.chained ? ' chain' : '') + '">' + f.word.toUpperCase() + ' +' + f.points + '</span>';
      }).join('');
    }
    /* tile highlight */
    var tiles = $('grid').children;
    for (var i = 0; i < tiles.length; i++) {
      tiles[i].classList.toggle('selected', state.path.indexOf(i) !== -1);
      tiles[i].classList.toggle('last', state.path.length > 0 && state.path[state.path.length - 1] === i);
      tiles[i].classList.toggle('kb-cursor', state.kb.r * SIZE + state.kb.c === i && !state.dragging);
    }
  }
  function toast(msg) {
    var t = $('toast');
    t.textContent = msg;
    t.classList.remove('hidden');
    setTimeout(function () { t.classList.add('hidden'); }, 1800);
  }

  /* ---------- combo / streak bar ---------- */
  function tickStreak() {
    var fill = $('streak-fill');
    if (!state.running || !state.lastSubmitAt) { fill.style.width = '0%'; return; }
    var left = COMBO_WINDOW_MS - (Date.now() - state.lastSubmitAt);
    fill.style.width = Math.max(0, left / COMBO_WINDOW_MS * 100) + '%';
    if (left <= 0 && state.combo > 1) {
      state.combo = 1;
      renderHud();
    }
  }

  /* ---------- word submission ---------- */
  function submitWord() {
    if (!state.running) return;
    var word = wordOfPath();
    if (word.length < MIN_LEN) { toast('Too short — need ' + MIN_LEN + '+ letters'); clearPath(); return; }
    if (state.chainLetter && word[0] !== state.chainLetter) {
      toast('Chain broken! Must start with ' + state.chainLetter);
      beep(160, 200);
      clearPath();
      return;
    }
    var lower = word.toLowerCase();
    if (!WORD_SET.has(lower)) {
      toast('"' + word + '" is not in the dictionary');
      beep(160, 200);
      clearPath();
      return;
    }
    if (state.found.some(function (f) { return f.word === lower; })) {
      toast('Already found "' + word + '"');
      clearPath();
      return;
    }
    var chained = !!state.chainLetter;
    var now = Date.now();
    if (state.lastSubmitAt && now - state.lastSubmitAt <= COMBO_WINDOW_MS) {
      state.combo = Math.min(9, state.combo + 1);
    } else {
      state.combo = 1;
    }
    state.topCombo = Math.max(state.topCombo, state.combo);
    var pts = wordPoints(lower, state.combo, chained);
    state.score += pts;
    state.found.push({ word: lower, points: pts, chained: chained });
    if (!state.bestWord || lower.length > state.bestWord.length) state.bestWord = lower;
    state.chainLetter = word[word.length - 1];
    state.lastSubmitAt = now;
    beep(chained ? 880 : 660, 120);
    if (state.combo >= 2) toast('COMBO ×' + state.combo + ' — +' + pts + ' points');
    clearPath();
    renderHud();
  }
  function clearPath() {
    state.path = [];
    drawPath();
    renderHud();
  }

  /* ---------- round control ---------- */
  function newRound(seed, label) {
    var made = bestGridFor(seed);
    state.grid = made.grid;
    state.findable = made.findable;
    state.seed = seed;
    state.path = [];
    state.score = 0; state.combo = 1; state.topCombo = 1;
    state.lastSubmitAt = 0; state.chainLetter = null;
    state.found = []; state.bestWord = null;
    state.timeLeft = ROUND_SECONDS; state.over = false;
    $('seed-label').textContent = label;
    $('seed-label-start').textContent = label;
    renderGrid();
    renderHud();
  }
  function startRound() {
    if (state.running) return;
    state.running = true;
    $('screen-start').classList.add('hidden');
    $('screen-end').classList.add('hidden');
    renderGrid();
    renderHud();
    state.timerId = setInterval(function () {
      state.timeLeft--;
      if (state.timeLeft <= 0) { endRound(); return; }
      if (state.timeLeft <= 10) beep(440, 60);
      renderHud();
    }, 1000);
    state.streakId = setInterval(tickStreak, 100);
  }
  function endRound() {
    clearInterval(state.timerId);
    clearInterval(state.streakId);
    state.running = false;
    state.over = true;
    state.timeLeft = 0;
    clearPath();
    renderGrid();
    renderHud();
    var best = 0;
    try { best = Number(localStorage.getItem(BEST_KEY) || 0); } catch (e) {}
    if (state.score > best) {
      try { localStorage.setItem(BEST_KEY, String(state.score)); } catch (e) {}
      best = state.score;
    }
    $('final-score').textContent = state.score.toLocaleString('en-US');
    $('final-words').textContent = state.found.length;
    $('final-best').textContent = state.bestWord ? state.bestWord.toUpperCase() : '—';
    $('final-combo').textContent = '×' + state.topCombo;
    $('final-list').innerHTML = state.found.length
      ? state.found.map(function (f) { return '<span class="chip' + (f.chained ? ' chain' : '') + '">' + f.word.toUpperCase() + ' +' + f.points + '</span>'; }).join('')
      : '<span class="found-empty">No words found — try the daily seed again!</span>';
    $('device-best').textContent = best.toLocaleString('en-US');
    $('screen-end').classList.remove('hidden');
    beep(523, 200); setTimeout(function () { beep(392, 300); }, 180);
  }

  /* ---------- input: drag / touch ---------- */
  function cellFromEvent(e) {
    var el = document.elementFromPoint(e.clientX, e.clientY);
    if (!el || !el.classList || !el.classList.contains('tile')) return -1;
    return Number(el.dataset.index);
  }
  function tryAddCell(i) {
    if (i < 0 || state.path.indexOf(i) !== -1) return;
    if (state.path.length > 0 && !adjacent(state.path[state.path.length - 1], i)) return;
    state.path.push(i);
    beep(520 + state.path.length * 60, 50);
    drawPath();
    renderHud();
  }
  function bindInput() {
    var gridEl = $('grid');
    gridEl.addEventListener('pointerdown', function (e) {
      if (!state.running) return;
      e.preventDefault();
      state.dragging = true;
      state.path = [];
      tryAddCell(cellFromEvent(e));
    });
    gridEl.addEventListener('pointermove', function (e) {
      if (!state.dragging || !state.running) return;
      tryAddCell(cellFromEvent(e));
    });
    window.addEventListener('pointerup', function () {
      if (!state.dragging) return;
      state.dragging = false;
      if (state.path.length >= MIN_LEN) submitWord(); else clearPath();
    });
    /* Keyboard: arrows move a cursor, Space selects, Enter submits. */
    document.addEventListener('keydown', function (e) {
      if (!$('screen-start').classList.contains('hidden') || !$('screen-end').classList.contains('hidden')) {
        if (e.key === 'Enter') {
          if (!$('screen-start').classList.contains('hidden')) startRound();
          else if (!$('screen-end').classList.contains('hidden')) playAgain();
        }
        return;
      }
      if (!state.running) return;
      var k = state.kb;
      if (e.key === 'ArrowUp') { k.r = Math.max(0, k.r - 1); e.preventDefault(); }
      else if (e.key === 'ArrowDown') { k.r = Math.min(SIZE - 1, k.r + 1); e.preventDefault(); }
      else if (e.key === 'ArrowLeft') { k.c = Math.max(0, k.c - 1); e.preventDefault(); }
      else if (e.key === 'ArrowRight') { k.c = Math.min(SIZE - 1, k.c + 1); e.preventDefault(); }
      else if (e.key === ' ') { tryAddCell(k.r * SIZE + k.c); e.preventDefault(); }
      else if (e.key === 'Enter') { submitWord(); e.preventDefault(); }
      else if (e.key === 'Escape') { clearPath(); }
      else if (e.key === 's' || e.key === 'S') { shuffleGrid(); }
      else if (e.key === 'h' || e.key === 'H') { showHelp(); }
      else if (e.key === 'm' || e.key === 'M') { toggleSound(); }
      renderHud();
    });
    $('btn-submit').addEventListener('click', submitWord);
    $('btn-shuffle').addEventListener('click', shuffleGrid);
    $('btn-play').addEventListener('click', startRound);
    $('btn-again').addEventListener('click', playAgain);
    $('btn-daily').addEventListener('click', function () {
      var today = new Date();
      newRound(dailySeed(today), seedLabel(today));
      startRound();
    });
    $('btn-help').addEventListener('click', showHelp);
    $('btn-sound').addEventListener('click', toggleSound);
    window.addEventListener('resize', drawPath);
  }
  function shuffleGrid() {
    if (!state.running) return;
    var rng = mulberry32((Math.random() * 1e9) | 0);
    var letters = state.grid.slice();
    for (var i = letters.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      var t = letters[i]; letters[i] = letters[j]; letters[j] = t;
    }
    state.grid = letters;
    state.combo = 1;
    clearPath();
    renderGrid();
    toast('Shuffled — combo reset');
  }
  function playAgain() {
    var seed = (Math.random() * 1e9) | 0;
    newRound(seed, 'random #' + String(seed).slice(0, 4));
    startRound();
  }
  function showHelp() {
    if (state.running) {
      /* No pause in a 90-second arcade round — point at the live rule instead. */
      toast(state.chainLetter
        ? 'Chain: next word must start with ' + state.chainLetter + ' — drag letters, Enter submits'
        : 'Drag across touching letters to spell a word — Enter submits');
      return;
    }
    $('screen-end').classList.add('hidden');
    $('screen-start').classList.remove('hidden');
  }
  function toggleSound() {
    muted = !muted;
    $('btn-sound').textContent = muted ? '🔇' : '🔊';
  }

  /* ---------- screenshot demo states (?shot=start|play|end) ---------- */
  function applyShotMode() {
    var params = new URLSearchParams(location.search);
    var shot = params.get('shot');
    var seed = Number(params.get('seed') || dailySeed(new Date()));
    if (!shot) return;
    var today = new Date();
    newRound(seed, seedLabel(today));
    if (shot === 'start') {
      $('screen-start').classList.remove('hidden');
      return;
    }
    /* play: pre-fill a mid-game state with real words from this grid */
    $('screen-start').classList.add('hidden');
    state.running = true;
    state.timeLeft = 47;
    var found = findableWords(state.grid);
    var used = 0;
    var prevLast = null;
    for (var i = 0; i < found.length && used < 3; i++) {
      var w = found[i];
      if (prevLast && w[0].toUpperCase() !== prevLast) continue;
      var chained = !!prevLast;
      var pts = wordPoints(w, used + 1, chained);
      state.score += pts;
      state.found.push({ word: w, points: pts, chained: chained });
      if (!state.bestWord || w.length > state.bestWord.length) state.bestWord = w;
      prevLast = w[w.length - 1].toUpperCase(); /* chain letter is a grid letter: uppercase */
      used++;
    }
    state.combo = Math.min(3, Math.max(1, used));
    state.topCombo = state.combo;
    state.chainLetter = prevLast;
    state.lastSubmitAt = Date.now() - 2000;
    /* select the next chained word's path on the board for the shot */
    if (shot === 'play') {
      var next = null;
      for (var j = 0; j < found.length; j++) {
        if (found[j][0].toUpperCase() === state.chainLetter && state.found.every(function (f) { return f.word !== found[j]; })) { next = found[j]; break; }
      }
      if (next) state.path = pathForWord(next);
      renderGrid();
      renderHud();
      tickStreak();
      return;
    }
    if (shot === 'end') {
      state.timeLeft = 0;
      state.running = false;
      state.over = true;
      renderGrid();
      renderHud();
      $('final-score').textContent = state.score.toLocaleString('en-US');
      $('final-words').textContent = state.found.length;
      $('final-best').textContent = state.bestWord ? state.bestWord.toUpperCase() : '—';
      $('final-combo').textContent = '×' + state.topCombo;
      $('final-list').innerHTML = state.found.map(function (f) {
        return '<span class="chip' + (f.chained ? ' chain' : '') + '">' + f.word.toUpperCase() + ' +' + f.points + '</span>';
      }).join('');
      $('device-best').textContent = state.score.toLocaleString('en-US');
      $('screen-end').classList.remove('hidden');
    }
  }
  function pathForWord(word) {
    var target = word.toUpperCase();
    var path = [];
    function dfs(idx, r, c, used) {
      if (idx === target.length) return true;
      for (var d = 0; d < NEIGHBORS.length; d++) {
        var nr = r + NEIGHBORS[d][0], nc = c + NEIGHBORS[d][1];
        if (nr < 0 || nr >= SIZE || nc < 0 || nc >= SIZE) continue;
        var pos = nr * SIZE + nc;
        if (used[pos] || state.grid[pos] !== target[idx]) continue;
        used[pos] = true; path.push(pos);
        if (dfs(idx + 1, nr, nc, used)) return true;
        used[pos] = false; path.pop();
      }
      return false;
    }
    for (var i = 0; i < SIZE * SIZE; i++) {
      if (state.grid[i] !== target[0]) continue;
      var used = {}; used[i] = true; path = [i];
      if (target.length === 1 || dfs(1, Math.floor(i / SIZE), i % SIZE, used)) return path;
      path = [];
    }
    return [];
  }

  /* ---------- boot ---------- */
  function boot() {
    var today = new Date();
    var seed = dailySeed(today);
    newRound(seed, seedLabel(today));
    bindInput();
    applyShotMode();
    renderHud();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  /* Node test hook (ignored in the browser). */
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { buildGrid: buildGrid, findableWords: findableWords, bestGridFor: bestGridFor, wordPoints: wordPoints, dailySeed: dailySeed, WORDS: WORDS };
  }
})();
