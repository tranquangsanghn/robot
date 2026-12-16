/* =====================================================================
 * cube.js – Xoay / phóng to khung nhìn bằng chuột cho hai màn hình
 *
 * - Tham số: canvas X-quang 2D là "lát cắt" mặt phẳng dọc ở giữa một khối
 *   lập phương trong suốt (CSS 3D).
 * - Model: cảnh WebGL (render-3d.js) – thao tác chuột điều khiển camera quỹ đạo.
 * Kéo chuột (hoặc vuốt) để xoay, cuộn chuột để phóng to / thu nhỏ khung nhìn,
 * nút ⟲ để về góc nhìn mặc định. Chỉ đổi góc nhìn, không đụng trạng thái mô phỏng.
 * ===================================================================== */
(function () {
  const UI = window.Sim.UI;
  const ROT0 = { x: -14, y: 24 };      // góc nhìn mặc định (độ)
  const FILL = 0.7;                    // cạnh khối = 70% cạnh ngắn của khung (khi xoay vẫn gọn trong khung)
  const DRAG_PX = 4;                   // kéo quá số px này thì không tính là bấm

  // stage: phần tử chứa .cube-rot (khối CSS 3D), hoặc chứa cảnh WebGL thì truyền onView(v)
  // để camera tự xoay theo v = { x: góc ngẩng, y: góc quay ngang (độ), zoom }; trả về { reset }
  UI.cube = function (stage, onView) {
    const rot = stage.querySelector('.cube-rot');
    const v = { x: ROT0.x, y: ROT0.y, zoom: 1 };
    let drag = null, moved = false;

    function apply() {
      if (onView) { v.x = Math.max(-85, Math.min(85, v.x)); onView(v); return; }
      rot.style.transform = `scale(${v.zoom}) rotateX(${v.x}deg) rotateY(${v.y}deg)`;
    }
    function resize() {
      if (!rot) return;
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
