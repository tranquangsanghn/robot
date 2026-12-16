/* =====================================================================
 * ui.js – Biểu đồ, bảng khớp, thanh kích hoạt cơ, thanh trượt thủ công
 * ===================================================================== */
(function () {
  const Sim = window.Sim;
  const UI = (Sim.UI = {});

  // ---- canvas co theo kích thước hiển thị (độ nét cao) ----
  // dùng kích thước bố cục (clientWidth/Height), không bị ảnh hưởng khi canvas nằm trong khối 3D đang xoay
  UI.fit = function (cv) {
    const dpr = window.devicePixelRatio || 1;
    const W = cv.clientWidth || 1, H = cv.clientHeight || 1;
    const w = Math.max(1, Math.round(W * dpr)), h = Math.max(1, Math.round(H * dpr));
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    const ctx = cv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, W, H };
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

  // ---- thẻ bộ phận (màn hình Tham số) ----
  // rows: [nhãn, giá trị] hoặc [nhãn, P, T]; dựng lại bảng khi nhãn đổi, còn lại chỉ cập nhật chữ
  UI.partCard = function (el, title, sub, rows) {
    const key = title + '\n' + rows.map((r) => r[0] + '|' + r.length).join('\n');
    if (el._key !== key) {
      el._key = key;
      el.innerHTML = `<h4></h4><p></p><table></table>`;
      el.querySelector('h4').textContent = title;
      el.querySelector('p').textContent = sub || '';
      el.querySelector('p').hidden = !sub;
      const tb = el.querySelector('table');
      el._cells = rows.map((r, i) => {
        const tr = document.createElement('tr');
        if (r[0] === '') tr.className = 'hdr';
        const th = document.createElement('td'); th.textContent = r[0]; tr.appendChild(th);
        const cells = [];
        for (let j = 1; j < r.length; j++) {
          const td = document.createElement('td');
          if (r.length === 2) td.colSpan = 2;
          tr.appendChild(td); cells.push(td);
        }
        tb.appendChild(tr);
        return cells;
      });
    }
    rows.forEach((r, i) => { const c = el._cells[i]; for (let j = 1; j < r.length; j++) { const v = String(r[j]); if (c[j - 1].textContent !== v) c[j - 1].textContent = v; } });
  };

  // số liệu bộ phận cơ thể người
  const SEG_LEN = { head: 'head', trunk: 'trunk', thigh: 'thigh', shank: 'shank', foot: 'footL', upper: 'upper', fore: 'fore', hand: 'hand' };
  const pct = (x) => (x * 100).toFixed(0) + '%';
  UI.humanPartRows = function (v, id) {
    const pt = Sim.PARTS[id], A = v.A, D = v.D, rows = [['', 'Phải (P)', 'Trái (T)']];
    const deg = Sim.RAD;
    for (const j of pt.joints) {
      const nm = Sim.JOINT_NAMES[j] || 'Cổ';
      if (j === 'neck') {
        rows.push([`${nm}: góc gập (°)`, (A.neck || 0).toFixed(1)], [`${nm}: mô-men cơ cần (N·m)`, (D.M.neck || 0).toFixed(1)],
          [`${nm}: tải / tối đa`, pct(Math.min(1, Math.abs(D.M.neck || 0) / Sim.MMAX.neck))]);
        continue;
      }
      if (j === 'lumbar') {
        rows.push(['Thân nghiêng trước (°)', A.trunk.toFixed(1)], ['Thắt lưng: mô-men cơ cần (N·m)', D.M.lumbar.toFixed(1)],
          ['Thắt lưng: tải / tối đa', pct(Math.min(1, Math.abs(D.M.lumbar) / Sim.MMAX.lumbar))]);
        continue;
      }
      rows.push([`${nm}: góc (°)`, A.R[j].toFixed(1), A.L[j].toFixed(1)]);
      rows.push([`${nm}: vận tốc góc (°/s)`, (D.omega.R[j] / deg).toFixed(0), (D.omega.L[j] / deg).toFixed(0)]);
      rows.push([`${nm}: mô-men cơ cần (N·m)`, D.M.R[j].toFixed(1), D.M.L[j].toFixed(1)]);
      rows.push([`${nm}: tải / tối đa`, pct(Math.min(1, Math.abs(D.M.R[j]) / Sim.MMAX[j])), pct(Math.min(1, Math.abs(D.M.L[j]) / Sim.MMAX[j]))]);
    }
    for (const id2 of pt.muscles) {
      const m = Sim.MUSCLES.find((x) => x.id === id2);
      if (m.central) rows.push([`${m.name}: kích hoạt`, pct(v.act.C[m.id])]);
      else rows.push([`${m.name}: kích hoạt`, pct(v.act.R[m.id]), pct(v.act.L[m.id])]);
    }
    for (const sg of pt.mass) {
      rows.push(['Khối lượng đoạn (kg)', (Sim.SEG_MASS[sg] * Sim.M).toFixed(2)]);
      rows.push(['Chiều dài đoạn (m)', Sim.L[SEG_LEN[sg]].toFixed(3)]);
    }
    if (pt.grf) {
      const g = (s) => D.grf[s];
      rows.push(['Phản lực đất đứng (N)', g('R').F[1].toFixed(0), g('L').F[1].toFixed(0)]);
      rows.push(['Phản lực đất ngang (N)', g('R').F[0].toFixed(0), g('L').F[0].toFixed(0)]);
      rows.push(['× trọng lượng (Trái Đất)', g('R').load.toFixed(2), g('L').load.toFixed(2)]);
      const mu = (s) => (g(s).F[1] > 5 ? Math.abs(g(s).F[0] / g(s).F[1]).toFixed(2) : '—');
      rows.push(['μ ma sát cần', mu('R'), mu('L')]);
      rows.push([`μ mặt ${Sim.ENV.ground ? Sim.SURF.name.toLowerCase() : '(không có sàn)'}`, Sim.ENV.ground ? Sim.SURF.mu.toFixed(2) : '—']);
      rows.push(['Trượt chân', v.slip > 0.02 ? pct(v.slip) : 'không']);
    }
    if (rows.length === 1) rows.shift();
    return rows;
  };
})();
