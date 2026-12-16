/* =====================================================================
 * cube.js – Hộp lập phương 3D (CSS 3D) chứa màn hình Model / Tham số
 *
 * Mô hình là mặt phẳng dọc (2D), nên canvas được đặt làm "lát cắt" ở giữa
 * một khối lập phương trong suốt. Kéo chuột (hoặc vuốt) để xoay khối, cuộn
 * chuột để phóng to / thu nhỏ khung nhìn, nút ⟲ để về góc nhìn mặc định.
 * Chỉ đổi góc nhìn (CSS), không đụng trạng thái mô phỏng.
 * ===================================================================== */
(function () {
  const UI = window.Sim.UI;
  const ROT0 = { x: -14, y: 24 };      // góc nhìn mặc định (độ)
  const FILL = 0.7;                    // cạnh khối = 70% cạnh ngắn của khung (khi xoay vẫn gọn trong khung)
  const DRAG_PX = 4;                   // kéo quá số px này thì không tính là bấm

  // stage: phần tử chứa .cube; trả về { reset }
  UI.cube = function (stage) {
    const rot = stage.querySelector('.cube-rot');
    const v = { x: ROT0.x, y: ROT0.y, zoom: 1 };
    let drag = null, moved = false;

    function apply() {
      rot.style.transform = `scale(${v.zoom}) rotateX(${v.x}deg) rotateY(${v.y}deg)`;
    }
    function resize() {
      const s = Math.max(60, Math.floor(Math.min(stage.clientWidth, stage.clientHeight) * FILL));
      stage.style.setProperty('--s', s + 'px');
      stage.style.perspective = s * 3.2 + 'px';
    }

    stage.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || e.target.closest('.part-card, .cube-tools')) return;
      drag = { x: e.clientX, y: e.clientY, rx: v.x, ry: v.y };
      moved = false;
      stage.classList.add('dragging');
    });
    window.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!moved && dx * dx + dy * dy < DRAG_PX * DRAG_PX) return;
      moved = true;
      v.y = drag.ry + dx * 0.45;
      v.x = drag.rx - dy * 0.45;
      apply();
    });
    window.addEventListener('pointerup', () => { drag = null; stage.classList.remove('dragging'); });
    // kéo xoay xong thì không coi là bấm chọn bộ phận
    stage.addEventListener('click', (e) => { if (moved) { e.stopPropagation(); moved = false; } }, true);
    stage.addEventListener('wheel', (e) => {
      if (e.target.closest('.part-card')) return;
      e.preventDefault();
      v.zoom = Math.min(2.6, Math.max(0.4, v.zoom * Math.exp(-e.deltaY * 0.0015)));
      apply();
    }, { passive: false });

    function reset() { v.x = ROT0.x; v.y = ROT0.y; v.zoom = 1; apply(); }
    stage.querySelector('.cube-reset').addEventListener('click', reset);

    new ResizeObserver(resize).observe(stage);
    resize();
    apply();
    return { reset };
  };
})();
