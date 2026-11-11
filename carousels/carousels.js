// LinkedIn carousels: cards, filters, slide viewer. Data: carousels-data.js
// Modes (by which element exists):
//   #carousel-grid  (blog.html)      -> latest N cards (data-limit)
//   #carousel-all   (carousels.html) -> search + tag chips + month groups + load more
(function () {
    const items = (window.CAROUSELS || []).slice().sort((a, b) => b.date.localeCompare(a.date));
    const home = document.getElementById('carousel-grid');
    const all = document.getElementById('carousel-all');
    if (!home && !all) return;
    if (!items.length) { const s = document.getElementById('carousels'); if (s) s.hidden = true; return; }

    const base = (c) => `carousels/${c.slug}/`;
    const fmt = (d) => new Date(d + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    const month = (d) => new Date(d + 'T00:00:00').toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));

    const card = (c) => `
        <button type="button" class="carousel-card" data-slug="${c.slug}" aria-label="View slides: ${esc(c.title)}">
            <img src="${base(c)}thumb.webp" alt="${esc(c.title)} – cover slide" loading="lazy" width="400" height="500">
            <span class="carousel-foot">
                <span>${fmt(c.date)} · ${c.pages} slides</span>
                <span class="carousel-cta">View <span aria-hidden="true">&rarr;</span></span>
            </span>
        </button>`;

    // ---------- Viewer ----------
    const v = document.createElement('div');
    v.className = 'carousel-viewer';
    v.hidden = true;
    v.innerHTML = `
        <div class="cv-backdrop"></div>
        <div class="cv-dialog" role="dialog" aria-modal="true">
            <button class="cv-close" aria-label="Close">&times;</button>
            <button class="cv-nav cv-prev" aria-label="Previous slide">&#8249;</button>
            <img class="cv-img" alt="">
            <button class="cv-nav cv-next" aria-label="Next slide">&#8250;</button>
            <div class="cv-bar">
                <span class="cv-count"></span>
                <span class="cv-actions"><a class="cv-li" target="_blank" rel="noopener">View on LinkedIn</a></span>
            </div>
        </div>`;
    document.body.appendChild(v);
    const img = v.querySelector('.cv-img'), count = v.querySelector('.cv-count');
    let cur = null, idx = 1;

    function show(n) {
        idx = Math.min(Math.max(n, 1), cur.pages);
        img.src = base(cur) + idx + '.webp';
        img.alt = `${cur.title} – slide ${idx} of ${cur.pages}`;
        count.textContent = `${cur.title} · ${idx} / ${cur.pages}`;
        v.querySelector('.cv-prev').disabled = idx === 1;
        v.querySelector('.cv-next').disabled = idx === cur.pages;
        if (idx < cur.pages) new Image().src = base(cur) + (idx + 1) + '.webp'; // warm next slide
    }
    function open(slug, push) {
        const c = items.find((i) => i.slug === slug);
        if (!c) return;
        cur = c;
        const li = v.querySelector('.cv-li');
        li.hidden = !c.url; if (c.url) li.href = c.url;
        v.hidden = false; document.body.style.overflow = 'hidden';
        if (push) history.replaceState(null, '', '#' + slug);
        show(1);
    }
    function close() {
        v.hidden = true; document.body.style.overflow = ''; img.removeAttribute('src');
        if (location.hash) history.replaceState(null, '', location.pathname + location.search);
    }
    document.addEventListener('click', (e) => {
        const b = e.target.closest('.carousel-card');
        if (b) open(b.dataset.slug, true);
    });
    v.querySelector('.cv-close').onclick = close;
    v.querySelector('.cv-backdrop').onclick = close;
    v.querySelector('.cv-prev').onclick = () => show(idx - 1);
    v.querySelector('.cv-next').onclick = () => show(idx + 1);
    img.onclick = () => (idx < cur.pages ? show(idx + 1) : close());
    document.addEventListener('keydown', (e) => {
        if (v.hidden) return;
        if (e.key === 'Escape') close();
        if (e.key === 'ArrowRight') show(idx + 1);
        if (e.key === 'ArrowLeft') show(idx - 1);
    });
    let x0 = null;
    img.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; }, { passive: true });
    img.addEventListener('touchend', (e) => {
        if (x0 === null) return;
        const dx = e.changedTouches[0].clientX - x0; x0 = null;
        if (Math.abs(dx) > 40) show(idx + (dx < 0 ? 1 : -1));
    });
    // deep link: page#<slug>
    const fromHash = () => { const s = decodeURIComponent(location.hash.slice(1)); if (s) open(s, false); };
    window.addEventListener('hashchange', fromHash);

    // ---------- Home mode (blog.html): latest N ----------
    if (home) {
        const n = +home.dataset.limit || 4;
        home.innerHTML = items.slice(0, n).map(card).join('');
        const more = document.getElementById('carousel-more');
        if (more) more.hidden = items.length <= n;
        fromHash();
        return;
    }

    // ---------- Full mode (carousels.html) ----------
    const PAGE = 12;
    const q = document.getElementById('carousel-search');
    const chips = document.getElementById('carousel-chips');
    const list = document.getElementById('carousel-list');
    const moreBtn = document.getElementById('carousel-loadmore');
    const empty = document.getElementById('carousel-empty');
    const total = document.getElementById('carousel-total');
    let tag = 'All', shown = PAGE;

    const tags = ['All', ...Array.from(new Set(items.map((c) => c.tag))).sort()];
    chips.innerHTML = tags.map((t) => `<button type="button" class="chip${t === tag ? ' active' : ''}" data-tag="${esc(t)}">${esc(t)}</button>`).join('');

    function render() {
        const term = q.value.trim().toLowerCase();
        const res = items.filter((c) =>
            (tag === 'All' || c.tag === tag) &&
            (!term || (c.title + ' ' + c.tag + ' ' + (c.desc || '')).toLowerCase().includes(term)));
        total.textContent = `${res.length} post${res.length === 1 ? '' : 's'}`;
        empty.hidden = res.length > 0;
        let html = '', last = '';
        res.slice(0, shown).forEach((c) => {
            const m = month(c.date);
            if (m !== last) { html += `${last ? '</div>' : ''}<h3 class="carousel-month">${m}</h3><div class="carousel-grid">`; last = m; }
            html += card(c);
        });
        list.innerHTML = html + (last ? '</div>' : '');
        moreBtn.hidden = res.length <= shown;
        moreBtn.textContent = `Load more (${Math.max(res.length - shown, 0)} left)`;
    }
    chips.addEventListener('click', (e) => {
        const b = e.target.closest('.chip'); if (!b) return;
        tag = b.dataset.tag; shown = PAGE;
        chips.querySelectorAll('.chip').forEach((x) => x.classList.toggle('active', x === b));
        render();
    });
    q.addEventListener('input', () => { shown = PAGE; render(); });
    moreBtn.addEventListener('click', () => { shown += PAGE; render(); });
    render();
    fromHash();
})();
