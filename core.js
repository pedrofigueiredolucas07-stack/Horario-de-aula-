/* Lógica compartilhada entre a página (app.js) e o service worker (sw.js). */
var DIAS = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];
var DIAS_CURTO = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
var GRACE_MS = 3 * 60 * 60 * 1000; // lembrete atrasado em até 3h ainda é enviado

function pad2(n) { return String(n).padStart(2, '0'); }
function ymd(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
function addDays(d, n) { var x = new Date(d); x.setDate(x.getDate() + n); return x; }

function subjectsFor(state, date) {
  var ids = (state.week && state.week[date.getDay()]) || [];
  return ids.map(function (id) { return state.subjects.find(function (s) { return s.id === id; }); })
            .filter(Boolean);
}

/* Itens para levar numa data: itens das disciplinas + itens de todo dia + extras daquela data. */
function itemsFor(state, date, opts) {
  opts = opts || {};
  var subs = subjectsFor(state, date), seen = {}, out = [];
  function add(name, extra) {
    var n = String(name || '').trim(), k = n.toLowerCase();
    if (!n || seen[k]) return;
    seen[k] = 1;
    out.push(Object.assign({ name: n, key: k }, extra));
  }
  subs.forEach(function (s) { (s.items || []).forEach(function (it) { add(it, { subject: s.name, color: s.color }); }); });
  if (subs.length) (state.always || []).forEach(function (it) { add(it, { always: true }); });
  if (opts.notes !== false) ((state.notes || {})[ymd(date)] || []).forEach(function (it) { add(it, { note: true }); });
  return out;
}

/* Monta o texto da notificação. Retorna null se não houver nada a avisar. */
function buildMessage(state, r, now, opts) {
  if (r.target === 'custom') {
    if (!r.title && !r.text) return null;
    return { title: r.title || 'Lembrete', body: r.text || '' };
  }
  var date = r.target === 'today' ? now : addDays(now, 1);
  var subs = subjectsFor(state, date);
  var items = itemsFor(state, date, opts);
  if (!subs.length && !items.length) return null;
  var quando = r.target === 'today' ? 'Hoje' : 'Amanhã';
  var body = subs.length ? 'Aulas: ' + subs.map(function (s) { return s.name; }).join(', ') : 'Sem aulas cadastradas.';
  if (items.length) body += '\nLevar: ' + items.map(function (i) { return i.name; }).join(', ');
  return { title: '🎒 ' + quando + ' (' + DIAS[date.getDay()].toLowerCase() + ')', body: body };
}

function reminderAt(r, base) {
  var hm = (r.time || '00:00').split(':').map(Number);
  var at = new Date(base); at.setHours(hm[0], hm[1] || 0, 0, 0);
  return at;
}

/* Lembretes que já deveriam ter disparado hoje e ainda não dispararam. */
function dueReminders(state, now, fired) {
  var out = [];
  (state.reminders || []).forEach(function (r) {
    if (!r.on || (r.days || []).indexOf(now.getDay()) < 0) return;
    var diff = now - reminderAt(r, now);
    if (diff < 0 || diff > GRACE_MS) return;
    var key = ymd(now) + 'T' + r.time;
    if (fired[r.id] === key) return;
    out.push({ r: r, key: key });
  });
  return out;
}

/* Milissegundos até o próximo lembrete (ou null). */
function msUntilNext(state, now) {
  var best = null;
  (state.reminders || []).forEach(function (r) {
    if (!r.on) return;
    for (var i = 0; i < 8; i++) {
      var d = addDays(now, i);
      if ((r.days || []).indexOf(d.getDay()) < 0) continue;
      var t = reminderAt(r, d) - now;
      if (t > 0) { if (best === null || t < best) best = t; break; }
    }
  });
  return best;
}

/* Dispara os lembretes pendentes. Usado pela página e pelo service worker. */
function runDueReminders(showFn) {
  return Promise.all([DB.get('state'), DB.get('fired')]).then(function (v) {
    var state = v[0], fired = v[1] || {};
    if (!state) return 0;
    var now = new Date(), due = dueReminders(state, now, fired), jobs = [];
    due.forEach(function (d) {
      fired[d.r.id] = d.key;
      var msg = buildMessage(state, d.r, now);
      if (msg) jobs.push(showFn(msg, d.key));
    });
    if (!due.length) return 0;
    return DB.set('fired', fired).then(function () { return Promise.all(jobs); }).then(function () { return jobs.length; });
  });
}
