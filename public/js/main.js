/* ONES/ZEROES — site behaviour. No dependencies. */
(function () {
  'use strict';

  /* ---------- Mobile menu ---------- */
  var toggle = document.querySelector('.menu-toggle');
  var nav = document.getElementById('primary-nav');
  if (toggle && nav) {
    var mq = window.matchMedia('(max-width: 760px)');
    var setClosed = function () {
      nav.setAttribute('data-open', mq.matches ? 'false' : 'true');
      toggle.setAttribute('aria-expanded', 'false');
    };
    setClosed();
    mq.addEventListener('change', setClosed);
    toggle.addEventListener('click', function () {
      var open = toggle.getAttribute('aria-expanded') === 'true';
      toggle.setAttribute('aria-expanded', String(!open));
      nav.setAttribute('data-open', String(!open));
    });
  }

  /* ---------- Search panel ---------- */
  var searchBtn = document.querySelector('.search-toggle');
  var searchPanel = document.getElementById('search-panel');
  if (searchBtn && searchPanel) {
    searchBtn.addEventListener('click', function () {
      var hidden = searchPanel.hasAttribute('hidden');
      if (hidden) { searchPanel.removeAttribute('hidden'); searchPanel.querySelector('input').focus(); }
      else { searchPanel.setAttribute('hidden', ''); }
      searchBtn.setAttribute('aria-expanded', String(hidden));
    });
  }

  /* ---------- Tabs (Learn section) ---------- */
  document.querySelectorAll('[role="tablist"]').forEach(function (list) {
    var tabs = Array.prototype.slice.call(list.querySelectorAll('[role="tab"]'));
    var desc = document.getElementById(list.getAttribute('data-desc'));
    function select(tab, focus) {
      tabs.forEach(function (t) {
        var on = t === tab;
        t.setAttribute('aria-selected', String(on));
        t.tabIndex = on ? 0 : -1;
        var panel = document.getElementById(t.getAttribute('aria-controls'));
        if (panel) panel.hidden = !on;
      });
      if (desc) desc.textContent = tab.getAttribute('data-desc') || '';
      if (focus) tab.focus();
    }
    tabs.forEach(function (t, i) {
      t.addEventListener('click', function () { select(t); });
      t.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowRight') { e.preventDefault(); select(tabs[(i + 1) % tabs.length], true); }
        if (e.key === 'ArrowLeft') { e.preventDefault(); select(tabs[(i - 1 + tabs.length) % tabs.length], true); }
      });
    });
  });

  /* ---------- Cover carousel ---------- */
  document.querySelectorAll('.cover-carousel').forEach(function (box) {
    var slides = Array.prototype.slice.call(box.querySelectorAll('.cover-slide'));
    var dots = Array.prototype.slice.call(box.querySelectorAll('.cover-dot'));
    var toggle = box.querySelector('[data-cover-toggle]');
    if (slides.length < 2) { if (toggle) toggle.hidden = true; return; }
    var cur = 0, timer = null, hovering = false, focused = false;
    var interval = parseInt(box.getAttribute('data-interval'), 10) || 7000;
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var paused = reduce; /* respect reduced-motion: start paused */
    function show(n) {
      cur = (n + slides.length) % slides.length;
      slides.forEach(function (s, i) {
        var on = i === cur;
        s.classList.toggle('is-active', on);
        if (on) { s.removeAttribute('aria-hidden'); s.removeAttribute('inert'); }
        else { s.setAttribute('aria-hidden', 'true'); s.setAttribute('inert', ''); }
      });
      dots.forEach(function (d, i) {
        d.classList.toggle('is-active', i === cur);
        if (i === cur) d.setAttribute('aria-current', 'true'); else d.removeAttribute('aria-current');
      });
    }
    function stop() { if (timer) { clearInterval(timer); timer = null; } }
    function start() {
      stop();
      if (paused || hovering || focused || document.hidden) return;
      timer = setInterval(function () { show(cur + 1); }, interval);
    }
    function setPaused(p) {
      paused = p;
      if (toggle) {
        toggle.setAttribute('aria-pressed', String(p));
        toggle.setAttribute('aria-label', p ? 'Play cover stories' : 'Pause cover stories');
      }
      start();
    }
    box.querySelector('[data-cover-prev]').addEventListener('click', function () { show(cur - 1); start(); });
    box.querySelector('[data-cover-next]').addEventListener('click', function () { show(cur + 1); start(); });
    dots.forEach(function (d) { d.addEventListener('click', function () { show(parseInt(d.getAttribute('data-cover-go'), 10)); start(); }); });
    if (toggle) toggle.addEventListener('click', function () { setPaused(!paused); });
    box.addEventListener('mouseenter', function () { hovering = true; stop(); });
    box.addEventListener('mouseleave', function () { hovering = false; start(); });
    /* Pause while a story link has focus (someone is reading); focus on the controls doesn't count. */
    box.addEventListener('focusin', function (e) { focused = !e.target.closest('.cover-controls'); if (focused) stop(); else start(); });
    box.addEventListener('focusout', function (e) { if (!box.contains(e.relatedTarget)) { focused = false; start(); } });
    document.addEventListener('visibilitychange', start);
    box.addEventListener('keydown', function (e) {
      if (e.target.closest('a')) return;
      if (e.key === 'ArrowRight') { e.preventDefault(); show(cur + 1); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); show(cur - 1); }
    });
    setPaused(paused);
  });

  /* ---------- Topic filters (section pages) ---------- */
  var filterBar = document.querySelector('.filter-bar');
  if (filterBar) {
    var rows = document.querySelectorAll('.story-row');
    filterBar.addEventListener('click', function (e) {
      var btn = e.target.closest('button[data-filter]');
      if (!btn) return;
      var f = btn.getAttribute('data-filter');
      filterBar.querySelectorAll('button').forEach(function (b) { b.setAttribute('aria-pressed', String(b === btn)); });
      rows.forEach(function (r) { r.hidden = f !== 'all' && r.getAttribute('data-topic') !== f; });
    });
  }

  /* ---------- Aggregated news feed ---------- */
  function timeAgo(iso) {
    var t = Date.parse(iso);
    if (isNaN(t)) return '';
    var m = Math.round((Date.now() - t) / 60000);
    if (m < 1) return 'just now';
    if (m < 60) return m + 'm ago';
    var h = Math.round(m / 60);
    if (h < 24) return h + 'h ago';
    var d = Math.round(h / 24);
    return d < 7 ? d + 'd ago' : new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function safeUrl(u) {
    try { var p = new URL(u, location.href); return (p.protocol === 'https:' || p.protocol === 'http:') ? p.href : '#'; }
    catch (e) { return '#'; }
  }

  var latestList = document.getElementById('latest-list');
  var strip = document.getElementById('news-strip-items');
  var status = document.getElementById('feed-status');
  if (latestList || strip) {
    fetch('/data/news.json', { cache: 'no-cache' })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (data) {
        var items = (data && data.items) || [];
        if (!items.length) return;
        var limit = parseInt(latestList && latestList.getAttribute('data-limit'), 10) || 6;
        if (latestList) {
          var size = parseInt(latestList.getAttribute('data-page-size'), 10) || 5;
          var pool = items.slice(0, limit);
          var pages = Math.max(1, Math.ceil(pool.length / size));
          var page = 0;
          var pager = document.getElementById('latest-pager');
          var prev = document.getElementById('latest-prev');
          var next = document.getElementById('latest-next');
          var count = document.getElementById('latest-count');
          var render = function () {
            latestList.textContent = '';
            pool.slice(page * size, page * size + size).forEach(function (it) {
              var li = el('li');
              var a = el('a');
              a.href = safeUrl(it.url);
              var external = it.source && it.source !== 'onesandzeroes';
              if (external) { a.target = '_blank'; a.rel = 'noopener'; }
              a.appendChild(el('span', 'title', it.title));
              var meta = (external ? 'via ' + it.source : (it.author || 'Staff')) + ' · ' + timeAgo(it.published);
              a.appendChild(el('span', 'meta', meta));
              li.appendChild(a);
              latestList.appendChild(li);
            });
            if (count) count.textContent = (page + 1) + ' / ' + pages;
            if (prev) prev.disabled = page === 0;
            if (next) next.disabled = page >= pages - 1;
          };
          if (pager && pages > 1) {
            pager.hidden = false;
            prev.addEventListener('click', function () { if (page > 0) { page--; render(); } });
            next.addEventListener('click', function () { if (page < pages - 1) { page++; render(); } });
          }
          render();
        }
        if (strip) {
          strip.textContent = '';
          items.slice(0, 3).forEach(function (it) {
            var a = el('a');
            a.href = safeUrl(it.url);
            if (it.source !== 'onesandzeroes') { a.target = '_blank'; a.rel = 'noopener'; }
            a.appendChild(el('strong', null, it.category || it.source));
            a.appendChild(document.createTextNode(' · ' + it.title));
            strip.appendChild(a);
          });
        }
        document.querySelectorAll('.topic-links[data-category]').forEach(function (box) {
          var cats = box.getAttribute('data-category').split('|');
          var picks = items.filter(function (it) { return cats.indexOf(it.category) !== -1; }).slice(0, 3);
          if (!picks.length) return; /* keep the official-source link */
          var fallback = box.querySelector('a');
          box.textContent = '';
          picks.forEach(function (it) {
            var a = el('a', null, it.title.replace(/^Actively exploited: /, ''));
            a.href = safeUrl(it.url);
            if (it.source !== 'onesandzeroes') { a.target = '_blank'; a.rel = 'noopener'; }
            a.title = 'via ' + it.source + ' · ' + timeAgo(it.published);
            box.appendChild(a);
          });
          if (fallback && fallback.getAttribute('href').charAt(0) !== '#') box.appendChild(fallback);
        });
        if (status && data.updated) status.textContent = 'Feed updated ' + timeAgo(data.updated);
      })
      .catch(function () { /* keep the static fallback already in the page */ });
  }

  /* ---------- Forms → Cloudflare Pages Functions ---------- */
  document.querySelectorAll('form[data-endpoint]').forEach(function (form) {
    var note = form.querySelector('.form-note');
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!form.reportValidity()) return;
      var btn = form.querySelector('[type="submit"]');
      var body = {};
      new FormData(form).forEach(function (v, k) {
        if (body[k] !== undefined) { body[k] = [].concat(body[k], v); } else { body[k] = v; }
      });
      if (btn) btn.disabled = true;
      if (note) note.textContent = 'Sending…';
      fetch(form.getAttribute('data-endpoint'), {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
      })
        .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { ok: r.ok, j: j }; }); })
        .then(function (res) {
          if (res.ok) { form.reset(); if (note) note.textContent = form.getAttribute('data-success') || 'Thanks — received.'; }
          else if (note) note.textContent = (res.j && res.j.error) || 'Something went wrong. Please try again.';
        })
        .catch(function () { if (note) note.textContent = 'Network error. Please try again.'; })
        .then(function () { if (btn) btn.disabled = false; });
    });
  });

  /* ---------- Copy link ---------- */
  document.querySelectorAll('[data-copy-link]').forEach(function (b) {
    b.addEventListener('click', function () {
      if (navigator.clipboard) navigator.clipboard.writeText(location.href).then(function () { b.setAttribute('aria-label', 'Link copied'); });
    });
  });

  var y = document.getElementById('year');
  if (y) y.textContent = new Date().getFullYear();
})();
