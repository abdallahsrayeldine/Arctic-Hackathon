/* Snake x 2048 browser shell. No storage, cookies, network or navigation. */
(function () {
  var L = window.SnakeLogic;
  var canvas = document.getElementById("board");
  var ctx = canvas.getContext("2d");
  var scoreEl = document.getElementById("score");
  var bestEl = document.getElementById("best");
  var overlay = document.getElementById("overlay");
  var overlayText = document.getElementById("overlay-text");
  var overlayTitle = document.getElementById("overlay-title");
  var overlayBtn = document.getElementById("restart");
  var TICK = 170;
  var st, best = 0, queued = null, timer = null, paused = false, scoreHidden = false;

  var COLORS = { 2: "#2dd4bf", 4: "#5eead4", 8: "#f5a524", 16: "#fb923c", 32: "#f87171", 64: "#e879f9", 128: "#a78bfa", 256: "#60a5fa", 512: "#34d399", 1024: "#facc15", 2048: "#ffffff" };
  function colorFor(v) { return COLORS[v] || "#ffffff"; }

  // Ready state: board drawn, nothing moves until the first direction input (or Space / the Start button).
  function ready() {
    clearInterval(timer);
    st = L.newGame({ size: 10 });
    queued = null; paused = false; scoreHidden = false;
    overlayTitle.textContent = "READY";
    overlayTitle.className = "ok";
    overlayText.textContent = "Press an arrow key, WASD, swipe or a D-pad button to start";
    overlayBtn.textContent = "Start (space)";
    overlay.classList.remove("hidden");
    renderScores(); draw();
  }

  function go(d) {
    if (!L.begin(st, d)) return;
    overlay.classList.add("hidden");
    draw();
    clearInterval(timer);
    timer = setInterval(tick, TICK);
  }

  // Demo build "Snakes in a Merge": silly one-liners (self-made, no third-party assets).
  var EAT_QUIPS = ["Nom. Tile tastes like math.", "Fibre-rich: 100% integers.", "Snake.exe has gained weight.", "Chewing... carry the one..."];
  var MERGE_QUIPS = ["MERGE! Your tail just got promoted.", "2 + 2 = snake.", "Tail consolidation complete. Very corporate.", "Achievement: Doubled Down."];
  var quipEl = document.createElement("div");
  quipEl.id = "quip";
  quipEl.setAttribute("aria-live", "polite");
  quipEl.style.cssText = "position:fixed;left:50%;top:12px;transform:translateX(-50%);background:#1b1b2f;color:#ffd166;padding:6px 12px;border-radius:999px;font:600 14px system-ui,sans-serif;opacity:0;transition:opacity .3s;pointer-events:none;z-index:9";
  document.body.appendChild(quipEl);
  var quipTimer = null;
  function quip(list) {
    quipEl.textContent = list[Math.floor(Math.random() * list.length)];
    quipEl.style.opacity = "1";
    clearTimeout(quipTimer);
    quipTimer = setTimeout(function () { quipEl.style.opacity = "0"; }, 1400);
  }

  function tick() {
    if (!L.shouldTick(st, paused)) return;
    var res = L.step(st, queued);
    queued = null;
    if (res.moved) scoreHidden = false; // revealed again on the next move
    if (res.ate) quip(res.merged ? MERGE_QUIPS : EAT_QUIPS);
    renderScores();
    draw();
    if (st.over) finish();
  }

  function finish() {
    clearInterval(timer);
    if (st.score > best) best = st.score;
    renderScores();
    overlayTitle.textContent = "GAME OVER: the snake has unionised";
    overlayTitle.className = "";
    overlayBtn.textContent = "Restart (space)";
    overlayText.textContent = "Score " + st.score + " | best this session " + best;
    overlay.classList.remove("hidden");
  }

  function renderScores() {
    // Known rough edge (see CREDITS.md): pausing with P hides the score until the next move.
    scoreEl.textContent = scoreHidden ? "--" : String(st.score);
    bestEl.textContent = String(Math.max(best, st.score));
  }

  function draw() {
    var n = st.size, W = canvas.width, c = W / n, i, t;
    ctx.fillStyle = "#0f1115"; ctx.fillRect(0, 0, W, W);
    for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) {
      ctx.fillStyle = (x + y) % 2 ? "#13161d" : "#11141a";
      ctx.fillRect(x * c, y * c, c, c);
    }
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    for (i = 0; i < st.tiles.length; i++) {
      t = st.tiles[i];
      cell(t.x, t.y, c, "#171a21", colorFor(t.v), t.v, true);
    }
    for (i = st.cells.length - 1; i >= 0; i--) {
      var s = st.cells[i], v = st.vals[i];
      if (i === 0) {
        cell(s.x, s.y, c, "#f5a524", "#5a3a05", "", false);
        ctx.fillStyle = "#1a1204";
        var d = L.DIRS[st.dir], ex = s.x * c + c / 2, ey = s.y * c + c / 2;
        ctx.fillRect(ex + d.x * c * 0.2 - 3 + (d.y ? -c * 0.15 : 0), ey + d.y * c * 0.2 - 3 + (d.x ? -c * 0.15 : 0), 6, 6);
        ctx.fillRect(ex + d.x * c * 0.2 - 3 + (d.y ? c * 0.15 : 0), ey + d.y * c * 0.2 - 3 + (d.x ? c * 0.15 : 0), 6, 6);
      } else cell(s.x, s.y, c, colorFor(v), "#0f1115", v, false);
    }
    if (paused) {
      ctx.fillStyle = "rgba(15,17,21,.7)"; ctx.fillRect(0, 0, W, W);
      ctx.fillStyle = "#f5a524"; ctx.font = "bold 36px monospace"; ctx.fillText("PAUSED", W / 2, W / 2);
    }
  }

  function cell(x, y, c, fill, edge, label, outline) {
    var p = 2;
    if (outline) {
      ctx.fillStyle = fill; ctx.fillRect(x * c + p, y * c + p, c - p * 2, c - p * 2);
      ctx.strokeStyle = edge; ctx.lineWidth = 2; ctx.strokeRect(x * c + p + 1, y * c + p + 1, c - p * 2 - 2, c - p * 2 - 2);
      ctx.fillStyle = edge;
    } else {
      ctx.fillStyle = fill; ctx.fillRect(x * c + p, y * c + p, c - p * 2, c - p * 2);
      ctx.fillStyle = edge;
    }
    if (label !== "") {
      var len = String(label).length;
      ctx.font = "bold " + Math.floor(c * (len > 3 ? 0.34 : len > 2 ? 0.4 : 0.5)) + "px monospace";
      ctx.fillStyle = outline ? edge : "#0f1115";
      ctx.fillText(String(label), x * c + c / 2, y * c + c / 2 + 1);
    }
  }

  function dir(d) {
    if (st.over) return;
    if (!st.started) { go(d); return; }
    if (!paused) queued = d;
  }

  function togglePause() {
    if (st.over || !st.started) return;
    paused = !paused;
    if (paused) scoreHidden = true;
    renderScores(); draw();
  }

  var KEYS = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right", w: "up", s: "down", a: "left", d: "right", W: "up", S: "down", A: "left", D: "right" };
  window.addEventListener("keydown", function (e) {
    if (KEYS[e.key]) { dir(KEYS[e.key]); e.preventDefault(); }
    else if (e.key === " " || e.code === "Space") { if (!st.started) go(); else ready(); e.preventDefault(); }
    else if (e.key === "p" || e.key === "P") togglePause();
  });

  document.getElementById("restart").addEventListener("click", function () { if (!st.started) go(); else ready(); });
  Array.prototype.forEach.call(document.querySelectorAll(".dpad button"), function (b) {
    b.addEventListener("click", function () { dir(b.getAttribute("data-dir")); });
  });

  var wrap = document.querySelector(".board-wrap");
  var sx = 0, sy = 0;
  wrap.addEventListener("touchstart", function (e) { var t = e.touches[0]; sx = t.clientX; sy = t.clientY; }, { passive: true });
  wrap.addEventListener("touchend", function (e) {
    var t = e.changedTouches[0], dx = t.clientX - sx, dy = t.clientY - sy;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 20) return;
    dir(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : (dy > 0 ? "down" : "up"));
  }, { passive: true });

  ready();
})();
