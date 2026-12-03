/* Snake x 2048: pure game logic (UMD, no DOM, no storage, no network). */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.SnakeLogic = factory();
})(typeof self !== "undefined" ? self : this, function () {
  var DIRS = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } };
  var OPPOSITE = { up: "down", down: "up", left: "right", right: "left" };

  function makeRng(seed) {
    var s = seed >>> 0 || 123456789;
    return function () {
      s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0;
      return s / 4294967296;
    };
  }

  // cells: [{x,y}] head first. vals: parallel array, vals[0] = 0 (head has no number), body segments > 0.
  function newGame(opts) {
    opts = opts || {};
    var size = opts.size || 10;
    var rng = opts.rng || Math.random;
    var mid = Math.floor(size / 2);
    var st = {
      size: size,
      cells: [{ x: mid, y: mid }, { x: mid - 1, y: mid }],
      vals: [0, 2],
      dir: "right",
      tiles: [],
      score: 0,
      over: false,
      started: false, // the game waits (ready state) until the first direction input
      lastMerge: 0,
      rng: rng,
    };
    spawnTile(st); spawnTile(st);
    return st;
  }

  function occupied(st, x, y) {
    for (var i = 0; i < st.cells.length; i++) if (st.cells[i].x === x && st.cells[i].y === y) return true;
    for (var j = 0; j < st.tiles.length; j++) if (st.tiles[j].x === x && st.tiles[j].y === y) return true;
    return false;
  }

  function spawnTile(st) {
    var free = [];
    for (var y = 0; y < st.size; y++) for (var x = 0; x < st.size; x++) if (!occupied(st, x, y)) free.push({ x: x, y: y });
    if (!free.length) return false;
    var c = free[Math.floor(st.rng() * free.length)];
    var r = st.rng();
    st.tiles.push({ x: c.x, y: c.y, v: r < 0.75 ? 2 : r < 0.95 ? 4 : 8 });
    return true;
  }

  // Merge adjacent equal body segments (index >= 1), chain until stable. Returns points gained.
  function mergeBody(st) {
    var gained = 0, changed = true;
    while (changed) {
      changed = false;
      for (var i = 1; i < st.vals.length - 1; i++) {
        if (st.vals[i] > 0 && st.vals[i] === st.vals[i + 1]) {
          st.vals[i] *= 2;
          gained += st.vals[i];
          st.vals.splice(i + 1, 1);
          st.cells.pop(); // snake is one cell shorter, the tail cell is freed
          changed = true;
          break;
        }
      }
    }
    return gained;
  }

  function setDirection(st, dir) {
    if (!DIRS[dir] || st.over) return false;
    if (OPPOSITE[st.dir] === dir && st.cells.length > 1) return false;
    st.dir = dir;
    return true;
  }

  // Leave the ready state. With a direction, the snake is turned to face it (tail placed behind the head),
  // so any first input works, even one opposite to the initial heading. Returns false if nothing started.
  function begin(st, dir) {
    if (st.started || st.over) return false;
    if (dir !== undefined && dir !== null) {
      var d = DIRS[dir];
      if (!d) return false;
      var head = st.cells[0], tx = head.x - d.x, ty = head.y - d.y;
      if (st.cells.length === 2 && tx >= 0 && ty >= 0 && tx < st.size && ty < st.size) {
        for (var i = st.tiles.length - 1; i >= 0; i--) if (st.tiles[i].x === tx && st.tiles[i].y === ty) st.tiles.splice(i, 1);
        st.cells[1] = { x: tx, y: ty };
        st.dir = dir;
        while (st.tiles.length < 2 && spawnTile(st)) { /* keep two tiles on the board */ }
      } else setDirection(st, dir);
    }
    st.started = true;
    return true;
  }

  // The shell ticks only once started, while not over and not paused.
  function shouldTick(st, paused) { return !!st.started && !st.over && !paused; }

  // Advance one tick. Returns {moved, ate, merged, over}.
  function step(st, dir) {
    if (st.over) return { moved: false, ate: false, merged: 0, over: true };
    if (dir) setDirection(st, dir);
    var d = DIRS[st.dir], head = st.cells[0];
    var nx = head.x + d.x, ny = head.y + d.y;
    if (nx < 0 || ny < 0 || nx >= st.size || ny >= st.size) { st.over = true; return { moved: false, ate: false, merged: 0, over: true }; }
    var tailIdx = st.cells.length - 1;
    var tileIdx = -1;
    for (var t = 0; t < st.tiles.length; t++) if (st.tiles[t].x === nx && st.tiles[t].y === ny) tileIdx = t;
    // Moving into the current tail cell is allowed only when not growing (the tail leaves).
    for (var i = 0; i < st.cells.length; i++) {
      var c = st.cells[i];
      if (c.x === nx && c.y === ny && !(i === tailIdx && tileIdx < 0)) { st.over = true; return { moved: false, ate: false, merged: 0, over: true }; }
    }
    var oldTail = { x: st.cells[tailIdx].x, y: st.cells[tailIdx].y };
    st.cells.unshift({ x: nx, y: ny });
    st.cells.pop();
    var ate = false, merged = 0;
    if (tileIdx >= 0) {
      var tile = st.tiles.splice(tileIdx, 1)[0];
      st.cells.push(oldTail);
      st.vals.push(tile.v);
      ate = true;
      st.score += tile.v;
      merged = mergeBody(st);
      st.score += merged;
      spawnTile(st);
    }
    st.lastMerge = merged;
    if (st.tiles.length < 2 && !ate) spawnTile(st);
    return { moved: true, ate: ate, merged: merged, over: false };
  }

  return { newGame: newGame, begin: begin, shouldTick: shouldTick, step: step, setDirection: setDirection, mergeBody: mergeBody, spawnTile: spawnTile, makeRng: makeRng, DIRS: DIRS };
});
