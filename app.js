/* Mochila – app principal. Tudo fica salvo no aparelho (localStorage + IndexedDB). */
(function () {
  'use strict';

  var LS_KEY = 'mochila-state-v1';
  var COLORS = ['#ef4444', '#f97316', '#eab308', '#22c55e', '#14b8a6', '#3b82f6', '#6366f1', '#a855f7', '#ec4899', '#64748b'];
  var WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];
  var TITLES = { mochila: 'Mochila', disciplinas: 'Disciplinas', semana: 'Semana', lembretes: 'Lembretes' };

  var uid = function () { return Math.random().toString(36).slice(2, 10); };
  var esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  var $ = function (sel) { return document.querySelector(sel); };

  /* ---------- Estado ---------- */
  function seed() {
    var m = { id: uid(), name: 'Matemática', color: '#3b82f6', items: ['Livro de Matemática', 'Caderno quadriculado', 'Calculadora'] };
    var p = { id: uid(), name: 'Português', color: '#ef4444', items: ['Livro de Português', 'Dicionário'] };
    var c = { id: uid(), name: 'Ciências', color: '#22c55e', items: ['Livro de Ciências', 'Jaleco'] };
    var h = { id: uid(), name: 'História', color: '#f97316', items: ['Livro de História'] };
    var e = { id: uid(), name: 'Educação Física', color: '#14b8a6', items: ['Tênis', 'Toalha'] };
    return {
      subjects: [m, p, c, h, e],
      week: { 0: [], 1: [m.id, p.id], 2: [c.id, h.id], 3: [m.id, e.id], 4: [p.id, c.id], 5: [h.id, m.id], 6: [] },
      always: ['Estojo', 'Garrafa de água'],
      reminders: [
        { id: uid(), time: '20:00', days: [0, 1, 2, 3, 4], target: 'tomorrow', on: true, title: '', text: '' },
        { id: uid(), time: '06:30', days: [1, 2, 3, 4, 5], target: 'today', on: false, title: '', text: '' }
      ],
      notes: {}, checks: {}, seeded: true
    };
  }
  function normalize(s) {
    s.subjects = s.subjects || []; s.week = s.week || {}; s.always = s.always || [];
    s.reminders = s.reminders || []; s.notes = s.notes || {}; s.checks = s.checks || {};
    for (var d = 0; d < 7; d++) s.week[d] = s.week[d] || [];
    return s;
  }
  function load() {
    try { var s = JSON.parse(localStorage.getItem(LS_KEY)); if (s && s.subjects) return normalize(s); } catch (e) {}
    return seed();
  }
  var state = load();

  function prune() {
    var limit = ymd(addDays(new Date(), -7));
    ['checks', 'notes'].forEach(function (k) {
      Object.keys(state[k]).forEach(function (d) { if (d < limit) delete state[k][d]; });
    });
  }
  function save() {
    prune();
    try { localStorage.setItem(LS_KEY, JSON.stringify(state)); } catch (e) {}
    DB.set('state', state).catch(function () {});
    scheduleNext();
  }

  /* ---------- UI geral ---------- */
  var tab = 'mochila', offset = 1;

  function toast(msg) {
    var t = $('#toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(toast._t); toast._t = setTimeout(function () { t.classList.remove('show'); }, 2600);
  }

  function render() {
    var now = new Date();
    $('#today').textContent = DIAS[now.getDay()] + ', ' + now.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' });
    $('#pageTitle').textContent = TITLES[tab];
    document.querySelectorAll('.tabs button').forEach(function (b) { b.classList.toggle('active', b.dataset.tab === tab); });
    var html = { mochila: viewMochila, disciplinas: viewDisciplinas, semana: viewSemana, lembretes: viewLembretes }[tab]();
    $('#view').innerHTML = html;
  }

  /* ---------- Aba: Mochila ---------- */
  function viewMochila() {
    var today = new Date(), date = addDays(today, offset);
    var chips = '';
    for (var i = 0; i < 7; i++) {
      var d = addDays(today, i);
      var label = i === 0 ? 'Hoje' : i === 1 ? 'Amanhã' : DIAS_CURTO[d.getDay()];
      chips += '<button class="day' + (i === offset ? ' active' : '') + '" data-act="offset" data-v="' + i + '"><b>' + label +
        '</b><span>' + (i < 2 ? DIAS_CURTO[d.getDay()] + ' ' : '') + d.getDate() + '/' + (d.getMonth() + 1) + '</span></button>';
    }
    var subs = subjectsFor(state, date), items = itemsFor(state, date), key = ymd(date);
    var checks = state.checks[key] || {};
    var done = items.filter(function (it) { return checks[it.key]; }).length;

    var out = '<div class="days">' + chips + '</div>';
    out += '<section class="card"><h2>Aulas <small>· ' + DIAS[date.getDay()] + '</small></h2>';
    out += subs.length
      ? '<div class="chips">' + subs.map(function (s) { return '<span class="chip" style="--c:' + s.color + '">' + esc(s.name) + '</span>'; }).join('') + '</div>'
      : '<div class="empty"><span class="big">😴</span>Nenhuma aula neste dia.<br><button class="btn ghost sm" data-act="tab" data-v="semana" style="margin-top:10px">Montar a semana</button></div>';
    out += '</section>';

    out += '<section class="card"><div class="row spread"><h2>O que levar</h2>' +
      (items.length ? '<span class="muted small">' + done + ' de ' + items.length + '</span>' : '') + '</div>';
    if (items.length) {
      out += '<div class="progress"><i style="width:' + Math.round(done / items.length * 100) + '%"></i></div><ul class="check">';
      items.forEach(function (it) {
        var tag = it.note ? '📌 Só neste dia' : it.always ? 'Todo dia' : '<i style="--c:' + it.color + '"></i>' + esc(it.subject);
        out += '<li class="' + (checks[it.key] ? 'done' : '') + '"><label><input type="checkbox" data-act="check" data-k="' + esc(it.key) + '"' +
          (checks[it.key] ? ' checked' : '') + '><span><span class="name">' + esc(it.name) + '</span><span class="tag">' + tag + '</span></span></label>' +
          (it.note ? '<button class="icon-btn" data-act="del-note" data-k="' + esc(it.name) + '" aria-label="Remover">✕</button>' : '') + '</li>';
      });
      out += '</ul>';
      if (done === items.length) out += '<p class="allset">✅ Mochila pronta!</p>';
    } else {
      out += '<p class="muted">Nada para levar ainda.</p>';
    }
    out += '<form class="row" data-form="note" style="margin-top:12px"><input type="text" name="n" placeholder="+ Item só para este dia (ex.: autorização)" class="grow" maxlength="80">' +
      '<button class="btn sm">Adicionar</button></form>';
    if (done) out += '<button class="btn ghost sm" data-act="uncheck" style="margin-top:10px">Desmarcar tudo</button>';
    out += '</section>';
    return out;
  }

  /* ---------- Aba: Disciplinas ---------- */
  function viewDisciplinas() {
    var out = '';
    if (!state.subjects.length) out += '<div class="card empty"><span class="big">📚</span>Cadastre sua primeira disciplina.</div>';
    state.subjects.forEach(function (s) {
      out += '<button class="card subject" data-act="edit-subject" data-id="' + s.id + '" style="--c:' + s.color + '"><span class="bar"></span>' +
        '<span class="body"><b>' + esc(s.name) + '</b><span>' + (s.items.length ? esc(s.items.join(' · ')) : 'Nenhum item') + '</span></span><span class="go">›</span></button>';
    });
    out += '<div class="fab-row"><button class="btn block" data-act="new-subject">+ Nova disciplina</button></div>';
    out += '<button class="card subject" data-act="edit-always" style="--c:var(--muted)"><span class="bar"></span><span class="body"><b>🎒 Itens de todo dia</b><span>' +
      (state.always.length ? esc(state.always.join(' · ')) : 'Ex.: estojo, garrafa de água') + '</span></span><span class="go">›</span></button>';
    return out;
  }

  function openSheet(html, onSubmit) {
    var dlg = $('#sheet');
    dlg.innerHTML = '<form method="dialog">' + html + '</form>';
    var form = dlg.querySelector('form');
    form.addEventListener('submit', function (e) {
      var btn = e.submitter;
      if (btn && btn.value === 'cancel') return;
      e.preventDefault();
      if (onSubmit(form, btn ? btn.value : 'save') !== false) dlg.close();
    });
    dlg.showModal();
    var first = form.querySelector('input[type=text]'); if (first && !first.value) first.focus();
  }

  function editSubject(id) {
    var s = state.subjects.find(function (x) { return x.id === id; });
    var isNew = !s;
    s = s || { id: uid(), name: '', color: COLORS[state.subjects.length % COLORS.length], items: [] };
    var sw = COLORS.map(function (c) {
      return '<label style="--c:' + c + '"><input type="radio" name="color" value="' + c + '"' + (c === s.color ? ' checked' : '') + '><span></span></label>';
    }).join('');
    openSheet(
      '<h3>' + (isNew ? 'Nova disciplina' : 'Editar disciplina') + '</h3>' +
      '<label class="field">Nome</label><input type="text" name="name" required maxlength="40" value="' + esc(s.name) + '" placeholder="Ex.: Geografia">' +
      '<label class="field">Cor</label><div class="swatches">' + sw + '</div>' +
      '<label class="field">Livros e materiais <span class="muted small">(um por linha)</span></label>' +
      '<textarea name="items" placeholder="Livro de Geografia&#10;Atlas&#10;Caderno">' + esc(s.items.join('\n')) + '</textarea>' +
      '<div class="sheet-actions"><button class="btn ghost" value="cancel" formnovalidate>Cancelar</button><button class="btn" value="save">Salvar</button></div>' +
      (isNew ? '' : '<button class="btn danger block" value="delete" formnovalidate style="margin-top:12px">Excluir disciplina</button>'),
      function (form, action) {
        if (action === 'delete') {
          if (!confirm('Excluir "' + s.name + '"? Ela também sai da sua semana.')) return false;
          state.subjects = state.subjects.filter(function (x) { return x.id !== s.id; });
          for (var d = 0; d < 7; d++) state.week[d] = state.week[d].filter(function (x) { return x !== s.id; });
          save(); render(); toast('Disciplina excluída'); return;
        }
        var name = form.name.value.trim(); if (!name) return false;
        s.name = name;
        s.color = (form.querySelector('input[name=color]:checked') || {}).value || s.color;
        s.items = form.items.value.split('\n').map(function (x) { return x.trim(); }).filter(Boolean);
        if (isNew) state.subjects.push(s);
        save(); render(); toast(isNew ? 'Disciplina criada' : 'Salvo');
      });
  }

  function editAlways() {
    openSheet(
      '<h3>Itens de todo dia</h3><p class="muted small">Entram na lista sempre que houver aula.</p>' +
      '<textarea name="items" placeholder="Estojo&#10;Garrafa de água&#10;Agenda">' + esc(state.always.join('\n')) + '</textarea>' +
      '<div class="sheet-actions"><button class="btn ghost" value="cancel">Cancelar</button><button class="btn" value="save">Salvar</button></div>',
      function (form) {
        state.always = form.items.value.split('\n').map(function (x) { return x.trim(); }).filter(Boolean);
        save(); render(); toast('Salvo');
      });
  }

  /* ---------- Aba: Semana ---------- */
  function viewSemana() {
    if (!state.subjects.length) return '<div class="card empty"><span class="big">📚</span>Primeiro cadastre suas disciplinas.<br><button class="btn ghost sm" data-act="tab" data-v="disciplinas" style="margin-top:10px">Ir para Disciplinas</button></div>';
    var opts = state.subjects.map(function (s) { return '<option value="' + s.id + '">' + esc(s.name) + '</option>'; }).join('');
    return '<p class="muted small" style="margin:4px 4px 0">Toque em ✕ para tirar uma aula e use “Adicionar aula” para incluir.</p>' +
      WEEK_ORDER.map(function (d) {
        var subs = subjectsFor(state, { getDay: function () { return d; } });
        var chips = subs.map(function (s, i) {
          return '<span class="chip" style="--c:' + s.color + '">' + esc(s.name) +
            '<button class="x" data-act="week-del" data-d="' + d + '" data-i="' + i + '" aria-label="Remover ' + esc(s.name) + '">✕</button></span>';
        }).join('');
        return '<section class="card"><div class="row spread"><h2>' + DIAS[d] + '</h2><span class="muted small">' +
          (subs.length ? subs.length + (subs.length > 1 ? ' aulas' : ' aula') : 'livre') + '</span></div>' +
          (chips ? '<div class="chips" style="margin-bottom:10px">' + chips + '</div>' : '') +
          '<select data-act="week-add" data-d="' + d + '"><option value="">+ Adicionar aula…</option>' + opts + '</select></section>';
      }).join('');
  }

  /* ---------- Aba: Lembretes ---------- */
  var isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var isStandalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

  function permissionCard() {
    if (!('Notification' in window)) {
      if (isIOS && !isStandalone) {
        return '<section class="card status"><span class="ico">📲</span><div><b>Instale o app primeiro</b><p class="muted small">No iPhone, as notificações só funcionam com o app na Tela de Início: toque em <b>Compartilhar</b> ⬆️ e depois em <b>Adicionar à Tela de Início</b>. Abra o Mochila por lá.</p></div></section>';
      }
      return '<section class="card status"><span class="ico">⚠️</span><div><b>Notificações indisponíveis</b><p class="muted small">Este navegador não suporta notificações. Use o botão “Adicionar ao calendário” abaixo.</p></div></section>';
    }
    var p = Notification.permission;
    if (p === 'granted') return '<section class="card status"><span class="ico">✅</span><div><b>Notificações ativadas</b><p class="muted small">' + nextText() + '</p></div></section>';
    if (p === 'denied') return '<section class="card status"><span class="ico">🔕</span><div><b>Notificações bloqueadas</b><p class="muted small">Libere nas configurações do navegador/app (Configurações do site → Notificações → Permitir) e volte aqui.</p></div></section>';
    return '<section class="card status"><span class="ico">🔔</span><div class="grow"><b>Ative as notificações</b><p class="muted small">Para receber os avisos no horário programado.</p>' +
      '<button class="btn sm" data-act="ask-perm" style="margin-top:10px">Ativar notificações</button></div></section>';
  }

  function nextText() {
    var ms = msUntilNext(state, new Date());
    if (ms === null) return 'Nenhum lembrete ativo.';
    var at = new Date(Date.now() + ms);
    var dia = ymd(at) === ymd(new Date()) ? 'hoje' : ymd(at) === ymd(addDays(new Date(), 1)) ? 'amanhã' : DIAS[at.getDay()].toLowerCase();
    return 'Próximo aviso: ' + dia + ' às ' + pad2(at.getHours()) + ':' + pad2(at.getMinutes()) + '.';
  }

  function viewLembretes() {
    var out = permissionCard();
    state.reminders.forEach(function (r) {
      var days = DIAS_CURTO.map(function (n, d) {
        return '<button class="' + (r.days.indexOf(d) >= 0 ? 'on' : '') + '" data-act="rem-day" data-id="' + r.id + '" data-d="' + d + '">' + n + '</button>';
      }).join('');
      out += '<section class="card reminder' + (r.on ? '' : ' off') + '">' +
        '<div class="row spread"><input type="time" class="time-big" value="' + r.time + '" data-act="rem-time" data-id="' + r.id + '">' +
        '<input type="checkbox" class="switch" data-act="rem-on" data-id="' + r.id + '"' + (r.on ? ' checked' : '') + ' aria-label="Ativar lembrete"></div>' +
        '<div class="weekdays">' + days + '</div>' +
        '<select data-act="rem-target" data-id="' + r.id + '">' +
        [['tomorrow', '📚 Aulas e livros de amanhã'], ['today', '☀️ Aulas e livros de hoje'], ['custom', '✏️ Mensagem personalizada']].map(function (o) {
          return '<option value="' + o[0] + '"' + (r.target === o[0] ? ' selected' : '') + '>' + o[1] + '</option>';
        }).join('') + '</select>' +
        (r.target === 'custom'
          ? '<label class="field">Título</label><input type="text" maxlength="60" data-act="rem-title" data-id="' + r.id + '" value="' + esc(r.title) + '" placeholder="Ex.: Fazer a lição de casa">' +
            '<label class="field">Mensagem</label><input type="text" maxlength="160" data-act="rem-text" data-id="' + r.id + '" value="' + esc(r.text) + '" placeholder="Ex.: Revisar para a prova de Ciências">'
          : '') +
        '<div class="row spread" style="margin-top:12px"><span class="muted small">' +
        (r.target === 'tomorrow' ? 'Avisa o que levar no dia seguinte.' : r.target === 'today' ? 'Avisa o que levar no mesmo dia.' : '') +
        '</span><button class="icon-btn" data-act="rem-del" data-id="' + r.id + '" aria-label="Excluir lembrete">🗑️</button></div></section>';
    });
    out += '<div class="fab-row"><button class="btn block" data-act="rem-new">+ Novo lembrete</button></div>';
    out += '<section class="card"><h2>Ferramentas</h2><div class="row wrap">' +
      '<button class="btn ghost sm" data-act="test">🔔 Testar notificação</button>' +
      '<button class="btn ghost sm" data-act="ics">📅 Adicionar ao calendário</button></div>' +
      '<div class="notice"><details><summary>Como os avisos funcionam?</summary>' +
      '<ul><li>Com o app <b>aberto ou em segundo plano</b>, o aviso chega na hora exata.</li>' +
      '<li>Com o app <b>fechado</b>, o Android (Chrome, app instalado) verifica de tempos em tempos; o aviso pode chegar com algum atraso. Se passou do horário, ele aparece ao abrir o app (até 3h depois).</li>' +
      '<li>Para alarme <b>garantido</b> mesmo com o celular bloqueado, use <b>📅 Adicionar ao calendário</b>: cria eventos semanais com alarme no app de calendário do celular, com a lista de aulas e livros de cada dia. Refaça se mudar sua semana.</li></ul></details></div></section>';
    out += '<section class="card"><h2>Backup</h2><p class="muted small" style="margin-top:0">Seus dados ficam só neste aparelho.</p><div class="row wrap">' +
      '<button class="btn ghost sm" data-act="export">⬇️ Exportar</button>' +
      '<label class="btn ghost sm">⬆️ Importar<input type="file" accept="application/json,.json" data-act="import" hidden></label>' +
      '<button class="btn danger sm" data-act="reset">Apagar tudo</button></div></section>';
    return out;
  }

  /* ---------- Notificações ---------- */
  function showNotification(msg, tag) {
    if (!('Notification' in window) || Notification.permission !== 'granted') return Promise.resolve();
    var opts = { body: msg.body, tag: tag, icon: 'icon-192.png', badge: 'icon-192.png', data: { url: './' } };
    if ('serviceWorker' in navigator) {
      return navigator.serviceWorker.getRegistration().then(function (reg) {
        if (reg) return reg.showNotification(msg.title, opts);
        new Notification(msg.title, opts);
      });
    }
    new Notification(msg.title, opts);
    return Promise.resolve();
  }

  var timer = null;
  function scheduleNext() {
    clearTimeout(timer);
    var ms = msUntilNext(state, new Date());
    if (ms !== null) timer = setTimeout(checkNow, Math.min(ms + 500, 2147483000));
  }
  function checkNow() {
    return DB.set('state', state).then(function () { return runDueReminders(showNotification); })
      .catch(function () {}).then(scheduleNext);
  }

  function setupBackground() {
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.ready.then(function (reg) {
      if (!reg.periodicSync) return;
      var go = function () { return reg.periodicSync.register('lembretes', { minInterval: 15 * 60 * 1000 }).catch(function () {}); };
      if (navigator.permissions) {
        navigator.permissions.query({ name: 'periodic-background-sync' }).then(function (st) { if (st.state === 'granted') go(); }).catch(go);
      } else go();
    });
  }

  /* ---------- Calendário (.ics) ---------- */
  function icsEscape(s) { return String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n'); }
  function fold(line) {
    var enc = new TextEncoder(), out = [], cur = '', bytes = 0;
    Array.from(line).forEach(function (ch) {
      var b = enc.encode(ch).length;
      if (bytes + b > 73) { out.push(cur); cur = ' '; bytes = 1; }
      cur += ch; bytes += b;
    });
    out.push(cur);
    return out.join('\r\n');
  }
  function stamp(d, utc) {
    if (utc) return d.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
    return '' + d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate()) + 'T' + pad2(d.getHours()) + pad2(d.getMinutes()) + '00';
  }
  function buildICS() {
    var BYDAY = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'], now = new Date(), n = 0;
    var L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Mochila//Agenda Escolar//PT-BR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:Mochila'];
    state.reminders.forEach(function (r) {
      if (!r.on) return;
      r.days.forEach(function (d) {
        var start = reminderAt(r, addDays(now, (d - now.getDay() + 7) % 7));
        var msg = buildMessage(state, r, start, { notes: false });
        if (!msg) return;
        n++;
        L.push('BEGIN:VEVENT', 'UID:' + r.id + '-' + d + '@mochila', 'DTSTAMP:' + stamp(now, true), 'DTSTART:' + stamp(start),
          'DURATION:PT5M', 'RRULE:FREQ=WEEKLY;BYDAY=' + BYDAY[d], 'SUMMARY:' + icsEscape(msg.title), 'DESCRIPTION:' + icsEscape(msg.body),
          'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + icsEscape(msg.title), 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT');
      });
    });
    L.push('END:VCALENDAR');
    return n ? L.map(fold).join('\r\n') + '\r\n' : null;
  }
  function download(name, text, type) {
    var url = URL.createObjectURL(new Blob([text], { type: type }));
    var a = document.createElement('a'); a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }

  /* ---------- Eventos ---------- */
  function rem(id) { return state.reminders.find(function (r) { return r.id === id; }); }

  document.addEventListener('click', function (e) {
    var tb = e.target.closest('.tabs button');
    if (tb) { tab = tb.dataset.tab; render(); window.scrollTo(0, 0); return; }
    var el = e.target.closest('[data-act]');
    if (!el || el.tagName === 'SELECT' || el.type === 'time' || el.type === 'text' || el.type === 'file') return;
    var act = el.dataset.act, r;
    switch (act) {
      case 'tab': tab = el.dataset.v; render(); break;
      case 'offset': offset = +el.dataset.v; render(); break;
      case 'check': {
        var key = ymd(addDays(new Date(), offset)), c = state.checks[key] = state.checks[key] || {};
        c[el.dataset.k] = el.checked; save();
        if (navigator.vibrate && el.checked) navigator.vibrate(15);
        render(); break;
      }
      case 'uncheck': delete state.checks[ymd(addDays(new Date(), offset))]; save(); render(); break;
      case 'del-note': {
        var k2 = ymd(addDays(new Date(), offset));
        state.notes[k2] = (state.notes[k2] || []).filter(function (x) { return x !== el.dataset.k; });
        save(); render(); break;
      }
      case 'new-subject': editSubject(null); break;
      case 'edit-subject': editSubject(el.dataset.id); break;
      case 'edit-always': editAlways(); break;
      case 'week-del': state.week[el.dataset.d].splice(+el.dataset.i, 1); save(); render(); break;
      case 'ask-perm':
        Notification.requestPermission().then(function (p) {
          if (p === 'granted') { setupBackground(); toast('Notificações ativadas! 🎉'); }
          render();
        }); break;
      case 'rem-day':
        r = rem(el.dataset.id); var d = +el.dataset.d, i = r.days.indexOf(d);
        if (i >= 0) r.days.splice(i, 1); else r.days.push(d);
        r.days.sort(); save(); render(); break;
      case 'rem-on': r = rem(el.dataset.id); r.on = el.checked; save(); render(); break;
      case 'rem-del':
        if (confirm('Excluir este lembrete?')) { state.reminders = state.reminders.filter(function (x) { return x.id !== el.dataset.id; }); save(); render(); }
        break;
      case 'rem-new':
        state.reminders.push({ id: uid(), time: '19:00', days: [0, 1, 2, 3, 4], target: 'tomorrow', on: true, title: '', text: '' });
        save(); render(); toast('Lembrete criado'); break;
      case 'test': {
        if (!('Notification' in window) || Notification.permission !== 'granted') { toast('Ative as notificações primeiro'); break; }
        var msg = buildMessage(state, { target: 'tomorrow' }, new Date()) || { title: '🎒 Mochila', body: 'Tudo certo! As notificações estão funcionando.' };
        showNotification(msg, 'teste-' + Date.now()); toast('Notificação enviada'); break;
      }
      case 'ics': {
        var ics = buildICS();
        if (!ics) { toast('Nenhum lembrete ativo com conteúdo'); break; }
        download('mochila-lembretes.ics', ics, 'text/calendar'); toast('Abra o arquivo para importar no calendário'); break;
      }
      case 'export':
        download('mochila-backup-' + ymd(new Date()) + '.json', JSON.stringify(state, null, 2), 'application/json'); break;
      case 'reset':
        if (confirm('Apagar todas as disciplinas, horários e lembretes? Isso não pode ser desfeito.')) {
          state = normalize({ subjects: [], week: {}, always: [], reminders: [], notes: {}, checks: {} });
          save(); render(); toast('Dados apagados');
        }
        break;
    }
  });

  document.addEventListener('change', function (e) {
    var el = e.target, act = el.dataset && el.dataset.act, r;
    if (!act) return;
    if (act === 'week-add' && el.value) { state.week[el.dataset.d].push(el.value); save(); render(); }
    else if (act === 'rem-time' && el.value) { rem(el.dataset.id).time = el.value; save(); render(); toast('Horário salvo'); }
    else if (act === 'rem-target') { rem(el.dataset.id).target = el.value; save(); render(); }
    else if (act === 'rem-title') { rem(el.dataset.id).title = el.value.trim(); save(); }
    else if (act === 'rem-text') { rem(el.dataset.id).text = el.value.trim(); save(); }
    else if (act === 'import' && el.files[0]) {
      el.files[0].text().then(function (t) {
        var s = JSON.parse(t);
        if (!s || !Array.isArray(s.subjects)) throw new Error();
        state = normalize(s); save(); render(); toast('Backup importado');
      }).catch(function () { toast('Arquivo inválido'); });
    }
  });

  document.addEventListener('submit', function (e) {
    var f = e.target;
    if (f.dataset.form !== 'note') return;
    e.preventDefault();
    var v = f.n.value.trim(); if (!v) return;
    var key = ymd(addDays(new Date(), offset));
    (state.notes[key] = state.notes[key] || []).push(v);
    save(); render(); toast('Item adicionado');
  });

  document.addEventListener('visibilitychange', function () { if (!document.hidden) { render(); checkNow(); } });
  function net() { $('#offline').hidden = navigator.onLine; }
  window.addEventListener('online', net); window.addEventListener('offline', net);

  /* ---------- Início ---------- */
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').then(function () { setupBackground(); }).catch(function () {});
  }
  net(); render(); save(); checkNow();
  setInterval(checkNow, 60 * 1000);
})();
