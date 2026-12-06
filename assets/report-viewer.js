const reportViewer = document.querySelector('.report-viewer');
const reportFrame = reportViewer.querySelector('iframe');
const originalLink = reportViewer.querySelector('a');
const presentationZoom = reportViewer.querySelector('[data-presentation-zoom]');
const reportChapters = reportViewer.querySelector('.report-chapters');
const presentationChapters = [
  [1, '概览'], [6, '做得更快'], [15, '选得更多'], [24, '沟通更顺'],
  [27, '商业落地'], [30, '结论'], [31, '下一步'],
];
const trendChapters = [
  [1, '概览'], [2, '核心结论'], [3, '研究口径'], [4, '价格'],
  [6, '色彩'], [7, '品类趋势'], [13, '开发建议'], [14, '品牌图库'],
];
let openingLink;

function prepareReportChapters(report) {
  reportChapters.replaceChildren();
  if (!report?.getElementById('stage') && !report?.getElementById('page-1')) return;

  const slides = [...report.querySelectorAll('#stage .slide')];
  const chapters = slides.length ? presentationChapters : trendChapters;
  const links = chapters.map(([page, label]) => {
    const fragment = slides.length ? String(page).padStart(2, '0') : `page-${page}`;
    const link = document.createElement('a');
    link.href = new URL(`#${fragment}`, report.URL).href;
    link.target = reportFrame.name;
    link.textContent = label;
    reportChapters.append(link);
    return link;
  });

  function markChapter(index) {
    const active = links[Math.max(0, index)];
    if (active.hasAttribute('aria-current')) return;
    reportChapters.querySelector('[aria-current]')?.removeAttribute('aria-current');
    active.setAttribute('aria-current', 'location');
    const linkBounds = active.getBoundingClientRect();
    const navBounds = reportChapters.getBoundingClientRect();
    if (linkBounds.left < navBounds.left || linkBounds.right > navBounds.right) {
      reportChapters.scrollLeft += (linkBounds.left + linkBounds.right - navBounds.left - navBounds.right) / 2;
    }
  }

  if (slides.length) {
    const update = () => {
      const page = slides.findIndex(slide => slide.classList.contains('active')) + 1;
      markChapter(chapters.findLastIndex(([start]) => start <= page));
    };
    new MutationObserver(update).observe(report.getElementById('stage'), {
      subtree: true,
      attributes: true,
      attributeFilter: ['aria-hidden'],
    });
    update();
  } else {
    const sections = chapters.map(([page]) => report.getElementById(`page-${page}`));
    const update = () => markChapter(sections.findLastIndex(section => section.getBoundingClientRect().top <= 18));
    report.addEventListener('scroll', update, { passive: true });
    report.defaultView.addEventListener('resize', update);
    update();
  }
}

function preparePresentationZoom(report) {
  const stage = report?.getElementById('stage');
  presentationZoom.hidden = !stage;
  presentationZoom.setAttribute('aria-pressed', 'false');
  presentationZoom.textContent = '放大';
  presentationZoom.onclick = null;
  if (!stage) return;

  const viewport = report.createElement('div');
  viewport.id = 'embedded-slide-viewport';
  const canvas = report.createElement('div');
  stage.before(viewport);
  viewport.append(canvas);
  canvas.append(stage);

  const layout = report.createElement('style');
  layout.textContent = `
    #embedded-slide-viewport, #embedded-slide-viewport > div { display: contents; }
    @media screen and (max-width: 900px) {
      #embedded-slide-viewport.zoomed { display: block; position: absolute; inset: 6px 0 58px; overflow: auto; }
      #embedded-slide-viewport.zoomed > div { display: block; position: relative; width: 960px; height: 540px; overflow: hidden; }
      #embedded-slide-viewport.zoomed #stage { top: 0; left: 0; transform-origin: top left; transform: scale(.6); }
    }
  `;
  report.head.append(layout);

  // Let touch gestures pan the enlarged slide instead of advancing the deck.
  for (const gesture of ['touchstart', 'touchend']) {
    viewport.addEventListener(gesture, event => {
      if (viewport.classList.contains('zoomed')) event.stopPropagation();
    }, { capture: true, passive: true });
  }

  presentationZoom.onclick = () => {
    const enlarged = viewport.classList.toggle('zoomed');
    presentationZoom.setAttribute('aria-pressed', String(enlarged));
    presentationZoom.textContent = enlarged ? '适合宽度' : '放大';
    if (enlarged) viewport.scrollTo(0, 0);
  };
}

if (typeof reportViewer.showModal === 'function') {
  for (const link of document.querySelectorAll('[data-report]')) {
    link.setAttribute('aria-haspopup', 'dialog');
    link.setAttribute('aria-label', `查看完整报告：${link.dataset.report}`);
    link.addEventListener('click', event => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();

      openingLink = link;
      const title = link.dataset.report;
      const reader = link.dataset.reader || link.href;
      reportViewer.setAttribute('aria-label', title);
      reportFrame.title = title;
      originalLink.href = link.href;
      originalLink.textContent = link.dataset.reader ? '打开原版 PDF ↗' : '在新标签页打开 ↗';
      if (reportFrame.src !== new URL(reader, location.href).href) {
        reportChapters.replaceChildren();
        presentationZoom.hidden = true;
        reportFrame.src = reader;
      }
      reportViewer.showModal();
    });
  }

  reportFrame.addEventListener('load', () => {
    const report = reportFrame.contentDocument;
    preparePresentationZoom(report);
    prepareReportChapters(report);
    report?.addEventListener('keydown', event => {
      if (event.key === 'Escape' && !report.querySelector('dialog[open]')) reportViewer.close();
    });
  });

  reportViewer.addEventListener('click', event => {
    if (event.target !== reportViewer) return;
    const bounds = reportViewer.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX >= bounds.right ||
        event.clientY < bounds.top || event.clientY >= bounds.bottom) reportViewer.close();
  });

  reportViewer.addEventListener('close', () => openingLink?.focus({ preventScroll: true }));
}
