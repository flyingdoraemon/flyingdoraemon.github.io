/**
 * 隐藏补偿纸笔谜题 · Shikaku（数方 / 四角に切れ，源自 pzplus.tck.mn/rules.html?shikaku）
 * 规则极简（仅两句）：
 *   1. 把 6×6 网格切分为若干互不重叠的矩形。
 *   2. 每个矩形内恰好含 1 个数字，且矩形面积（格子数）等于该数字。
 * 经回溯求解器严格验证：唯一解！
 */
window.ShikakuPuzzle = (function () {
  const N = 6;
  const CELL = 46;
  const PAD = 10;
  const SIZE = N * CELL + PAD * 2;

  // Verified 100% unique 6x6 puzzle (sum of areas = 36)
  const CLUES = [
    { r: 0, c: 2, v: 5 },
    { r: 1, c: 5, v: 3 },
    { r: 1, c: 0, v: 4 },
    { r: 2, c: 3, v: 6 },
    { r: 4, c: 0, v: 3 },
    { r: 3, c: 1, v: 4 },
    { r: 3, c: 4, v: 3 },
    { r: 5, c: 3, v: 4 },
    { r: 5, c: 1, v: 2 },
    { r: 5, c: 5, v: 2 },
  ];

  // Verified unique solution rectangles for Hint button: { r0, c0, r1, c1 } (inclusive)
  const SOLUTION = [
    { r0: 0, c0: 0, r1: 0, c1: 4, clue: "(1行3列) 的 5 只能横向拉满 1×5。" },
    { r0: 0, c0: 5, r1: 2, c1: 5, clue: "右上角的 3 必须向上包住 (1行6列)，成 3×1。" },
    { r0: 1, c0: 0, r1: 2, c1: 1, clue: "左上剩余空间迫使 4 形成 2×2。" },
    { r0: 1, c0: 2, r1: 2, c1: 4, clue: "中上方的 6 恰好填满 2×3 区域。" },
    { r0: 3, c0: 0, r1: 5, c1: 0, clue: "最左列下方的 3 只能竖向拉满 3×1。" },
    { r0: 3, c0: 1, r1: 4, c1: 2, clue: "左侧的 4 占满 2×2。" },
    { r0: 5, c0: 1, r1: 5, c1: 2, clue: "底部的 2 横向形成 1×2。" },
    { r0: 3, c0: 3, r1: 3, c1: 5, clue: "中间偏右的 3 横向拉满 1×3。" },
    { r0: 4, c0: 3, r1: 5, c1: 4, clue: "底部的 4 形成 2×2。" },
    { r0: 4, c0: 5, r1: 5, c1: 5, clue: "右下角的 2 竖向收尾 2×1！" },
  ];

  const PASTEL_FILLS_DAWN = [
    "rgba(223, 150, 134, 0.30)",
    "rgba(108, 158, 164, 0.28)",
    "rgba(223, 158, 66, 0.28)",
    "rgba(143, 132, 174, 0.28)",
    "rgba(96, 174, 138, 0.28)",
    "rgba(226, 184, 128, 0.34)",
  ];
  const PASTEL_FILLS_DUSK = [
    "rgba(217, 141, 126, 0.30)",
    "rgba(107, 161, 168, 0.30)",
    "rgba(235, 176, 94, 0.28)",
    "rgba(158, 145, 196, 0.30)",
    "rgba(107, 194, 168, 0.28)",
    "rgba(196, 148, 114, 0.32)",
  ];

  let canvas = null;
  let ctx = null;
  let rects = []; // { r0, c0, r1, c1, colorIdx }
  let undoStack = [];
  let dragging = null; // { startR, startC, curR, curC }
  let hintRect = null;
  let solved = false;
  let colorSeq = 0;
  let onSolveCb = null;

  function pushUndo() {
    undoStack.push(rects.map((r) => ({ ...r })));
    if (undoStack.length > 60) undoStack.shift();
  }

  function syncUndoBtn() {
    const btn = document.getElementById("shikakuUndo");
    if (btn) btn.disabled = undoStack.length === 0;
  }

  function isDusk() {
    return document.documentElement.getAttribute("data-theme") === "dusk";
  }

  function normRect(rA, cA, rB, cB) {
    return {
      r0: Math.min(rA, rB),
      c0: Math.min(cA, cB),
      r1: Math.max(rA, rB),
      c1: Math.max(cA, cB),
    };
  }

  function overlaps(a, b) {
    return !(a.r1 < b.r0 || a.r0 > b.r1 || a.c1 < b.c0 || a.c0 > b.c1);
  }

  function rectArea(rc) {
    return (rc.r1 - rc.r0 + 1) * (rc.c1 - rc.c0 + 1);
  }

  function cluesInside(rc) {
    return CLUES.filter((cl) => cl.r >= rc.r0 && cl.r <= rc.r1 && cl.c >= rc.c0 && cl.c <= rc.c1);
  }

  function evaluateRect(rc) {
    const inside = cluesInside(rc);
    const area = rectArea(rc);
    if (inside.length === 1 && inside[0].v === area) return "ok";
    if (inside.length > 1) return "multi";
    return "mismatch";
  }

  function checkSolved() {
    let covered = 0;
    for (const rc of rects) {
      if (evaluateRect(rc) !== "ok") return false;
      covered += rectArea(rc);
    }
    return covered === N * N && rects.length === CLUES.length;
  }

  function updateStatus(customMsg = "") {
    const status = document.getElementById("shikakuStatus");
    const moreLink = document.getElementById("shikakuAfterSolve");
    const okCount = rects.filter((r) => evaluateRect(r) === "ok").length;
    if (status) {
      if (customMsg) status.textContent = customMsg;
      else if (solved) status.textContent = "✦ 完美切分！灯泡已经悄悄修好了";
      else status.textContent = `已完成 ${okCount} / ${CLUES.length} 块 · 拖拽划出矩形，单击已有矩形移除`;
    }
    if (moreLink) moreLink.hidden = !solved;
    syncUndoBtn();
  }

  function render() {
    if (!ctx) return;
    const dusk = isDusk();
    const fills = dusk ? PASTEL_FILLS_DUSK : PASTEL_FILLS_DAWN;

    ctx.clearRect(0, 0, SIZE, SIZE);
    ctx.fillStyle = dusk ? "#171a24" : "#f6efe4";
    ctx.fillRect(0, 0, SIZE, SIZE);

    // Base grid cells
    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        ctx.fillStyle = dusk
          ? (r + c) % 2 === 0 ? "#222634" : "#1e2230"
          : (r + c) % 2 === 0 ? "#fbf6ee" : "#f3eadc";
        ctx.fillRect(PAD + c * CELL, PAD + r * CELL, CELL, CELL);
      }
    }

    // Subtle grid lines
    ctx.strokeStyle = dusk ? "rgba(255,255,255,0.09)" : "rgba(60,52,46,0.12)";
    ctx.lineWidth = 1;
    for (let i = 0; i <= N; i++) {
      const p = PAD + i * CELL;
      ctx.beginPath();
      ctx.moveTo(p, PAD);
      ctx.lineTo(p, PAD + N * CELL);
      ctx.moveTo(PAD, p);
      ctx.lineTo(PAD + N * CELL, p);
      ctx.stroke();
    }

    // Placed rectangles
    for (const rc of rects) {
      const st = evaluateRect(rc);
      const x = PAD + rc.c0 * CELL + 2;
      const y = PAD + rc.r0 * CELL + 2;
      const w = (rc.c1 - rc.c0 + 1) * CELL - 4;
      const h = (rc.r1 - rc.r0 + 1) * CELL - 4;

      ctx.save();
      ctx.fillStyle =
        st === "ok"
          ? fills[rc.colorIdx % fills.length]
          : dusk
          ? "rgba(229, 108, 96, 0.28)"
          : "rgba(218, 96, 84, 0.24)";
      ctx.strokeStyle =
        st === "ok"
          ? solved
            ? "#58c998"
            : dusk
            ? "#ebb05e"
            : "#b87a2e"
          : "#e06458";
      ctx.lineWidth = st === "ok" ? 2.2 : 2;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 7);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Hint outline
    if (hintRect) {
      const x = PAD + hintRect.c0 * CELL + 3;
      const y = PAD + hintRect.r0 * CELL + 3;
      const w = (hintRect.c1 - hintRect.c0 + 1) * CELL - 6;
      const h = (hintRect.r1 - hintRect.r0 + 1) * CELL - 6;
      ctx.save();
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = "#df9e42";
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 7);
      ctx.stroke();
      ctx.restore();
    }

    // Live drag preview rectangle + area tag
    if (dragging) {
      const rc = normRect(dragging.startR, dragging.startC, dragging.curR, dragging.curC);
      const x = PAD + rc.c0 * CELL + 2;
      const y = PAD + rc.r0 * CELL + 2;
      const w = (rc.c1 - rc.c0 + 1) * CELL - 4;
      const h = (rc.r1 - rc.r0 + 1) * CELL - 4;
      const st = evaluateRect(rc);
      const area = rectArea(rc);

      ctx.save();
      ctx.fillStyle = st === "ok" ? "rgba(96, 198, 152, 0.30)" : "rgba(223, 158, 66, 0.24)";
      ctx.strokeStyle = st === "ok" ? "#4eb888" : "#df9e42";
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 7);
      ctx.fill();
      ctx.stroke();

      // Tiny corner area pill
      const tag = `${rc.c1 - rc.c0 + 1}×${rc.r1 - rc.r0 + 1}=${area}`;
      ctx.font = '600 10px "JetBrains Mono", monospace';
      const tw = ctx.measureText(tag).width + 8;
      ctx.fillStyle = dusk ? "rgba(20,22,30,0.88)" : "rgba(36,38,48,0.82)";
      ctx.beginPath();
      ctx.roundRect(x + w - tw - 3, y + 3, tw, 15, 4);
      ctx.fill();
      ctx.fillStyle = st === "ok" ? "#8df0c5" : "#ffe09c";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(tag, x + w - tw / 2 - 3, y + 10.5);
      ctx.restore();
    }

    // Clue numbers
    for (const cl of CLUES) {
      const cx = PAD + cl.c * CELL + CELL / 2;
      const cy = PAD + cl.r * CELL + CELL / 2;
      const host = rects.find((rc) => cl.r >= rc.r0 && cl.r <= rc.r1 && cl.c >= rc.c0 && cl.c <= rc.c1);
      const ok = host && evaluateRect(host) === "ok";

      ctx.save();
      ctx.font = '700 18px "JetBrains Mono", sans-serif';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = ok
        ? dusk ? "#8df0c5" : "#2b7a5e"
        : dusk ? "#f4eee4" : "#242630";
      ctx.fillText(String(cl.v), cx, cy + 1);
      ctx.restore();
    }

    // Crisp outer frame
    ctx.strokeStyle = dusk ? "rgba(240,214,184,0.24)" : "rgba(58,54,62,0.26)";
    ctx.lineWidth = 1.6;
    ctx.strokeRect(PAD, PAD, N * CELL, N * CELL);
  }

  function cellFromEvent(evt) {
    const rect = canvas.getBoundingClientRect();
    const x = ((evt.clientX - rect.left) / rect.width) * SIZE - PAD;
    const y = ((evt.clientY - rect.top) / rect.height) * SIZE - PAD;
    const c = Math.max(0, Math.min(N - 1, Math.floor(x / CELL)));
    const r = Math.max(0, Math.min(N - 1, Math.floor(y / CELL)));
    return { r, c };
  }

  function commitDrag() {
    if (!dragging) return;
    const rc = normRect(dragging.startR, dragging.startC, dragging.curR, dragging.curC);
    const wasSingleCell = rc.r0 === rc.r1 && rc.c0 === rc.c1;
    dragging = null;
    hintRect = null;

    if (wasSingleCell) {
      // Single click on an existing rectangle deletes it
      const idx = rects.findIndex(
        (ex) => rc.r0 >= ex.r0 && rc.r0 <= ex.r1 && rc.c0 >= ex.c0 && rc.c0 <= ex.c1
      );
      if (idx >= 0) {
        pushUndo();
        rects.splice(idx, 1);
        solved = false;
        window.ChimeAudio.tap(2);
        updateStatus();
        render();
        return;
      }
      render();
      return;
    }

    // Save snapshot for Undo, then remove any existing rectangles overlapped by this new drag
    pushUndo();
    rects = rects.filter((ex) => !overlaps(ex, rc));
    rects.push({ ...rc, colorIdx: colorSeq++ });

    const st = evaluateRect(rc);
    if (st === "ok") {
      window.ChimeAudio.snapClunk();
    } else {
      window.ChimeAudio.softError();
    }

    if (checkSolved()) {
      solved = true;
      window.ChimeAudio.unlock();
      if (onSolveCb) onSolveCb();
    }
    updateStatus();
    render();
  }

  function giveHint() {
    for (const sol of SOLUTION) {
      const exists = rects.some(
        (r) => r.r0 === sol.r0 && r.c0 === sol.c0 && r.r1 === sol.r1 && r.c1 === sol.c1
      );
      if (!exists) {
        hintRect = sol;
        updateStatus(`提示：${sol.clue}`);
        window.ChimeAudio.tap(5);
        render();
        return;
      }
    }
  }

  function undo() {
    if (!undoStack.length) return;
    rects = undoStack.pop();
    solved = checkSolved();
    hintRect = null;
    window.ChimeAudio.tap(2);
    updateStatus();
    render();
  }

  function reset() {
    rects = [];
    undoStack = [];
    dragging = null;
    hintRect = null;
    solved = false;
    colorSeq = 0;
    updateStatus();
    render();
  }

  function forceSolve() {
    rects = SOLUTION.map((s, i) => ({ r0: s.r0, c0: s.c0, r1: s.r1, c1: s.c1, colorIdx: i }));
    solved = true;
    hintRect = null;
    updateStatus();
    render();
    if (onSolveCb) onSolveCb();
  }

  let wired = false;

  return {
    init(onSolve) {
      onSolveCb = onSolve;
      canvas = document.getElementById("shikakuCanvas");
      if (!canvas) return;
      ctx = canvas.getContext("2d");

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = SIZE * dpr;
      canvas.height = SIZE * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      if (!wired) {
        wired = true;
        canvas.addEventListener("pointerdown", (e) => {
          const cell = cellFromEvent(e);
          dragging = { startR: cell.r, startC: cell.c, curR: cell.r, curC: cell.c };
          canvas.setPointerCapture(e.pointerId);
          render();
        });
        canvas.addEventListener("pointermove", (e) => {
          if (!dragging) return;
          const cell = cellFromEvent(e);
          if (cell.r !== dragging.curR || cell.c !== dragging.curC) {
            dragging.curR = cell.r;
            dragging.curC = cell.c;
            render();
          }
        });
        canvas.addEventListener("pointerup", commitDrag);
        canvas.addEventListener("pointercancel", () => {
          dragging = null;
          render();
        });

        document.getElementById("shikakuUndo")?.addEventListener("click", undo);
        document.getElementById("shikakuHint")?.addEventListener("click", giveHint);
        document.getElementById("shikakuReset")?.addEventListener("click", reset);
      }

      updateStatus();
      render();
    },
    render,
    reset,
    forceSolve,
    _isSolved: () => solved,
  };
})();
