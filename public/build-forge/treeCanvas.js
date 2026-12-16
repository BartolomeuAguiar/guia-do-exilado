/**
 * Interactive HTML5 Canvas renderer for the Path of Exile 2 (1.0) Passive Skill Tree.
 * Supports smooth zoom, pan, hover/click inspection, search highlight,
 * recommended Offense/Defense route highlight, and red warning markers for Avoid nodes.
 */

(function (globalScope) {
  "use strict";

  class PassiveTreeCanvas {
    constructor(canvas, options = {}) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d");
      this.onHover = options.onHover || (() => {});
      this.onSelect = options.onSelect || (() => {});
      this.tree = null;
      this.plan = null;
      this.searchQuery = "";
      this.showAvoid = true;

      // Viewport transform (world -> screen)
      this.scale = 0.06;
      this.offsetX = 0;
      this.offsetY = 0;
      this.hoveredIdx = -1;
      this.selectedIdx = -1;

      // Pointer drag state
      this.isDragging = false;
      this.dragMoved = false;
      this.lastX = 0;
      this.lastY = 0;

      this._bindEvents();
    }

    setData(tree, plan) {
      this.tree = tree;
      this.plan = plan;
      this.resize();
      this.focusOnRoute();
    }

    setSearch(query) {
      this.searchQuery = (query || "").trim().toLowerCase();
      this.draw();
    }

    setShowAvoid(val) {
      this.showAvoid = !!val;
      this.draw();
    }

    resize() {
      const rect = this.canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(300, Math.floor(rect.width));
      const h = Math.max(300, Math.floor(rect.height));
      if (this.canvas.width !== w * dpr || this.canvas.height !== h * dpr) {
        this.canvas.width = w * dpr;
        this.canvas.height = h * dpr;
      }
      this.width = w;
      this.height = h;
      this.dpr = dpr;
      this.draw();
    }

    focusOnIndices(indices, padding = 1.25) {
      if (!this.tree || !indices || !indices.length) return;
      const nodes = this.tree.nodes;
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (const idx of indices) {
        const n = nodes[idx];
        if (!n) continue;
        if (n[1] < minX) minX = n[1];
        if (n[1] > maxX) maxX = n[1];
        if (n[2] < minY) minY = n[2];
        if (n[2] > maxY) maxY = n[2];
      }
      if (!isFinite(minX)) return;
      const spanX = Math.max(1200, (maxX - minX) * padding);
      const spanY = Math.max(1200, (maxY - minY) * padding);
      const cx = (minX + maxX) / 2;
      const cy = (minY + maxY) / 2;
      this.scale = Math.min((this.width || 600) / spanX, (this.height || 480) / spanY);
      this.scale = Math.max(0.015, Math.min(0.4, this.scale));
      this.offsetX = (this.width || 600) / 2 - cx * this.scale;
      this.offsetY = (this.height || 480) / 2 - cy * this.scale;
      this.draw();
    }

    focusOnRoute() {
      if (!this.plan) return;
      this.focusOnIndices(Array.from(this.plan.allocatedSet), 1.35);
    }

    focusOnNode(idx) {
      if (!this.tree || !this.tree.nodes[idx]) return;
      const n = this.tree.nodes[idx];
      this.selectedIdx = idx;
      this.scale = Math.max(this.scale, 0.14);
      this.offsetX = (this.width || 600) / 2 - n[1] * this.scale;
      this.offsetY = (this.height || 480) / 2 - n[2] * this.scale;
      this.draw();
      this.onSelect(idx);
    }

    focusFullTree() {
      if (!this.tree) return;
      const [minX, minY, maxX, maxY] = this.tree.bounds;
      const cx = (minX + maxX) / 2;
      const cy = (minY + maxY) / 2;
      const spanX = Math.max(2000, maxX - minX);
      const spanY = Math.max(2000, maxY - minY);
      this.scale = Math.min((this.width || 600) / spanX, (this.height || 480) / spanY) * 0.92;
      this.offsetX = (this.width || 600) / 2 - cx * this.scale;
      this.offsetY = (this.height || 480) / 2 - cy * this.scale;
      this.draw();
    }

    zoomBy(factor, clientX, clientY) {
      const rect = this.canvas.getBoundingClientRect();
      const sx = typeof clientX === "number" ? clientX - rect.left : this.width / 2;
      const sy = typeof clientY === "number" ? clientY - rect.top : this.height / 2;
      const wx = (sx - this.offsetX) / this.scale;
      const wy = (sy - this.offsetY) / this.scale;
      this.scale = Math.max(0.015, Math.min(0.65, this.scale * factor));
      this.offsetX = sx - wx * this.scale;
      this.offsetY = sy - wy * this.scale;
      this.draw();
    }

    _hitTest(sx, sy) {
      if (!this.tree) return -1;
      const wx = (sx - this.offsetX) / this.scale;
      const wy = (sy - this.offsetY) / this.scale;
      const hitRadius = Math.max(120, 14 / this.scale);
      const hitSq = hitRadius * hitRadius;
      const nodes = this.tree.nodes;
      let best = -1;
      let bestD = hitSq;
      for (let i = 0; i < nodes.length; i++) {
        const dx = nodes[i][1] - wx;
        const dy = nodes[i][2] - wy;
        const d2 = dx * dx + dy * dy;
        if (d2 < bestD) {
          bestD = d2;
          best = i;
        }
      }
      return best;
    }

    _bindEvents() {
      this.canvas.addEventListener("wheel", (e) => {
        e.preventDefault();
        const factor = e.deltaY < 0 ? 1.18 : 1 / 1.18;
        this.zoomBy(factor, e.clientX, e.clientY);
      }, { passive: false });

      this.canvas.addEventListener("pointerdown", (e) => {
        this.isDragging = true;
        this.dragMoved = false;
        this.lastX = e.clientX;
        this.lastY = e.clientY;
        this.canvas.setPointerCapture(e.pointerId);
      });

      this.canvas.addEventListener("pointermove", (e) => {
        const rect = this.canvas.getBoundingClientRect();
        const sx = e.clientX - rect.left;
        const sy = e.clientY - rect.top;
        if (this.isDragging) {
          const dx = e.clientX - this.lastX;
          const dy = e.clientY - this.lastY;
          if (Math.abs(dx) > 2 || Math.abs(dy) > 2) this.dragMoved = true;
          this.offsetX += dx;
          this.offsetY += dy;
          this.lastX = e.clientX;
          this.lastY = e.clientY;
          this.draw();
          return;
        }
        const hit = this._hitTest(sx, sy);
        if (hit !== this.hoveredIdx) {
          this.hoveredIdx = hit;
          this.canvas.style.cursor = hit >= 0 ? "pointer" : "grab";
          this.draw();
          this.onHover(hit, sx, sy);
        }
      });

      this.canvas.addEventListener("pointerup", (e) => {
        if (!this.dragMoved) {
          const rect = this.canvas.getBoundingClientRect();
          const hit = this._hitTest(e.clientX - rect.left, e.clientY - rect.top);
          if (hit >= 0) {
            this.selectedIdx = hit;
            this.draw();
            this.onSelect(hit);
          }
        }
        this.isDragging = false;
      });

      window.addEventListener("resize", () => this.resize());
      window.addEventListener("themechange", () => this.draw());
    }

    _getThemePalette() {
      const style = getComputedStyle(document.documentElement);
      const isLight = document.documentElement.classList.contains("light");
      return {
        bg: style.getPropertyValue("--canvas-bg").trim() || (isLight ? "#f4f2ec" : "#0e1116"),
        edgeDim: isLight ? "rgba(100,116,139,0.22)" : "rgba(148,163,184,0.16)",
        edgeAlloc: "#d99b38",
        nodeDim: isLight ? "rgba(100,116,139,0.42)" : "rgba(148,163,184,0.32)",
        notableDim: isLight ? "rgba(71,85,105,0.68)" : "rgba(186,198,216,0.52)",
        allocSmall: "#e8b04b",
        allocOff: "#38bdf8",
        allocDef: "#22c55e",
        allocJewel: "#f59e0b",
        startNode: "#facc15",
        avoidColor: "#ef4444",
        searchRing: "#f97316",
        labelBg: isLight ? "rgba(255,255,255,0.9)" : "rgba(15,20,28,0.88)",
        labelText: isLight ? "#0f172a" : "#f1f5f9",
      };
    }

    draw() {
      if (!this.tree || !this.ctx) return;
      const ctx = this.ctx;
      const p = this._getThemePalette();
      const nodes = this.tree.nodes;
      const edges = this.tree.edges;
      const alloc = this.plan ? this.plan.allocatedSet : new Set();
      const avoidSet = this.plan ? (this.plan.avoidIdxSet || new Set()) : new Set();
      const upgradePathSet = this.plan && this.plan.upgradePathSet ? this.plan.upgradePathSet : new Set();
      const upgradeTargetSet = this.plan && this.plan.upgradeTargetSet ? this.plan.upgradeTargetSet : new Set();
      const notableRole = new Map();
      if (this.plan) {
        for (const rn of this.plan.recommendedNotables || []) {
          notableRole.set(rn.idx, rn.role);
        }
      }

      ctx.save();
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.fillStyle = p.bg;
      ctx.fillRect(0, 0, this.width, this.height);

      // Helper world -> screen
      const sx = (x) => x * this.scale + this.offsetX;
      const sy = (y) => y * this.scale + this.offsetY;

      // 1. Draw unallocated edges
      ctx.lineWidth = Math.max(0.7, this.scale * 14);
      ctx.strokeStyle = p.edgeDim;
      ctx.beginPath();
      for (let i = 0; i < edges.length; i++) {
        const [u, v] = edges[i];
        if (alloc.has(u) && alloc.has(v)) continue;
        const nu = nodes[u], nv = nodes[v];
        const x1 = sx(nu[1]), y1 = sy(nu[2]);
        const x2 = sx(nv[1]), y2 = sy(nv[2]);
        if ((x1 < -40 && x2 < -40) || (x1 > this.width + 40 && x2 > this.width + 40) ||
            (y1 < -40 && y2 < -40) || (y1 > this.height + 40 && y2 > this.height + 40)) {
          continue;
        }
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
      }
      ctx.stroke();

      // 2. Draw allocated route edges
      ctx.lineWidth = Math.max(2.0, this.scale * 34);
      ctx.strokeStyle = p.edgeAlloc;
      ctx.beginPath();
      for (let i = 0; i < edges.length; i++) {
        const [u, v] = edges[i];
        if (!(alloc.has(u) && alloc.has(v))) continue;
        const nu = nodes[u], nv = nodes[v];
        ctx.moveTo(sx(nu[1]), sy(nu[2]));
        ctx.lineTo(sx(nv[1]), sy(nv[2]));
      }
      ctx.stroke();

      // 2b. Draw suggested nearest-upgrade dashed edges (cyan) in imported audit mode
      if (upgradePathSet.size > 0) {
        ctx.save();
        ctx.lineWidth = Math.max(1.8, this.scale * 28);
        ctx.strokeStyle = "#22d3ee";
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        for (let i = 0; i < edges.length; i++) {
          const [u, v] = edges[i];
          const uIn = upgradePathSet.has(u);
          const vIn = upgradePathSet.has(v);
          if (!((uIn && vIn) || (uIn && alloc.has(v)) || (vIn && alloc.has(u)))) continue;
          const nu = nodes[u], nv = nodes[v];
          ctx.moveTo(sx(nu[1]), sy(nu[2]));
          ctx.lineTo(sx(nv[1]), sy(nv[2]));
        }
        ctx.stroke();
        ctx.restore();
      }

      // 3. Draw nodes
      const q = this.searchQuery;
      const labelsToDraw = [];

      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        const x = sx(n[1]);
        const y = sy(n[2]);
        if (x < -25 || x > this.width + 25 || y < -25 || y > this.height + 25) continue;

        const kind = n[3];
        const isAlloc = alloc.has(i);
        const isAvoid = this.showAvoid && avoidSet.has(i);
        const isUpgradeTarget = upgradeTargetSet.has(i);
        const isUpgradeStep = upgradePathSet.has(i) && !isUpgradeTarget;
        const isStart = this.plan && i === this.plan.startIdx;

        let r = kind === 2 ? 7.5 : kind === 1 ? 5.2 : kind === 3 ? 5.5 : kind === 4 ? 8.5 : 2.3;
        r = Math.max(1.8, r * Math.min(1.4, Math.max(0.55, this.scale * 11)));
        if (isAlloc && kind === 0) r = Math.max(r, 3.0);
        if (isAlloc && kind === 1) r = Math.max(r, 6.2);
        if (isUpgradeTarget) r = Math.max(r, 6.8);
        if (isAvoid) r = Math.max(r, 7.2);

        let fill = kind >= 1 ? p.notableDim : p.nodeDim;
        if (isStart) fill = p.startNode;
        else if (isAvoid) fill = p.avoidColor;
        else if (isUpgradeTarget) fill = "#22d3ee";
        else if (isUpgradeStep) fill = "#0891b2";
        else if (isAlloc) {
          if (kind === 3) fill = p.allocJewel;
          else if (kind === 1) fill = notableRole.get(i) === "def" ? p.allocDef : p.allocOff;
          else fill = p.allocSmall;
        }

        // Avoid halo ring
        if (isAvoid) {
          ctx.beginPath();
          ctx.arc(x, y, r + 4.5, 0, Math.PI * 2);
          ctx.strokeStyle = "rgba(239, 68, 68, 0.78)";
          ctx.lineWidth = 2;
          ctx.stroke();
        } else if (isUpgradeTarget) {
          ctx.beginPath();
          ctx.arc(x, y, r + 4.5, 0, Math.PI * 2);
          ctx.strokeStyle = "rgba(34, 211, 238, 0.85)";
          ctx.lineWidth = 2;
          ctx.stroke();
        }

        // Node circle
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fillStyle = fill;
        ctx.fill();

        if ((isAlloc && kind >= 1) || isUpgradeTarget) {
          ctx.strokeStyle = "#ffffff";
          ctx.lineWidth = 1.4;
          ctx.stroke();
        }

        // Search highlight
        if (q) {
          const nm = (n[4] || "").toLowerCase();
          const st = globalScope.PoE2ForgeEngine
            ? globalScope.PoE2ForgeEngine.getNodeStatsText(this.tree, n).toLowerCase()
            : "";
          if (nm.includes(q) || st.includes(q)) {
            ctx.beginPath();
            ctx.arc(x, y, r + 6, 0, Math.PI * 2);
            ctx.strokeStyle = p.searchRing;
            ctx.lineWidth = 2.4;
            ctx.stroke();
          }
        }

        // Selected / Hovered ring
        if (i === this.selectedIdx || i === this.hoveredIdx) {
          ctx.beginPath();
          ctx.arc(x, y, r + 5, 0, Math.PI * 2);
          ctx.strokeStyle = "#ffffff";
          ctx.lineWidth = 2.2;
          ctx.stroke();
        }

        // Collect readable labels when zoomed in or for allocated notables / avoid keystones / upgrade targets
        if (
          (isAlloc && kind === 1 && this.scale >= 0.055) ||
          (isAvoid && this.scale >= 0.04) ||
          (isUpgradeTarget && this.scale >= 0.04) ||
          isStart ||
          i === this.hoveredIdx ||
          i === this.selectedIdx
        ) {
          if (n[4]) {
            labelsToDraw.push({ x, y: y - r - 5, text: isUpgradeTarget ? `+ ${n[4]}` : n[4], isAvoid, isUpgradeTarget, isStart });
          }
        }
      }

      // 4. Draw labels on top
      ctx.font = "600 12px system-ui, -apple-system, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "bottom";
      for (const lb of labelsToDraw.slice(0, 36)) {
        const w = ctx.measureText(lb.text).width + 10;
        ctx.fillStyle = lb.isAvoid
          ? "rgba(185, 28, 28, 0.92)"
          : lb.isUpgradeTarget
          ? "rgba(8, 145, 178, 0.94)"
          : p.labelBg;
        ctx.fillRect(lb.x - w / 2, lb.y - 16, w, 17);
        ctx.fillStyle = lb.isAvoid || lb.isUpgradeTarget ? "#ffffff" : p.labelText;
        ctx.fillText(lb.text, lb.x, lb.y - 2);
      }

      ctx.restore();
    }
  }

  globalScope.PassiveTreeCanvas = PassiveTreeCanvas;
})(typeof window !== "undefined" ? window : globalThis);
