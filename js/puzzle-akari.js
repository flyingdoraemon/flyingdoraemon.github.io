/**
 * 碑 I · 5x5 Akari（美术馆）纸笔解谜
 * 经回溯器验证唯一解：6 盏灯，0 猜测，从左上角「2」与正中央孤立格即可丝滑推导。
 */
window.AkariPuzzle = (function () {
  const BOARD = [
    "2....",
    "..1..",
    ".#.#.",
    "..2..",
    "....1",
  ];
  const R = 5;
  const C = 5;
  const SOLUTION = new Set(["0,1", "1,0", "1,4", "2,2", "3,1", "4,3"]);
  const TOTAL_WHITE = 19;

  let lamps = new Set();
  let marks = new Set();
  let markMode = false;
  let solved = false;
  let hintCell = null;
  let onSolveCb = null;

  const key = (r, c) => `${r},${c}`;
  const isWall = (r, c) => BOARD[r][c] !== ".";

  function getVisibleCells(r, c) {
    const cells = [[r, c]];
    const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
    for (const [dr, dc] of dirs) {
      let nr = r + dr;
      let nc = c + dc;
      while (nr >= 0 && nr < R && nc >= 0 && nc < C && !isWall(nr, nc)) {
        cells.push([nr, nc]);
        nr += dr;
        nc += dc;
      }
    }
    return cells;
  }

  function analyze() {
    const lit = new Set();
    const conflicts = new Set();

    for (const k of lamps) {
      const [r, c] = k.split(",").map(Number);
      const vis = getVisibleCells(r, c);
      for (const [vr, vc] of vis) {
        const vk = key(vr, vc);
        lit.add(vk);
        if (vk !== k && lamps.has(vk)) {
          conflicts.add(k);
          conflicts.add(vk);
        }
      }
    }

    let allWallsExact = true;
    const wallState = {};
    for (let r = 0; r < R; r++) {
      for (let c = 0; c < C; c++) {
        const ch = BOARD[r][c];
        if (ch >= "0" && ch <= "4") {
          const target = Number(ch);
          let adjCount = 0;
          for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
            const nr = r + dr;
            const nc = c + dc;
            if (nr >= 0 && nr < R && nc >= 0 && nc < C && lamps.has(key(nr, nc))) {
              adjCount++;
            }
          }
          wallState[key(r, c)] =
            adjCount === target ? "satisfied" : adjCount > target ? "over" : "pending";
          if (adjCount !== target) allWallsExact = false;
        }
      }
    }

    const isComplete = lit.size === TOTAL_WHITE && conflicts.size === 0 && allWallsExact;
    return { lit, conflicts, wallState, isComplete };
  }

  function lampSvg() {
    return `<svg class="akari-lamp-svg" viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <circle cx="16" cy="16" r="7" fill="#FFF7D4" stroke="#B76D18" stroke-width="1.8"/>
      <circle cx="16" cy="16" r="3" fill="#E3972E"/>
      <g stroke="#B76D18" stroke-width="1.7" stroke-linecap="round">
        <line x1="16" y1="3.5" x2="16" y2="6.5"/>
        <line x1="16" y1="25.5" x2="16" y2="28.5"/>
        <line x1="3.5" y1="16" x2="6.5" y2="16"/>
        <line x1="25.5" y1="16" x2="28.5" y2="16"/>
      </g>
    </svg>`;
  }

  function render() {
    const grid = document.getElementById("akariGrid");
    if (!grid) return;
    const { lit, conflicts, wallState, isComplete } = analyze();

    grid.innerHTML = "";
    for (let r = 0; r < R; r++) {
      for (let c = 0; c < C; c++) {
        const k = key(r, c);
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "akari-cell";
        btn.dataset.r = r;
        btn.dataset.c = c;

        if (isWall(r, c)) {
          btn.classList.add("is-wall");
          btn.disabled = true;
          const ch = BOARD[r][c];
          if (ch !== "#") {
            btn.textContent = ch;
            const st = wallState[k];
            if (st === "satisfied") btn.classList.add("is-satisfied");
            if (st === "over") btn.classList.add("is-over");
            btn.setAttribute("aria-label", `数字石柱 ${ch}`);
          } else {
            btn.setAttribute("aria-label", "实心石柱");
          }
        } else {
          if (lit.has(k)) btn.classList.add("is-lit");
          if (lamps.has(k)) {
            btn.classList.add("has-lamp");
            btn.innerHTML = lampSvg();
            btn.setAttribute("aria-label", `第${r + 1}行第${c + 1}列，已放灯`);
          } else if (marks.has(k)) {
            btn.innerHTML = `<span class="akari-mark">×</span>`;
            btn.setAttribute("aria-label", `第${r + 1}行第${c + 1}列，已标记禁放`);
          } else {
            btn.setAttribute("aria-label", `第${r + 1}行第${c + 1}列，空白石板`);
          }
          if (conflicts.has(k)) btn.classList.add("is-conflict");
          if (hintCell === k) btn.classList.add("is-hint");

          btn.addEventListener("click", () => handleCellClick(r, c, false));
          btn.addEventListener("contextmenu", (e) => {
            e.preventDefault();
            handleCellClick(r, c, true);
          });
        }

        grid.appendChild(btn);
      }
    }

    const prog = document.getElementById("akariProgress");
    if (prog) {
      if (isComplete) {
        prog.textContent = `✦ 全部 ${TOTAL_WHITE} / ${TOTAL_WHITE} 格已点亮！`;
      } else if (conflicts.size > 0) {
        prog.textContent = `⚠ 有灯光互相直射 · 已照亮 ${lit.size}/${TOTAL_WHITE}`;
      } else {
        prog.textContent = `已照亮 ${lit.size} / ${TOTAL_WHITE} 格`;
      }
    }

    if (isComplete && !solved) {
      solved = true;
      hintCell = null;
      const tip = document.getElementById("akariTip");
      if (tip) tip.textContent = "✦ 庭院灯火通明！下方「兴趣爱好与业余玩具」已为你展开。";
      if (onSolveCb) onSolveCb();
    }
  }

  function handleCellClick(r, c, forceMark) {
    const k = key(r, c);
    hintCell = null;
    const isMarking = forceMark || markMode;

    if (isMarking) {
      if (lamps.has(k)) lamps.delete(k);
      if (marks.has(k)) marks.delete(k);
      else marks.add(k);
      window.ChimeAudio.tap(1);
    } else {
      if (lamps.has(k)) {
        lamps.delete(k);
        window.ChimeAudio.tap(2);
      } else {
        marks.delete(k);
        lamps.add(k);
        const { conflicts } = analyze();
        if (conflicts.has(k)) window.ChimeAudio.softError();
        else window.ChimeAudio.tap(3 + (r + c) % 4);
      }
    }
    render();
  }

  function giveHint() {
    const tip = document.getElementById("akariTip");
    // 1. Check for any misplaced lamp first
    for (const k of lamps) {
      if (!SOLUTION.has(k)) {
        hintCell = k;
        const [r, c] = k.split(",").map(Number);
        if (tip) tip.textContent = `提示：第 ${r + 1} 行第 ${c + 1} 列的灯放错位置啦，先把它拿掉试试。`;
        window.ChimeAudio.softError();
        render();
        return;
      }
    }
    // 2. Highlight next logical missing lamp
    const order = [
      ["0,1", "左上角「2」只有两个相邻空位，第 1 行第 2 列必放灯！"],
      ["1,0", "同理，左上角「2」正下方（第 2 行第 1 列）也必放灯！"],
      ["2,2", "正中央（第 3 行第 3 列）被四面石柱围住了，只有自己能照亮自己！"],
      ["4,3", "右下角「1」和中间「2」约束下，第 5 行第 4 列需要一盏灯。"],
      ["1,4", "右上方第 2 行第 5 列还暗着，且「1」已满足，这里需要放灯！"],
      ["3,1", "最后一盏！放在第 4 行第 2 列，刚好同时满足「2」并照亮左下角。"],
    ];
    for (const [k, msg] of order) {
      if (!lamps.has(k)) {
        hintCell = k;
        if (tip) tip.textContent = `提示：${msg}`;
        window.ChimeAudio.tap(5);
        render();
        return;
      }
    }
  }

  function reset() {
    lamps.clear();
    marks.clear();
    hintCell = null;
    solved = false;
    const tip = document.getElementById("akariTip");
    if (tip) tip.textContent = "小提示：先看看左上角的数字「2」和正中央被围住的那一格。";
    render();
  }

  return {
    init(onSolve, alreadyUnlocked) {
      onSolveCb = onSolve;
      solved = Boolean(alreadyUnlocked);
      if (solved) {
        lamps = new Set(SOLUTION);
      }

      const markBtn = document.getElementById("akariMarkMode");
      if (markBtn) {
        markBtn.addEventListener("click", () => {
          markMode = !markMode;
          markBtn.classList.toggle("active", markMode);
          markBtn.textContent = markMode ? "当前：× 标禁放" : "当前：💡 放灯";
        });
      }

      document.getElementById("akariHint")?.addEventListener("click", giveHint);
      document.getElementById("akariReset")?.addEventListener("click", reset);
      render();
    },
    forceSolveVisual() {
      lamps = new Set(SOLUTION);
      marks.clear();
      hintCell = null;
      solved = true;
      render();
    },
    reset,
  };
})();
