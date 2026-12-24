/**
 * 轻量活体氛围背景（Apple 液态光晕 × 极淡碑谷等距建筑弧线）
 * 随时间缓慢呼吸、随滚动轻度视差流动，彻底告别单调纯色背景，同时不抢占前景谜题视觉焦点。
 */
(function () {
  const prefersReduced =
    typeof window !== "undefined" &&
    window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function bootAmbient() {
    const canvas = document.getElementById("ambientBgCanvas");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let vw = 0;
    let vh = 0;
    let rafId = null;
    let scrollTarget = window.scrollY || 0;
    let scrollSmooth = scrollTarget;

    const ORBS = {
      dawn: [
        { bx: 0.78, by: 0.14, r: 0.52, color: "rgba(232, 168, 138, 0.24)", sx: 0.18, sy: 0.14, phase: 0.3, parallax: -0.06 },
        { bx: 0.16, by: 0.28, r: 0.48, color: "rgba(128, 184, 194, 0.22)", sx: 0.14, sy: 0.19, phase: 2.1, parallax: -0.09 },
        { bx: 0.62, by: 0.78, r: 0.50, color: "rgba(176, 162, 214, 0.18)", sx: 0.16, sy: 0.12, phase: 4.2, parallax: -0.05 },
        { bx: 0.24, by: 0.86, r: 0.42, color: "rgba(238, 198, 128, 0.18)", sx: 0.12, sy: 0.15, phase: 1.4, parallax: -0.07 },
      ],
      dusk: [
        { bx: 0.76, by: 0.16, r: 0.52, color: "rgba(196, 120, 102, 0.17)", sx: 0.18, sy: 0.14, phase: 0.3, parallax: -0.06 },
        { bx: 0.18, by: 0.30, r: 0.48, color: "rgba(82, 152, 174, 0.17)", sx: 0.14, sy: 0.19, phase: 2.1, parallax: -0.09 },
        { bx: 0.64, by: 0.76, r: 0.50, color: "rgba(128, 114, 188, 0.16)", sx: 0.16, sy: 0.12, phase: 4.2, parallax: -0.05 },
        { bx: 0.22, by: 0.84, r: 0.42, color: "rgba(218, 162, 86, 0.13)", sx: 0.12, sy: 0.15, phase: 1.4, parallax: -0.07 },
      ],
    };

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      vw = window.innerWidth;
      vh = window.innerHeight;
      canvas.width = Math.round(vw * dpr);
      canvas.height = Math.round(vh * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function drawFrame(ts) {
      const t = (ts || 0) * 0.00032;
      scrollSmooth += (scrollTarget - scrollSmooth) * 0.06;

      const theme = document.documentElement.getAttribute("data-theme") === "dusk" ? "dusk" : "dawn";
      const baseGrad = ctx.createLinearGradient(0, 0, vw * 0.35, vh);
      if (theme === "dusk") {
        baseGrad.addColorStop(0, "#12131a");
        baseGrad.addColorStop(0.5, "#161720");
        baseGrad.addColorStop(1, "#101218");
      } else {
        baseGrad.addColorStop(0, "#f7f5f0");
        baseGrad.addColorStop(0.52, "#f3f1ec");
        baseGrad.addColorStop(1, "#eceee9");
      }
      ctx.fillStyle = baseGrad;
      ctx.fillRect(0, 0, vw, vh);

      const minDim = Math.max(vw, vh);
      const list = ORBS[theme];
      for (const o of list) {
        const cx = vw * o.bx + Math.sin(t * o.sx * 4 + o.phase) * vw * 0.07;
        const cy =
          vh * o.by +
          Math.cos(t * o.sy * 4 + o.phase) * vh * 0.06 +
          ((scrollSmooth * o.parallax) % (vh * 0.55));
        const rad = minDim * o.r;
        const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
        g.addColorStop(0, o.color);
        g.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = g;
        ctx.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
      }

      // Whisper-faint Monument-Valley architectural arcs & geometric horizon lines
      ctx.save();
      ctx.strokeStyle = theme === "dusk" ? "rgba(255, 248, 236, 0.045)" : "rgba(32, 36, 48, 0.045)";
      ctx.lineWidth = 1;

      const shiftY = -(scrollSmooth * 0.08) % 360;
      const arcX = vw * 0.84;
      const arcY = vh * 0.24 + shiftY * 0.35;
      for (const r of [170, 265, 370]) {
        ctx.beginPath();
        ctx.arc(arcX, arcY, r, 0.12 * Math.PI, 1.08 * Math.PI);
        ctx.stroke();
      }

      const arcX2 = vw * 0.12;
      const arcY2 = vh * 0.78 - shiftY * 0.28;
      for (const r of [140, 235]) {
        ctx.beginPath();
        ctx.arc(arcX2, arcY2, r, -0.45 * Math.PI, 0.42 * Math.PI);
        ctx.stroke();
      }

      // Subtle isometric hairline diagonal grid wisps on far margins
      ctx.strokeStyle = theme === "dusk" ? "rgba(255, 248, 236, 0.026)" : "rgba(32, 36, 48, 0.028)";
      const step = 132;
      const offset = (scrollSmooth * 0.05) % step;
      for (let x = -vh; x < vw + vh; x += step) {
        ctx.beginPath();
        ctx.moveTo(x, -offset);
        ctx.lineTo(x + vh * 0.55, vh - offset);
        ctx.stroke();
      }
      ctx.restore();

      if (!prefersReduced && !document.hidden) {
        rafId = requestAnimationFrame(drawFrame);
      } else {
        rafId = null;
      }
    }

    resize();
    window.addEventListener("resize", () => {
      resize();
      if (prefersReduced) drawFrame(0);
    });
    window.addEventListener(
      "scroll",
      () => {
        scrollTarget = window.scrollY || 0;
        if (prefersReduced) drawFrame(0);
      },
      { passive: true }
    );
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden && !prefersReduced && !rafId) {
        rafId = requestAnimationFrame(drawFrame);
      }
    });

    // Re-draw cleanly on theme toggle
    const mo = new MutationObserver(() => {
      if (prefersReduced) drawFrame(0);
    });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

    drawFrame(0);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bootAmbient);
  } else {
    bootAmbient();
  }
})();
