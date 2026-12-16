/* =====================================================================
 * ui.js – Biểu đồ, bảng khớp, thanh kích hoạt cơ, thanh trượt thủ công
 * ===================================================================== */
(function () {
  const Sim = window.Sim;
  const UI = (Sim.UI = {});

  // ---- canvas co theo kích thước hiển thị (độ nét cao) ----
  UI.fit = function (cv) {
    const dpr = window.devicePixelRatio || 1;
    const r = cv.getBoundingClientRect();
    const w = Math.max(1, Math.round(r.width * dpr)), h = Math.max(1, Math.round(r.height * dpr));
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    const ctx = cv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, W: r.width, H: r.height };
  };

  // ---- biểu đồ cuộn theo thời gian ----
  UI.lineChart = function (cv, hist, series, range, window_s) {
    const { ctx, W, H } = UI.fit(cv);
    ctx.clearRect(0, 0, W, H);
    const padL = 32, padR = 8, padT = 6, padB = 16;
    const pw = W - padL - padR, ph = H - padT - padB;
    const [y0, y1] = range;
    const Y = (v) => padT + ph * (1 - (v - y0) / (y1 - y0));
    const tEnd = hist.length ? hist[hist.length - 1].t : 0;
    const X = (t) => padL + pw * (1 - (tEnd - t) / window_s);
    ctx.font = '10px system-ui'; ctx.fillStyle = '#6f7f92'; ctx.strokeStyle = '#1f2834'; ctx.lineWidth = 1;
    const stepY = (y1 - y0) / 4;
    for (let v = y0; v <= y1 + 1e-6; v += stepY) {
      ctx.beginPath(); ctx.moveTo(padL, Y(v)); ctx.lineTo(W - padR, Y(v)); ctx.stroke();
      ctx.fillText(Number.isInteger(v) ? v : v.toFixed(1), 2, Y(v) + 3);
    }
    ctx.fillText(`−${window_s}s`, padL, H - 3);
    ctx.fillText('bây giờ', W - padR - 36, H - 3);
    for (const s of series) {
      ctx.strokeStyle = s.color; ctx.lineWidth = 1.8;
      ctx.beginPath();
      let first = true;
      for (const h of hist) {
        if (tEnd - h.t > window_s) continue;
        const x = X(h.t), y = Y(s.get(h));
        if (first) { ctx.moveTo(x, y); first = false; } else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    let lx = padL + 6;
    for (const s of series) {
      ctx.fillStyle = s.color; ctx.fillRect(lx, padT + 3, 10, 3);
      ctx.fillStyle = '#b8c4d2'; ctx.fillText(s.name, lx + 13, padT + 8);
      lx += ctx.measureText(s.name).width + 26;
    }
  };

  // ---- bảng khớp ----
  UI.buildJointTable = function (el) {
    el.innerHTML = '<thead><tr><th>Khớp</th><th>Góc P</th><th>Góc T</th><th>M P (N·m)</th><th>M T (N·m)</th></tr></thead><tbody></tbody>';
    const tb = el.querySelector('tbody');
    const cells = {};
    for (const j of [...Sim.JOINTS, 'trunk']) {
      const tr = document.createElement('tr');
      tr.innerHTML = `<td>${j === 'trunk' ? 'Thân / thắt lưng' : Sim.JOINT_NAMES[j]}</td><td></td><td></td><td></td><td></td>`;
      tb.appendChild(tr);
      cells[j] = [...tr.children].slice(1);
    }
    return cells;
  };
  UI.updateJointTable = function (cells, A, D) {
    for (const j of Sim.JOINTS) {
      const c = cells[j];
      c[0].textContent = A.R[j].toFixed(1) + '°';
      c[1].textContent = A.L[j].toFixed(1) + '°';
      c[2].textContent = D.M.R[j].toFixed(0);
      c[3].textContent = D.M.L[j].toFixed(0);
      c[2].style.color = D.M.R[j] >= 0 ? '#7fd0ff' : '#ffb07a';
      c[3].style.color = D.M.L[j] >= 0 ? '#7fd0ff' : '#ffb07a';
    }
    const c = cells.trunk;
    c[0].textContent = A.trunk.toFixed(1) + '°'; c[1].textContent = '';
    c[2].textContent = D.M.lumbar.toFixed(0); c[3].textContent = '';
    c[2].style.color = D.M.lumbar >= 0 ? '#7fd0ff' : '#ffb07a';
  };

  // ---- thanh kích hoạt cơ ----
  UI.buildMuscleBars = function (el) {
    el.innerHTML = '<span class="hdr"></span><span class="hdr">Phải</span><span class="hdr">Trái</span>';
    const bars = {};
    for (const m of Sim.MUSCLES) {
      const n = document.createElement('span'); n.className = 'name'; n.textContent = m.name; el.appendChild(n);
      const mk = () => { const b = document.createElement('div'); b.className = 'bar'; const i = document.createElement('i'); b.appendChild(i); el.appendChild(b); return i; };
      if (m.central) { const i = mk(); i.parentElement.style.gridColumn = 'span 2'; bars[m.id] = { C: i }; }
      else bars[m.id] = { R: mk(), L: mk() };
    }
    return bars;
  };
  UI.updateMuscleBars = function (bars, act) {
    for (const m of Sim.MUSCLES) {
      const b = bars[m.id];
      if (m.central) b.C.style.width = (act.C[m.id] * 100).toFixed(1) + '%';
      else { b.R.style.width = (act.R[m.id] * 100).toFixed(1) + '%'; b.L.style.width = (act.L[m.id] * 100).toFixed(1) + '%'; }
    }
  };

  // ---- thanh trượt chế độ thủ công ----
  UI.buildManual = function (el, values, onChange) {
    el.innerHTML = '';
    const add = (label, key, get, set) => {
      const [lo, hi] = Sim.LIMITS[key];
      const l = document.createElement('label'); l.textContent = label;
      const inp = document.createElement('input');
      inp.type = 'range'; inp.min = lo; inp.max = hi; inp.step = 1; inp.value = get();
      const v = document.createElement('span'); v.textContent = get() + '°';
      inp.addEventListener('input', () => { set(+inp.value); v.textContent = inp.value + '°'; onChange && onChange(); });
      el.append(l, inp, v);
    };
    add('Thân nghiêng', 'trunk', () => values.trunk, (x) => (values.trunk = x));
    add('Nằm (xoay người)', 'lie', () => values.lie, (x) => (values.lie = x));
    add('Cổ gập', 'neck', () => values.neck, (x) => (values.neck = x));
    for (const s of Sim.SIDES) for (const j of Sim.JOINTS) {
      add(`${Sim.JOINT_NAMES[j]} ${s === 'R' ? 'phải' : 'trái'}`, j, () => values[s][j], (x) => (values[s][j] = x));
    }
  };
})();
