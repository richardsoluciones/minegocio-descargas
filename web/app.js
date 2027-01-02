/* Interfaz de Mi Negocio */
(function () {
  'use strict';
  var C = window.Core, KEY = 'miquiosco';
  var root = document.getElementById('app');
  var S = load();
  if (S) C.migrate(S);
  var ui = { dialog: null, tab: 'inicio', cart: {}, paying: false, paid: '', msg: '', err: '', pending: null, edit: '', form: {}, q: '', searching: false, about: false, sumOff: 0, sumDay: 0, pinSetup: false, restore: null, lic: false };
  var I = window.ICONS;

  function load() {
    try { return JSON.parse(localStorage.getItem(KEY)); } catch (e) { return null; }
  }
  function save() {
    if (S) localStorage.setItem(KEY, JSON.stringify(S));
  }
  function ic(name, kind) {
    var body = kind === 'cat' ? I.cat[name] : I[kind || 'ui'][name];
    return '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + body + '</svg>';
  }
  function catIc(name) { return ic(C.catNumber(name), 'cat'); }
  function plain(t) { return String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); }
  function matches(p) { return !ui.q || plain(p.name).indexOf(plain(ui.q)) >= 0; }
  function when(t) { return new Date(t).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' }); }
  function dayName(t) { return new Date(t).toLocaleDateString('es', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }); }
  function header(title, search) {
    return '<header class="top"><img src="logo.png" alt="" width="44" height="44"><div><small>Mi Negocio</small><h1>' + title + '</h1></div>' +
      '<div class="tools">' + (search ? '<button class="round" data-act="search" aria-label="Buscar">' + ic('search') + '</button>' : '') +
      '<button class="round" data-act="about" aria-label="Acerca de">' + ic('info') + '</button></div></header>' +
      (search && ui.searching ? '<input class="search" data-q type="search" placeholder="Buscar producto" aria-label="Buscar producto" value="' + esc(ui.q) + '">' : '');
  }
  function esc(v) {
    return String(v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function num(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0'); }
  function money(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0') + '\u00a0CUP'; }
  function f(name) { return esc(ui.form[name] || ''); }
  function input(name, label, type, icon) {
    return '<label><span class="lt">' + (icon ? ic(icon) : '') + label + '</span>' + '<input data-f="' + name + '" type="' + (type || 'text') + '"' +
      (type === 'number' ? ' inputmode="numeric" min="0"' : '') + ' value="' + f(name) + '"></label>';
  }
  function btn(act, label, cls, arg) {
    return '<button class="' + (cls || '') + '" data-act="' + act + '"' + (arg !== undefined ? ' data-arg="' + esc(arg) + '"' : '') + '>' + label + '</button>';
  }
  function row(a, b, cls) { return '<div class="row ' + (cls || '') + '"><span>' + a + '</span><strong>' + b + '</strong></div>'; }
  function card(html) { return '<div class="card">' + html + '</div>'; }
  function cats() {
    var list = ['Bebidas', 'Cárnicos', 'Granos', 'Confituras'];
    S.products.forEach(function (p) { if (list.indexOf(p.cat) < 0) list.push(p.cat); });
    return list;
  }
  function fileButton(label) {
    return '<label class="file">' + label + '<input type="file" data-file></label>';
  }

  function download(name, text) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'application/octet-stream' }));
    a.download = name;
    a.click();
  }
  // En la versión web (iPhone) se abre el menú de compartir del sistema; si no se puede, se descarga.
  function share(name, text) {
    if (window.Android) { window.Android.shareFile(name, text); return; }
    if (window.MN_WEB && navigator.canShare && navigator.share) {
      try {
        var file = new File([text], name, { type: 'text/plain' });
        if (navigator.canShare({ files: [file] })) {
          navigator.share({ files: [file], title: name }).catch(function (e) { if (!e || e.name !== 'AbortError') download(name, text); });
          return;
        }
      } catch (e) { /* cae a la descarga */ }
    }
    download(name, text);
  }
  // Ventanas propias (sin el "La página dice"): redondeadas y solo con el texto informativo.
  function ask(text, fn) {
    ui.dialog = { text: text, buttons: [{ label: 'Cancelar', cls: 'outline' }, { label: 'Aceptar', cls: 'primary', fn: fn }] };
  }
  function inform(text) { ui.dialog = { text: text, buttons: [{ label: 'Aceptar', cls: 'primary' }] }; }
  function dialogHtml() {
    return '<div class="modal dialog" role="alertdialog" aria-modal="true"><div class="box"><p class="dtext">' + esc(ui.dialog.text) + '</p><div class="two">' +
      ui.dialog.buttons.map(function (b, i) { return '<button class="' + b.cls + '" data-act="dlg" data-arg="' + i + '">' + esc(b.label) + '</button>'; }).join('') + '</div></div></div>';
  }
  // Guarda el archivo en el teléfono (Descargas/MiNegocio) y ofrece enviarlo.
  function deliver(name, text, title) {
    var where = window.Android ? window.Android.saveFile(name, text) : 'Descargas/MiNegocio/' + name;
    if (window.MN_WEB) {
      ui.dialog = {
        text: title + '. Toca «Enviar archivo» para mandarlo por WhatsApp o guardarlo en Archivos.',
        buttons: [{ label: 'Listo', cls: 'outline' }, { label: 'Enviar archivo', cls: 'primary', fn: function () { share(name, text); } }]
      };
      return '';
    }
    ui.dialog = {
      text: where ? title + ' y guardado en el teléfono:\n' + where : title + ', pero no se pudo guardar en el teléfono. Envíalo ahora.',
      buttons: [{ label: 'Listo', cls: 'outline' }, { label: 'Enviar archivo', cls: 'primary', fn: function () { share(name, text); } }]
    };
    return where;
  }
  function fileName(prefix, who) {
    var d = new Date();
    var stamp = d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate() + '-' + d.getHours() + d.getMinutes();
    return prefix + '-' + who.normalize('NFD').replace(/[^A-Za-z0-9]/g, '') + '-' + stamp + '.miq';
  }

  /* ---------- Pantallas ---------- */


  function pinBox(name, label) {
    return '<label><span class="lt">' + ic('save') + label + '</span><input data-f="' + name + '" type="password" inputmode="numeric" maxlength="6" autocomplete="off" value="' + f(name) + '"></label>';
  }
  function pinSetup() {
    var change = !!(S && S.backupPin);
    return header(change ? 'Cambiar PIN' : 'Crear PIN de la copia') +
      card('<p>La copia de seguridad guarda todo tu negocio en un archivo. Para que nadie más pueda verlo, se cierra con un PIN de <strong>6 números</strong>.</p>' +
        pinBox('pin1', 'PIN (6 números)') + pinBox('pin2', 'Repite el PIN')) +
      '<div class="alert warn" role="note"><strong>Importante:</strong> si pierdes o olvidas este PIN, la copia <strong>no se podrá recuperar</strong>. Nadie puede abrirla sin él, ni siquiera el autor de la app. Anótalo en un lugar seguro.</div>' +
      btn('savePin', 'Guardar PIN y crear copia', 'primary big') + btn('cancelPin', 'Cancelar', 'outline');
  }
  function restoreScreen() {
    var r = ui.restore;
    return '<div class="hello"><img src="splash.png" alt="Mi Negocio" width="150"></div><h1>Restaurar copia</h1>' +
      card('<strong>' + esc(r.business || 'Negocio') + '</strong><div class="muted">' + (r.role === 'seller' ? 'Vendedor' : r.role === 'owner' ? 'Dueño' : 'Administrador') + (r.time ? ' · ' + esc(dayName(r.time) + ' ' + when(r.time)) : '') + '</div>') +
      card(pinBox('rpin', 'PIN de la copia')) +
      (S ? '<div class="alert warn" role="note">Esto <strong>reemplaza todo</strong> lo que hay ahora en este teléfono por lo de la copia.</div>' : '') +
      btn('doRestore', 'Restaurar', 'primary big') + btn('cancelRestore', 'Cancelar', 'outline');
  }
  function restoreButton(label) {
    return '<label class="file">' + label + '<input type="file" data-restore></label>';
  }


  function licenseLine() {
    return S.license ? (S.license.type === 'dependencia' ? 'Licencia de dependencia' : 'Licencia activa') + ' · hasta ' + S.license.limit + ' vendedores' : '';
  }
  function licenseScreen() {
    var ended = !!C.blocked(S, Date.now());
    return header('Licencia') +
      card('<strong>' + esc(S.business || 'Tu negocio') + '</strong><div class="muted">Código de tu negocio</div><div class="biz">' + esc(C.bizCode(S)) + '</div>') +
      (S.license ? '<div class="ok">' + esc(licenseLine()) + '</div>' : '<p>' + (ended ? 'La prueba terminó. ' : '') + 'Para activar la licencia, envía el código de tu negocio a <strong>' + esc(C.AUTHOR.name) + '</strong> por WhatsApp: <strong>' + esc(C.AUTHOR.phone) + '</strong>. Te devolverá un código de activación.</p>') +
      card('<label><span class="lt">' + ic('tag') + (S.license ? 'Código nuevo (para ampliar)' : 'Código de activación') + '</span><textarea data-f="lcode" rows="4" autocomplete="off" autocapitalize="characters" spellcheck="false">' + f('lcode') + '</textarea></label>') +
      btn('doActivate', 'Activar', 'primary big') + btn('cancelLic', 'Volver', 'outline');
  }

  function welcome() {
    return '<div class="hello"><img src="splash.png" alt="Mi Negocio" width="200"></div><h1>Bienvenido</h1><p>¿Cómo vas a usar este teléfono?</p>' +
      btn('beAdmin', 'Soy el administrador', 'primary big') + btn('beSeller', 'Soy vendedor', 'outline big') + btn('beOwner', 'Soy el dueño', 'outline big') + btn('beSolo', 'Trabajo solo', 'outline big') +
      '<p class="muted center">¿Cambiaste de teléfono?</p>' + restoreButton('Restaurar copia de seguridad');
  }

  function sellerLoad() {
    var p = ui.pending;
    var html = header(S.products.length ? 'Actualizar inventario' : 'Cargar inventario');
    if (!p) return html + '<p>Elige el archivo que te envió el administrador.</p>' + fileButton('Elegir archivo');
    return html + card('<strong>' + esc(p.data.business) + '</strong><div>Para: ' + esc(p.data.name) + '</div><div class="ok">Archivo verificado</div>') +
      card('<h2>Lo que cambia</h2>' + (p.changes.length ? p.changes.map(function (c) { return '<div>' + esc(c) + '</div>'; }).join('') : '<div>Sin cambios en productos.</div>')) +
      btn('apply', 'Aplicar cambios', 'primary big') + btn('discard', 'Cancelar', 'outline');
  }

  function lowCard(list) {
    var low = C.lowStock(list);
    if (!low.length) return '';
    return card('<h2>Se está acabando</h2>' + low.map(function (p) { return row(catIc(p.cat) + ' ' + esc(p.name), 'quedan ' + esc(C.stockText(p)), 'warn'); }).join(''));
  }

  function sellerHome() {
    var t = C.totals(S), why = C.blocked(S, Date.now());
    if (!S.open) return header('Inicio') + card('<strong>' + esc(S.business) + '</strong><div class="muted">Turno de ' + esc(S.name) + '</div>') +
      (why ? '<div class="alert">' + why + '</div>' : '') + openCard() + btn('tab', 'Cargar actualización', 'outline', 'cargar');
    return header('Inicio') + card('<strong>' + esc(S.business) + '</strong><div class="muted">Turno de ' + esc(S.name) + ' · caja abierta desde las ' + when(S.openTime) + '</div>') +
      (why ? '<div class="alert">' + why + '</div>' : '') +
      card('<div class="muted">Vendido en este turno</div><div class="total">' + money(t.cash) + '</div><div class="muted">En efectivo · por transferencia ' + money(t.transfer) + '</div>') +
      btn('tab', 'Nueva venta', 'gold big', 'vender') + lowCard(S.products) +
      btn('tab', 'Cargar actualización', 'outline', 'cargar');
  }

  function cartTiles() { return C.tiles(S.products); }
  function cartTotal() {
    return cartTiles().reduce(function (a, t) { return a + (ui.cart[t.key] || 0) * t.price; }, 0);
  }
  // Unidades base que el carrito ya pide de un producto.
  function baseNeed(pid) {
    return cartTiles().reduce(function (a, t) { return a + (t.pid === pid ? (ui.cart[t.key] || 0) * t.factor : 0); }, 0);
  }

  function changeText(total) {
    if (!ui.paid) return '—';
    var d = Number(ui.paid) - total;
    return d >= 0 ? money(d) : 'Faltan ' + money(-d);
  }

  function cartLines() {
    var lines = cartTiles().filter(function (t) { return ui.cart[t.key]; }).map(function (t) {
      var n = ui.cart[t.key], more = t.product.stock - baseNeed(t.pid) >= t.factor;
      return '<div class="line"><span class="lname">' + esc(t.name) + '</span>' +
        '<span class="qty"><button class="round sm" data-act="dec" data-arg="' + t.key + '" aria-label="Quitar uno de ' + esc(t.name) + '">' + ic('minus') + '</button><b>' + n + '</b>' +
        '<button class="round sm" data-act="add" data-arg="' + t.key + '" aria-label="Agregar uno de ' + esc(t.name) + '"' + (more ? '' : ' disabled') + '>' + ic('plus') + '</button></span>' +
        '<span class="sub">' + money(n * t.price) + '</span></div>';
    }).join('');
    return lines ? '<div class="lines">' + lines + '</div>' : '';
  }

  function openCard() {
    return card('<h2>' + ic('caja', 'nav') + 'Caja cerrada</h2><p class="muted">Abre la caja para vender. Se anota la fecha de hoy: ' + esc(dayName(Date.now())) + '.</p>' +
      input('openFund', 'Fondo inicial (el dinero con que empiezas)', 'number', 'coins') + btn('openShift', 'Abrir caja', 'primary big'));
  }

  function sellerSell() {
    if (!S.open) return header('Vender') + openCard();
    var total = cartTotal();
    var grid = cartTiles().filter(function (t) { return matches(t.product); }).map(function (t) {
      var p = t.product, n = ui.cart[t.key] || 0, left = p.stock - baseNeed(p.id), count = Math.floor(left / t.factor);
      return '<button class="product" data-act="add" data-arg="' + t.key + '"' + (count <= 0 ? ' disabled' : '') + '>' +
        '<span class="pname">' + catIc(p.cat) + '<span>' + esc(t.name) + (n ? ' <b>× ' + n + '</b>' : '') + '</span></span><span class="price">' + money(t.price) + (t.factor > 1 ? ' <small class="per">(' + t.factor + ' ' + C.pl(t.unit, t.factor) + ')</small>' : ' <small class="per">por ' + esc(t.unit) + '</small>') + '</span>' +
        '<span class="left' + (left <= p.min ? ' warn' : '') + '">' + (left <= p.min ? 'Poco: ' : '') + 'quedan ' + count + ' ' + esc(C.pl(t.presName, count)) + '</span></button>';
    }).join('');
    var pay = ui.paying
      ? '<label>Paga con (opcional)<input id="paid" data-paid type="number" inputmode="numeric" value="' + esc(ui.paid) + '"></label>' +
        '<div class="row"><span>Vuelto</span><strong id="change">' + changeText(total) + '</strong></div>' +
        '<div class="two">' + btn('back', 'Volver', 'outline') + btn('cash', 'Cobrar', 'primary') + '</div>'
      : '<div class="three pays">' + btn('pay', 'Efectivo', 'primary') + btn('transfer', 'Transferencia', 'outline') + btn('fiar', 'Fiar', 'outline') + '</div>';
    if (ui.fiando) pay = fiarForm();
    return header('Vender', true) + '<div class="grid">' + (grid || '<p>No hay productos con ese nombre.</p>') + '</div>' +
      '<div class="paybar">' + cartLines() + '<div class="row"><span>' + (Object.keys(ui.cart).length ? btn('clear', 'Vaciar', 'small') : esc(ui.msg || '')) + '</span><span class="total">' + money(total) + '</span></div>' + pay + '</div>';
  }

  // Venta fiada: el cliente se lleva la mercancía y paga después. No entra al cajón.
  function fiarForm() {
    var known = C.sellerClients(S);
    var sel = known.length ? '<label><span class="lt">' + ic('user') + 'Cliente que ya conoces</span><select data-f="fclient"><option value="">Cliente nuevo</option>' + known.map(function (c) {
      return '<option value="' + esc(c.id) + '"' + (ui.form.fclient === c.id ? ' selected' : '') + '>' + esc(c.name) + (c.balance > 0 ? ' (debe ' + money(c.balance) + ')' : '') + '</option>';
    }).join('') + '</select></label>' : '';
    return '<p class="muted">Fiado: ' + money(cartTotal()) + '. No entra al cajón hasta que el cliente pague.</p>' + sel +
      input('fname', 'Nombre del cliente', 'text', 'user') + input('fphone', 'Teléfono (opcional)', 'tel', 'phone') +
      '<div class="two">' + btn('back', 'Volver', 'outline') + btn('fiarOk', 'Anotar fiado', 'primary') + '</div>';
  }

  function totalOf(list) { return list.reduce(function (a, c) { return a + c.balance; }, 0); }

  // Pestaña Fiados del vendedor (y del que trabaja solo).
  function fiadosSeller() {
    var list = C.sellerClients(S).filter(function (c) { return c.balance > 0; });
    var cobros = (S.cobros || []).map(function (c) {
      return row(esc(c.client.name), money(c.amount) + ' ' + btn('delCobro', 'Quitar', 'small', c.id));
    }).join('');
    var debts = list.length ? list.map(function (c) {
      return row(esc(c.name) + (c.phone ? ' <span class="muted">' + esc(c.phone) + '</span>' : ''), money(c.balance));
    }).join('') + row('Total que te deben', money(totalOf(list)), 'ok') : '<p class="muted">Nadie te debe por ahora.</p>';
    var cobrar = !list.length ? '' : S.open
      ? card('<h2>' + ic('coins') + 'Cobrar a un cliente</h2><label><span class="lt">' + ic('user') + 'Cliente</span><select data-f="cclient"><option value="">Elige el cliente</option>' + list.map(function (c) {
          return '<option value="' + esc(c.id) + '"' + (ui.form.cclient === c.id ? ' selected' : '') + '>' + esc(c.name) + ' (debe ' + money(c.balance) + ')</option>';
        }).join('') + '</select></label>' + input('cmonto', 'Cuánto pagó', 'number', 'coins') + btn('cobrar', 'Anotar cobro', 'primary') +
        (cobros ? '<h2>Cobros de este turno</h2>' + cobros : ''))
      : card('<p class="muted">Abre la caja en la pestaña Caja para anotar cobros: el dinero cobrado entra al cajón.</p>');
    return header('Fiados') + (ui.msg ? '<div class="ok">' + esc(ui.msg) + '</div>' : '') + card('<h2>' + ic('user') + 'Quién te debe</h2>' + debts) + cobrar;
  }

  // Libro de fiados del administrador: saldos, historial y pagos directos.
  function adminFiados() {
    var all = C.ledgerBalances(S), list = all.filter(function (c) { return c.balance > 0; });
    var open = list.filter(function (c) { return c.id === ui.client; })[0];
    var rows = list.length ? list.map(function (c) {
      return '<div class="row' + (c.id === ui.client ? ' sel' : '') + '"><span>' + esc(c.name) + (c.phone ? ' <span class="muted">' + esc(c.phone) + '</span>' : '') + '</span><strong>' + money(c.balance) + ' ' +
        btn('client', c.id === ui.client ? 'Cerrar' : 'Ver', 'small', c.id) + '</strong></div>';
    }).join('') + row('Total que te deben', money(totalOf(list)), 'ok') : '<p class="muted">Nadie debe nada. Los fiados aparecen aquí cuando cargues el cierre del vendedor que los anotó.</p>';
    var detail = '';
    if (open) {
      detail = card('<h2>' + esc(open.name) + '</h2>' + C.movements(S, open.id).slice(0, 30).map(function (e) {
        return row((e.type === 'fiado' ? 'Fiado' : 'Pagó') + ' <span class="muted">' + esc(dayName(e.time) + ' ' + when(e.time) + (e.name ? ' · ' + e.name : '')) + '</span>', (e.type === 'fiado' ? '' : '− ') + money(e.amount), e.type === 'fiado' ? '' : 'ok');
      }).join('') + '<h2>Pago directo</h2><p class="muted">Pagó contigo, no en la caja de un vendedor.</p>' + input('dmonto', 'Cuánto pagó', 'number', 'coins') + btn('payDirect', 'Anotar pago', 'primary'));
    }
    return header('Fiados') + (ui.msg ? '<div class="ok">' + esc(ui.msg) + '</div>' : '') + card('<h2>' + ic('user') + 'Quién te debe</h2>' + rows) + detail;
  }

  function bills() {
    return C.BILLS.concat(S.extraBills).sort(function (a, b) { return a - b; });
  }

  function diffLine(d) {
    return d === 0 ? '<div class="row ok"><span>Cuadra</span></div>'
      : row(d > 0 ? 'Sobra' : 'Falta', money(Math.abs(d)), d > 0 ? 'ok' : 'warn');
  }

  // Producto dañado o perdido: baja la existencia y no tiene nada que ver con el dinero de la caja.
  function wasteCard() {
    var prods = S.products.slice().sort(function (a, b) { return a.name.localeCompare(b.name, 'es'); });
    var list = (S.wastes || []).map(function (w) {
      return row(esc(w.name) + ' <span class="muted">' + w.qty + ' ' + C.pl(w.unit, w.qty) + ' · ' + esc(w.reason) + '</span>', btn('delWaste', 'Quitar', 'small', w.id));
    }).join('');
    var sel = '<label><span class="lt">' + ic('tag') + 'Producto</span><select data-f="wproduct"><option value="">Elige el producto</option>' + prods.map(function (p) {
      return '<option value="' + p.id + '"' + (ui.form.wproduct === p.id ? ' selected' : '') + '>' + esc(p.name) + ' (' + p.stock + ' ' + C.pl(p.unit, p.stock) + ')</option>';
    }).join('') + '</select></label>';
    var why = '<label><span class="lt">' + ic('warn') + 'Motivo</span><select data-f="wreason">' + C.WASTE_REASONS.map(function (r) {
      return '<option' + (ui.form.wreason === r ? ' selected' : '') + '>' + r + '</option>';
    }).join('') + '</select></label>';
    return card('<h2>' + ic('warn') + 'Producto dañado o perdido</h2><p class="muted">Se rompió, venció o se perdió. Baja la existencia; no mueve dinero de la caja.</p>' + list +
      sel + input('wqty', 'Cuántas unidades', 'number') + why + btn('addWaste', 'Anotar producto dañado', 'outline'));
  }

  function sellerBox() {
    if (!S.open) return header('Cierre de caja') + openCard() +
      (S.lastFile ? card('<h2>Último cierre</h2><div class="muted">' + esc(S.lastName || '') + '</div><div class="muted">' + esc(S.lastWhere || '') + '</div>' + btn('resend', 'Enviar o guardar de nuevo', 'primary')) : '');
    var t = C.totals(S);
    var shown = bills().filter(function (b) { return ui.allBills || S.hiddenBills.indexOf(b) < 0; });
    var count = shown.map(function (b) {
      var hidden = S.hiddenBills.indexOf(b) >= 0;
      return '<div class="bill"><label>' + b + '<input data-bill="' + b + '" type="number" inputmode="numeric" min="0" value="' + esc(S.count[b] || '') + '"></label>' +
        (ui.allBills ? btn('hide', hidden ? 'Mostrar' : 'Ocultar', 'small', b) : '') + '</div>';
    }).join('');
    return header('Cierre de caja') +
      card('<label>Fondo inicial<input data-fund type="number" inputmode="numeric" value="' + esc(S.fund || '') + '"></label>') +
      card('<h2>Gastos</h2>' + S.expenses.map(function (e, i) { return row(esc(e.what), money(e.amount) + ' ' + btn('delExpense', 'Quitar', 'small', i)); }).join('') +
        input('gasto', 'Concepto') + input('monto', 'Monto', 'number') + btn('addExpense', 'Anotar gasto', 'outline')) +
      wasteCard() +
      '<p>Escribe cuántos billetes tienes de cada uno.</p><div class="bills">' + count + '</div>' +
      btn('allBills', ui.allBills ? 'Listo' : 'Elegir billetes visibles', 'small') +
      card('<div id="sum">' + boxSummary(t) + '</div>') +
      btn('close', inSolo ? 'Cerrar la caja' : 'Cerrar turno y enviar archivo', 'primary big') + btn('closeMore', inSolo ? 'Cerrar este turno: hoy abro otra vez' : 'Cerrar este turno: hoy hay otro turno', 'outline') +
      (S.lastFile ? card('<h2>Último cierre</h2><div class="muted">' + esc(S.lastName || '') + '</div><div class="muted">' + esc(S.lastWhere || '') + '</div>' + btn('resend', 'Enviar o guardar de nuevo', 'primary')) : '');
  }

  function boxSummary(t) {
    return row('Debe haber', money(t.expected)) + row('Contado', money(t.counted)) + diffLine(t.diff) +
      row('Transferencias (no van al cajón)', money(t.transfer), 'muted') +
      (t.credit ? row('Fiado (no va al cajón)', money(t.credit), 'muted') : '') +
      (t.collected ? row('Cobros de fiados (entran al cajón)', money(t.collected)) : '');
  }

  function setup() {
    var done = C.setupDone(S);
    return header('Configura tu negocio') +
      card('<label>1. Nombre del negocio<input data-business type="text" value="' + esc(S.business) + '"></label>') +
      (S.solo || S.sellers.length ? '' : card('<h2>¿Es un almacén?</h2><p class="muted">Un almacén no vende: guarda mercancía y la traslada a los locales de tu grupo. No lleva vendedores.</p>' + btn('toggleAlmacen', S.almacen ? 'Es un almacén: quitar' : 'Este negocio es un almacén', S.almacen ? 'primary' : 'outline'))) +
      (S.solo || S.almacen ? '' : card('<h2>2. Vendedores (mínimo 1)</h2>' + S.sellers.map(function (v) { return '<div>' + esc(v.name) + '</div>'; }).join('') +
        input('seller', 'Nombre del vendedor') + btn('addSeller', 'Agregar vendedor', 'outline'))) +
      card('<h2>' + (S.solo || S.almacen ? '2' : '3') + '. Productos y precios</h2><div>' + S.products.length + ' agregados</div>' + productForm() + btn('addProduct', 'Agregar producto', 'outline')) +
      (done ? '' : '<p class="muted">Las ventas están bloqueadas hasta completar los ' + (S.solo || S.almacen ? 'dos' : 'tres') + ' pasos.</p>') +
      '<button class="gold big" data-act="finish">' + (S.almacen ? 'Terminar' : 'Terminar y activar ventas') + '</button>';
  }

  function catSelect() {
    var opts = '<option value="">Selecciona una categoría...</option>' + C.GROUPS.map(function (g, gi) {
      return '<optgroup label="' + esc(g) + '">' + C.CATALOG.filter(function (c) { return c.group === gi; }).map(function (c) {
        return '<option value="' + esc(c.name) + '"' + (ui.form.cat === c.name ? ' selected' : '') + '>' + esc(c.name) + '</option>';
      }).join('') + '</optgroup>';
    }).join('');
    return '<label><span class="lt">' + ic('grid') + 'Categoría</span><select data-f="cat">' + opts + '</select></label>';
  }

  function isPacked() { return C.PACKS.indexOf(ui.form.unit) >= 0 && !!ui.form.inner; }

  // Resumen en vivo de un producto declarado en sacos, cajas...: "50 sacos = 5 000 libras · 500 CUP por libra".
  function packSummary() {
    var f = ui.form, packs = C.int(f.stock), q = C.int(f.innerQty), pr = C.int(f.innerPrice);
    if (!q || !C.int(f.price)) return 'Pon cuántas trae y el precio para ver el cálculo.';
    var total = packs * q;
    return (packs ? num(packs) + ' ' + C.pl(f.unit, packs) + ' = ' + num(total) + ' ' + C.pl(f.inner, total) + ' · ' : '') +
      'cada ' + f.unit + ' trae ' + q + ' ' + C.pl(f.inner, q) + (pr ? ' · ' + money(pr) + ' por ' + f.inner : '');
  }

  function packBlock() {
    var f = ui.form;
    if (!f.innerTouched) f.innerPrice = C.packProposal(f.price, f.innerQty) || '';
    var inner = '<label><span class="lt">' + ic('grid') + '¿Qué trae adentro?</span><select data-f="inner"><option value="">No sé (se vende entero)</option>' +
      C.SELL_UNITS.map(function (u) { return '<option value="' + u + '"' + (f.inner === u ? ' selected' : '') + '>' + u + '</option>'; }).join('') + '</select></label>';
    if (!f.inner) return inner + '<div class="three">' + input('price', 'Precio de cada ' + esc(f.unit), 'number', 'coins') + input('stock', 'Cantidad', 'number', 'file') + input('min', 'Mínimo', 'number', 'warn') + '</div>';
    return inner + input('innerQty', 'Cuántas ' + C.pl(f.inner, 2) + ' trae cada ' + esc(f.unit) + ' (estimado, lo puedes corregir)', 'number', 'file') +
      input('price', 'Precio de cada ' + esc(f.unit), 'number', 'coins') +
      input('innerPrice', 'Precio de cada ' + esc(f.inner) + ' (la app lo calcula, corrígelo si quieres)', 'number', 'coins') +
      '<div class="three entry">' + input('stock', 'Cuántos ' + C.pl(f.unit, 2), 'number', 'file') + input('min', 'Mínimo (en ' + C.pl(f.unit, 2) + ')', 'number', 'warn') + '</div>' +
      '<div class="pickday" id="packsum">' + esc(packSummary()) + '</div>';
  }

  function productForm() {
    var unit = ui.form.unit || 'unidad', packed = C.PACKS.indexOf(unit) >= 0;
    var opt = function (u) { return '<option value="' + u + '"' + (unit === u ? ' selected' : '') + '>' + u + '</option>'; };
    var units = '<label><span class="lt">' + ic('file') + 'Cómo lo declaras</span><select data-f="unit"><optgroup label="Se vende por">' + C.SELL_UNITS.map(opt).join('') +
      '</optgroup><optgroup label="Viene en empaque (trae unidades adentro)">' + C.PACKS.map(opt).join('') + '</optgroup></select></label>';
    return input('name', 'Nombre del producto', 'text', 'tag') + catSelect() + units + (packed ? packBlock() :
      '<div class="three">' + input('price', 'Precio', 'number', 'coins') + input('stock', 'Cantidad', 'number', 'file') + input('min', 'Mínimo', 'number', 'warn') + '</div>');
  }

  var MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

  function monthProfit(m) {
    var p = C.profit(C.ownerView(S), new Date(m.year, m.month, 1).getTime(), Math.min(new Date(m.year, m.month + 1, 1).getTime() - 1, Date.now()));
    var win = p.profit >= 0;
    return '<div class="verdict ' + (win ? 'win' : 'lose') + '"><div>' + (win ? 'Ganancia del mes' : 'Pérdida del mes') + '</div><div class="big2">' + money(Math.abs(p.profit)) + '</div>' +
      '<div class="small2">' + (p.missing ? 'Faltan los costos de ' + p.missing + ' producto(s)' : 'Ventas menos mercancía y gastos') + '</div></div>';
  }

  function monthCard() {
    if (!S.summary) {
      return card('<h2>' + ic('reportes','nav') + 'Resumen del mes</h2><p class="muted">Muestra lo vendido cada día, los productos que más dinero dejan y los que no se mueven. Está oculto; actívalo solo si esta persona debe ver las ventas del mes.</p>' +
        btn('toggleSummary', 'Mostrar el resumen del mes', 'outline'));
    }
    var m = C.monthSummary(S, Date.now(), ui.sumOff);
    var max = Math.max.apply(null, m.perDay.map(function (x) { return x.cash + x.transfer + (x.credit || 0); }).concat([1]));
    var bars = m.perDay.map(function (x, i) {
      var d = i + 1, t = x.cash + x.transfer + (x.credit || 0);
      return '<button class="mbar' + (d === m.today ? ' today' : '') + (d === ui.sumDay ? ' sel' : '') + '" data-act="sumDay" data-arg="' + d + '" aria-label="Día ' + d + ': ' + money(t) + '">' +
        '<span class="seg cr" style="height:' + ((x.credit || 0) / max * 100) + '%"></span><span class="seg tr" style="height:' + (x.transfer / max * 100) + '%"></span><span class="seg ca" style="height:' + (x.cash / max * 100) + '%"></span></button>';
    }).join('');
    var pick = ui.sumDay && m.perDay[ui.sumDay - 1] ? m.perDay[ui.sumDay - 1] : null;
    var pickTxt = pick ? '<div class="pickday"><strong>' + ui.sumDay + ' de ' + MONTHS[m.month] + ':</strong> ' + money(pick.cash + pick.transfer + (pick.credit || 0)) +
      ' <span class="muted">(efectivo ' + money(pick.cash) + ' · transferencia ' + money(pick.transfer) + (pick.credit ? ' · fiado ' + money(pick.credit) : '') + ')</span></div>' : '<div class="muted">Toca una barra para ver el día.</div>';
    var topMax = m.top.length ? m.top[0].money : 1;
    var top = m.top.length ? m.top.map(function (t) {
      return '<div class="bar"><div class="row"><span>' + esc(t.name) + '</span><strong>' + money(t.money) + '</strong></div><div class="track"><div class="fill sales" style="width:' + Math.round(t.money / topMax * 100) + '%"></div></div></div>';
    }).join('') : '<p class="muted">Aún no hay ventas este mes.</p>';
    var idle = m.idle === null ? '' : '<h2>' + ic('warn') + 'Sin movimiento (15 días)</h2>' +
      (m.idle.length ? '<div class="muted">' + m.idle.map(esc).join(' · ') + '</div>' : '<p class="muted">Todos los productos se han vendido.</p>');
    return card('<div class="row"><button class="round sm" data-act="sumMove" data-arg="-1" aria-label="Mes anterior">&#8249;</button><h2>' + MONTHS[m.month] + ' ' + m.year + '</h2>' +
      '<button class="round sm" data-act="sumMove" data-arg="1" aria-label="Mes siguiente"' + (ui.sumOff >= 0 ? ' disabled' : '') + '>&#8250;</button></div>' +
      '<div class="three stat"><div><span class="muted">Vendido</span><strong>' + money(m.total) + '</strong></div><div><span class="muted">Por día</span><strong>' + money(m.avg) + '</strong></div>' +
      '<div><span class="muted">Mejor día</span><strong>' + (m.best.day ? m.best.day + ' · ' + money(m.best.amount) : '—') + '</strong></div></div>' +
      (S.ownerOn ? monthProfit(m) : '') +
      '<div class="mchart">' + bars + '</div><div class="legend"><span class="dot ca"></span>Efectivo <span class="dot tr"></span>Transferencia <span class="dot cr"></span>Fiado</div>' + pickTxt +
      '<h2>' + ic('coins') + 'Más dinero dejan</h2>' + top + idle +
      btn('toggleSummary', 'Ocultar el resumen', 'outline'));
  }

  function ownerCard() {
    if (S.ownerOn || C.isDependency(S)) return '';
    return card('<h2>' + ic('resultado', 'nav') + 'Módulo del dueño</h2><p class="muted">Si además eres el dueño, actívalo: pones lo que te cuesta cada producto y tus gastos, y la app calcula si ganas o pierdes. Usa los mismos datos de este teléfono, sin enviar archivos.</p>' +
      btn('toggleOwner', 'Soy también el dueño', 'outline'));
  }

  // Trabajo solo: estado de la caja y atajos.
  function soloCajaCard() {
    if (!S.solo) return '';
    var m = C.soloSeller(S);
    return card(m.open ? '<h2>' + ic('caja', 'nav') + 'Caja abierta</h2><div class="muted">Desde las ' + when(m.openTime) + ' · ' + esc(dayName(m.openTime)) + '</div>' +
      '<div class="two">' + btn('tab', 'Vender', 'primary', 'vender') + btn('tab', 'Cerrar caja', 'outline', 'caja') + '</div>'
      : '<h2>' + ic('caja', 'nav') + 'Caja cerrada</h2><p class="muted">Ábrela para vender: se anota la fecha de hoy.</p>' + btn('tab', 'Abrir caja', 'primary', 'caja'));
  }

  function soloDayCard() {
    var m = S.me, st = C.dayStatus(S);
    if (m && m.open) return card('<h2>Tu caja sigue abierta</h2><p class="muted">Ciérrala en la pestaña Caja para poder cerrar el día.</p>');
    if (!S.closings.length) return card('<h2>Cierre del día</h2><p class="muted">' + (S.days.length ? 'El día está cerrado. Cuando cierres tu próxima caja empieza uno nuevo.' : 'Abre la caja, vende y ciérrala; después podrás cerrar el día aquí.') + '</p>');
    return card('<h2>Cierre del día</h2><p class="muted">' + (st.ready ? 'Ya puedes cerrar el día.' : 'Cierra el último turno de tu caja para poder cerrar el día.') + '</p>');
  }

  function owedCard() {
    var list = C.ledgerBalances(S).filter(function (c) { return c.balance > 0; });
    if (!list.length) return '';
    return card('<div class="row"><span>' + ic('user') + 'Te deben</span><strong>' + money(totalOf(list)) + '</strong></div><div class="muted">' + list.length + ' cliente(s)</div>' + btn('tab', 'Ver fiados', 'outline', 'fiados'));
  }

  function adminHome() {
    if (S.almacen) return almacenHome();
    var t = C.dayTotals(S.closings), why = C.blocked(S, Date.now());
    var days = Math.max(0, Math.ceil((C.trialEnd(S) - Date.now()) / 86400000));
    return header('Inicio') + card('<strong>' + esc(S.business) + '</strong><div class="muted">' + (S.solo ? 'Trabajo solo' : 'Administrador') + (S.group ? ' · Dependencia de «' + esc(S.group.name) + '»' : '') + '</div>') + soloCajaCard() +
      card('<div class="muted">Cierres cargados sin cerrar el día: ' + S.closings.length + '</div><div class="total">' + money(t.cash + (t.collected || 0)) + '</div><div class="muted">En efectivo · por transferencia ' + money(t.transfer) + (t.credit ? ' · fiado ' + money(t.credit) : '') + '</div>') +
      owedCard() + lowCard(S.products) + monthCard() + ownerCard() +
      (S.license ? '<div class="ok">' + esc(licenseLine()) + '</div>' :
        '<div class="alert">' + (why || 'Prueba: quedan ' + days + ' de ' + C.TRIAL_DAYS + ' días') + '</div>' + btn('lic', why ? 'Activar licencia' : 'Ya pagué: activar licencia', why ? 'primary' : 'outline'));
  }

  // Contar y corregir: "quedan 3 sacos y 40 libras". La existencia pasa a ser lo contado.
  function adjustPanel(p) {
    var pres = p.pres.length ? '<div class="three entry">' + input('adjBig', 'Completos', 'number') + '<label><span class="lt">Presentación</span><select data-f="adjPres">' + p.pres.map(function (x) {
      return '<option value="' + x.id + '"' + (ui.form.adjPres === x.id ? ' selected' : '') + '>' + esc(x.name) + ' (' + x.qty + ')</option>';
    }).join('') + '</select></label></div>' + input('adjPer', 'Si cada uno trae otra cantidad (opcional, en ' + C.pl(p.unit, 2) + ')', 'number') : '';
    return '<h2>' + ic('check') + 'Contar y corregir la existencia</h2><p class="muted">Ahora: ' + esc(C.stockText(p)) + '. Cuenta lo que hay y la app se ajusta a eso.</p>' + pres +
      input('adjRest', p.pres.length ? 'Más ' + C.pl(p.unit, 2) + ' sueltas' : 'Cuánto contaste (' + C.pl(p.unit, 2) + ')', 'number') +
      btn('adjust', 'Corregir existencia', 'primary', p.id);
  }

  function editPanel(p) {
    var opts = '<option value="">' + esc(p.unit) + '</option>' + p.pres.map(function (x) {
      return '<option value="' + x.id + '"' + (ui.form.entryPres === x.id ? ' selected' : '') + '>' + esc(x.name) + ' (' + x.qty + ' ' + C.pl(p.unit, x.qty) + ')</option>';
    }).join('');
    return input('newPrice', 'Precio nuevo por ' + p.unit, 'number') + input('newMin', 'Mínimo (en ' + C.pl(p.unit, 2) + ')', 'number') +
      '<div class="three entry">' + input('entry', 'Entró mercancía', 'number') + '<label><span class="lt">Presentación</span><select data-f="entryPres">' + opts + '</select></label></div>' +
      (p.pres.length ? input('entryPer', 'Si en este lote cada presentación trae otra cantidad (opcional, en ' + C.pl(p.unit, 2) + ')', 'number') : '') +
      btn('saveEdit', 'Guardar', 'primary', p.id) +
      adjustPanel(p) +
      '<h2>Presentaciones</h2>' + (p.pres.length ? p.pres.map(function (x) {
        if (ui.form.editPres === x.id) {
          return '<div class="three entry">' + input('pQty', 'Cuántas ' + C.pl(p.unit, 2) + ' trae de ' + esc(x.name), 'number') + input('pPrice', 'Precio de ' + esc(x.name), 'number') + '</div>' +
            '<div class="row">' + btn('savePres', 'Guardar ' + esc(x.name), 'small', p.id + '|' + x.id) + btn('cancelPres', 'Cancelar', 'small') + '</div>';
        }
        return row(esc(x.name) + ' <span class="muted">(' + x.qty + ' ' + C.pl(p.unit, x.qty) + ')</span>', money(x.price) + ' <button class="round blue sm" data-act="editPres" data-arg="' + p.id + '|' + x.id + '" aria-label="Editar presentación ' + esc(x.name) + '">' + ic('edit') + '</button> <button class="round red sm" data-act="delPres" data-arg="' + p.id + '|' + x.id + '" aria-label="Quitar presentación ' + esc(x.name) + '">' + ic('trash') + '</button>');
      }).join('') : '<p class="muted">Ej.: saco, bolsa, cartón. Se vende aparte pero descuenta de la misma existencia.</p>') +
      input('presName', 'Nombre (saco, bolsa, cartón...)') + '<div class="three">' + input('presQty', 'Cuántas ' + C.pl(p.unit, 2) + ' trae', 'number') + input('presPrice', 'Precio', 'number') + '</div>' +
      btn('addPres', 'Agregar presentación', 'primary', p.id);
  }

  function almacenHome() {
    var pend = (S.transfers || []).filter(function (x) { return !x.reported; }).length, days = Math.max(0, Math.ceil((C.trialEnd(S) - Date.now()) / 86400000)), why = C.blocked(S, Date.now());
    return header('Inicio') + card('<strong>' + esc(S.business) + '</strong><div class="muted">Almacén' + (S.group ? ' · Grupo «' + esc(S.group.name) + '»' : '') + '</div>') +
      (S.group ? '' : '<div class="alert">Para hacer traslados carga el vínculo de tu dueño: Acerca de, «Cargar vínculo del dueño».</div>') +
      lowCard(S.products) +
      card('<h2>' + ic('traslados', 'nav') + 'Traslados</h2><div class="muted">' + (S.transfers || []).length + ' hechos · ' + pend + ' sin avisar al dueño</div>' +
        btn('tab', 'Hacer un traslado', 'primary', 'traslados') + (pend ? btn('sendWh', 'Enviar reporte de traslados al dueño', 'outline') : '')) +
      (S.license ? '<div class="ok">' + esc(licenseLine()) + '</div>' :
        '<div class="alert">' + (why || 'Prueba: quedan ' + days + ' de ' + C.TRIAL_DAYS + ' días') + '</div>' + btn('lic', why ? 'Activar licencia' : 'Ya pagué: activar licencia', why ? 'primary' : 'outline'));
  }

  function transfersScreen() {
    if (!S.group) return header('Traslados') + card('<p>Para hacer traslados carga el vínculo de tu dueño: Acerca de, «Cargar vínculo del dueño».</p>');
    var targets = C.transferTargets(S);
    var dest = '<label><span class="lt">' + ic('locales', 'nav') + 'Local de destino</span><select data-f="tdest"><option value="">Elige el local</option>' + targets.map(function (l) {
      return '<option value="' + esc(l.id) + '"' + (ui.form.tdest === l.id ? ' selected' : '') + '>' + esc(l.name) + '</option>';
    }).join('') + '</select></label>';
    var prods = S.products.filter(function (p) { return !p.hidden; }).sort(function (x, y) { return x.name.localeCompare(y.name, 'es'); }).map(function (p) {
      return input('tq_' + p.id, esc(p.name) + ' · hay ' + esc(C.stockText(p)), 'number');
    }).join('');
    var hist = (S.transfers || []).slice().reverse().slice(0, 15).map(function (t) {
      return card('<div class="row"><strong>N.º ' + t.n + ' → ' + esc(t.toName) + '</strong><span class="muted">' + esc(dayName(t.time)) + '</span></div><div class="muted">' +
        t.items.map(function (i) { return esc(i.name) + ' ' + i.qty; }).join(' · ') + '</div>' + btn('resendTr', 'Enviar el archivo otra vez', 'small', t.id));
    }).join('');
    return header('Traslados') + (targets.length ? card('<h2>Nuevo traslado</h2><p class="muted">Pon cuánto sale de cada producto. Baja de tu existencia y se crea un archivo numerado que el administrador del local carga.</p>' + dest + prods + btn('makeTransfer', 'Hacer el traslado', 'primary big')) :
      card('<p>Tu dueño todavía no ha agregado locales a tu grupo. Cuando cargues un vínculo nuevo, aparecerán aquí.</p>')) + (hist ? '<h2>Traslados hechos</h2>' + hist : '');
  }

  function transferCard() {
    if (ui.tr) {
      var pv = ui.tr.pv;
      return card('<h2>' + ic('traslados', 'nav') + 'Traslado N.º ' + pv.n + ' de ' + esc(pv.fromName) + '</h2>' + pv.items.map(function (it, i) {
        return it.exists ? row(esc(it.name) + ' <span class="muted">ya lo tienes (hay ' + it.have + ')</span>', '+ ' + it.qty + ' ' + esc(C.pl(it.unit, it.qty)))
          : '<div class="card"><strong>' + esc(it.name) + '</strong> <span class="muted">producto nuevo · entran ' + it.qty + ' ' + esc(C.pl(it.unit, it.qty)) + '</span>' + input('tp' + i, 'Tu precio de venta por ' + esc(it.unit), 'number', 'coins') + '</div>';
      }).join('') + '<div class="two">' + btn('cancelTr', 'Ignorar', 'outline') + btn('applyTr', 'Cargar al inventario', 'primary') + '</div>');
    }
    return S.group && !S.almacen ? card('<h2>' + ic('traslados', 'nav') + 'Recibir traslado</h2><p class="muted">Cuando el almacén te manda mercancía, cárgala aquí y entra a tu inventario.</p>' + fileButton('Cargar traslado')) : '';
  }

  function priceCard() {
    if (ui.pl) {
      var pv = ui.pl.pv;
      return card('<h2>' + ic('tag') + 'Lista de precios N.º ' + pv.n + ' de ' + esc(pv.fromName) + '</h2>' +
        (pv.changes.length ? pv.changes.map(function (c) {
          return row(esc(c.name), c.skip ? '<span class="muted">no se cambia: ' + esc(c.skip) + '</span>' : money(c.from) + ' → ' + money(c.to));
        }).join('') : '<p class="muted">Ningún precio cambia.</p>') +
        (pv.same ? '<p class="muted">' + pv.same + ' producto(s) ya tienen el mismo precio.</p>' : '') +
        (pv.missing.length ? '<h2>Productos que no tienes</h2>' + pv.missing.map(function (m) { return row(esc(m.name), money(m.price), 'muted'); }).join('') +
          btn('togglePl', ui.pl.create ? 'Sí los creo (sin existencia): quitar' : 'Crear también estos ' + pv.missing.length + ' producto(s)', ui.pl.create ? 'primary' : 'outline') : '') +
        '<div class="two">' + btn('cancelPl', 'Ignorar', 'outline') + btn('applyPl', 'Cambiar mis precios', 'primary') + '</div>');
    }
    return S.group && !S.solo ? card('<h2>' + ic('tag') + 'Lista de precios del grupo</h2><p class="muted">Manda tus precios a los otros locales, o carga la lista de otro y decide qué cambiar. Tú siempre puedes cambiar tus precios a mano.</p>' +
      btn('sendPrices', 'Crear lista con mis precios', 'outline') + fileButton('Cargar lista de precios')) : '';
  }

  function adminProducts() {
    var list = S.products.filter(function (p) { return !p.hidden && matches(p); }).map(function (p) {
      var open = ui.edit === p.id, low = p.stock <= p.min;
      return '<div class="card prod"><div class="prow"><span class="thumb">' + catIc(p.cat) + '</span>' +
        '<div class="pinfo"><strong>' + esc(p.name) + '</strong><span class="muted">' + esc(p.cat) + ' · mínimo ' + p.min + '</span>' +
        p.pres.map(function (x) { return '<span class="muted">' + esc(x.name) + ': ' + x.qty + ' ' + C.pl(p.unit, x.qty) + ' · ' + money(x.price) + '</span>'; }).join('') + '</div>' +
        '<div class="chipcol"><span class="tagp">' + money(p.price) + ' / ' + esc(p.unit) + '</span><span class="tags ' + (low ? 'low' : 'good') + '">quedan ' + esc(C.stockText(p)) + ' ' + ic(low ? 'warn' : 'check') + '</span></div>' +
        '<div class="acts"><button class="round blue" data-act="edit" data-arg="' + p.id + '" aria-label="Editar ' + esc(p.name) + '">' + ic('edit') + '</button>' +
        '<button class="round red" data-act="delProduct" data-arg="' + p.id + '" aria-label="Borrar ' + esc(p.name) + '">' + ic('trash') + '</button></div></div>' +
        (open ? editPanel(p) : '') + '</div>';
    }).join('');
    return header('Productos', true) + transferCard() + priceCard() + '<div class="card form"><h2>' + ic('plus') + 'Nuevo producto</h2>' + productForm() +
      '<button class="primary big grad" data-act="addProduct">' + ic('save') + 'Guardar producto</button></div>' +
      (ui.msg ? '<div class="alert">' + esc(ui.msg) + '</div>' : '') + (list || '<p>No hay productos con ese nombre.</p>');
  }

  function activeCats(extra) {
    var used = [];
    S.products.forEach(function (p) { if (!p.hidden && used.indexOf(p.cat) < 0) used.push(p.cat); });
    (extra || []).forEach(function (c) { if (used.indexOf(c) < 0) used.push(c); });
    return C.CATALOG.filter(function (c) { return used.indexOf(c.name) >= 0; }).map(function (c) { return c.name; });
  }

  function adminSellers() {
    var list = S.sellers.map(function (v) {
      var chips = activeCats(v.cats).map(function (c) {
        return '<button class="chip' + (v.cats.indexOf(c) >= 0 ? ' on' : '') + '" aria-pressed="' + (v.cats.indexOf(c) >= 0) + '" data-act="cat" data-arg="' + v.id + '|' + esc(c) + '">' + catIc(c) + esc(c) + '</button>';
      }).join('');
      return card('<h2>' + ic('user') + esc(v.name) + '</h2><div class="chips">' + (chips || '<span class="muted">Primero agrega productos.</span>') + '</div>' + btn('send', 'Enviar inventario', 'gold', v.id) + btn('delSeller', 'Quitar vendedor', 'small', v.id));
    }).join('');
    return header('Vendedores') + '<p>Toca las categorías que vende cada uno.</p>' + list +
      card(input('seller', 'Nombre del vendedor') + btn('addSeller', 'Agregar vendedor', 'outline')) +
      card('<h2>Billete nuevo</h2>' + input('bill', 'Denominación', 'number') + btn('addBill', 'Agregar', 'outline'));
  }

  function closingRow(c) {
    return '<div class="closing"><div class="row"><strong>' + ic('user') + esc(c.name) + ' <span class="muted">' + when(c.time) + '</span></strong><strong>' + money(c.totals.cash + (c.totals.collected || 0)) + '</strong></div>' +
      row('Transferencias', money(c.totals.transfer), 'muted') +
      (c.totals.credit ? row('Fiado', money(c.totals.credit), 'muted') : '') + (c.totals.collected ? row('Cobros de fiados', money(c.totals.collected), 'muted') : '') + diffLine(c.totals.diff) +
      (c.wastes || []).map(function (w) { return row('Dañado o perdido: ' + esc(w.name), w.qty + ' ' + C.pl(w.unit, w.qty) + ' · ' + esc(w.reason), 'muted'); }).join('') + '</div>';
  }

  function dayStatusCard() {
    if (S.solo) return soloDayCard();
    if (!S.sellers.length) return '';
    var st = C.dayStatus(S);
    // Sin ningún cierre cargado no hay día en marcha: recién cerrado, o todavía sin empezar. Los botones quedan desactivados.
    if (!S.closings.length) {
      return card('<h2>Cierres de hoy</h2>' + S.sellers.map(function (v) {
        return row(esc(v.name) + ' <span class="muted">sin cierre todavía</span>', '<button class="small" disabled>No trabajó hoy</button>');
      }).join('') + '<p class="muted">' + (S.days.length ? 'El día está cerrado. Cuando cargues el primer cierre del día siguiente, empieza uno nuevo.' : 'Carga el primer cierre para empezar el día.') + '</p>');
    }
    var rows = S.sellers.map(function (v) {
      var cs = S.closings.filter(function (c) { return c.sellerId === v.id; }).sort(function (x, y) { return x.time - y.time; });
      if (cs.length && cs[cs.length - 1].last === false) return row(esc(v.name), 'Tiene otro turno hoy', 'warn');
      if (cs.length) return row(esc(v.name), cs.length + ' cierre(s) cargado(s)', 'ok');
      if (v.off) return row(esc(v.name) + ' <span class="muted">no trabajó hoy</span>', btn('undoNoWork', 'Deshacer', 'small', v.id));
      return row(esc(v.name) + ' <span class="muted">falta su cierre</span>', btn('noWork', 'No trabajó hoy', 'small', v.id), 'warn');
    }).join('');
    return card('<h2>Cierres de hoy</h2>' + rows + (st.ready ? '<p class="muted">Ya puedes cerrar el día.</p>' :
      '<p class="muted">El día se cierra cuando cada vendedor tenga su cierre final, o marques que no trabajó. Después no se recibe nada más de ese día.</p>'));
  }

  function adminClose() {
    var t = C.dayTotals(S.closings);
    var list = S.closings.map(function (c) { return card(closingRow(c)); }).join('');
    var history = S.days.slice().reverse().slice(0, 30).map(function (d) {
      var who = d.closings.map(function (c) { return esc(c.name); }).filter(function (n, i, a) { return a.indexOf(n) === i; }).join(', ');
      return card('<div class="row"><strong>' + dayName(d.time) + '</strong><strong>' + money(d.totals.cash) + '</strong></div>' +
        '<div class="muted">Cerrado a las ' + when(d.time) + ' · ' + who + '</div>' + d.closings.map(closingRow).join('') +
        row('Transferencias del día', money(d.totals.transfer), 'muted') + (S.ownerOn ? '' : btn('sendDay', 'Enviar reporte al dueño', 'outline', S.days.indexOf(d))));
    }).join('');
    var ready = C.dayStatus(S).ready;
    return header('Cierre del día') + (S.solo ? '' : fileButton('Cargar cierre de un vendedor')) + list + dayStatusCard() +
      card('<div class="muted">Total en efectivo</div><div class="total">' + money(t.cash) + '</div>' + row('Por transferencia', money(t.transfer)) + diffLine(t.diff)) +
      (ready ? btn('closeDay', 'Cerrar el día', 'primary big') : '<button class="primary big" disabled>Cerrar el día</button>') + (history ? '<h2>Días cerrados</h2>' + history : '');
  }

  function bar(label, value, max, cls) {
    return '<div class="bar"><div class="row"><span>' + label + '</span><strong>' + money(value) + '</strong></div><div class="track"><div class="fill ' + cls + '" style="width:' + (max > 0 ? Math.max(2, Math.round(Math.abs(value) / max * 100)) : 0) + '%"></div></div></div>';
  }

  // Dueño con varios locales: el local elegido, o null si mira "Todos".
  function curLocal() {
    var ls = C.ownerLocals(S);
    if (ls.length < 2) return ls[0] || S;
    return ui.sel ? C.ownerLocal(S, ui.sel) : null;
  }
  function ownerObj() { return S.role === 'owner' ? (curLocal() || C.generalObj(S)) : C.ownerView(S); }
  function ownerAll() { return S.role === 'owner' && !curLocal(); }
  function ownerSelector(noAll) {
    var ls = S.role === 'owner' ? C.ownerLocals(S) : [];
    if (ls.length < 2) return '';
    var cur = curLocal(), chip = function (id, name, on) { return '<button class="chip' + (on ? ' on' : '') + '" aria-pressed="' + on + '" data-act="selLocal" data-arg="' + esc(id) + '">' + esc(name) + '</button>'; };
    return '<div class="chips">' + (noAll ? '' : chip('', 'Todos', !cur)) + ls.map(function (l) { return chip(l.businessId, l.business, cur === l); }).join('') + '</div>';
  }
  function compareCard(p) {
    return card('<h2>' + ic('grid') + 'Cada local</h2>' + p.per.map(function (x) {
      var m = x.p.sales ? Math.round(x.p.profit / x.p.sales * 100) : 0;
      return '<div class="row"><span>' + esc(x.name) + '<div class="muted">Ventas ' + money(x.p.sales) + ' · margen ' + m + ' %</div></span><strong class="gain ' + (x.p.profit < 0 ? 'lose' : 'win') + '">' + (x.p.profit < 0 ? 'pierde ' : 'gana ') + money(Math.abs(x.p.profit)) + '</strong></div>';
    }).join('') + (p.general ? row('Gastos generales del grupo', money(p.general), 'muted') : ''));
  }

  function ownerLocales() {
    var ls = C.ownerLocals(S);
    var grp = S.group ? card('<strong>' + esc(S.group.name) + '</strong><div class="muted">Tu grupo de negocios</div>') :
      card('<h2>' + ic('locales', 'nav') + 'Tu grupo de negocios</h2><p class="muted">Si tienes más de un local, crea tu grupo. Pueden vender el primer local y 2 dependencias, y además un almacén.</p>' +
        input('gname', 'Nombre del grupo', 'text', 'tag') + btn('makeGroup', 'Crear grupo', 'outline'));
    var list = ls.length ? card('<h2>Locales</h2>' + ls.map(function (l) {
      return row(esc(l.business) + ' <span class="muted">' + (l.type === 'almacen' ? 'Almacén' : 'Local') + '</span>', l.reports.length + ' reporte(s)');
    }).join('')) : '';
    return header('Locales') + (ui.msg ? '<div class="ok">' + esc(ui.msg) + '</div>' : '') + grp + list +
      card('<h2>Agregar un local</h2><p class="muted">El administrador del local te envía los datos de su negocio (Acerca de, «Enviar datos de mi negocio»). Cárgalos aquí.</p>' + fileButton('Cargar datos de un negocio')) +
      (S.group && ls.length ? card('<h2>Vínculo para los administradores</h2><p class="muted">Envía este archivo a cada administrador de tu grupo. Lo carga en Acerca de y así sus reportes solo los puedes cargar tú. Créalo otra vez cuando agregues un local nuevo.</p>' + btn('sendLink', 'Crear vínculo', 'primary')) : '');
  }

  function ownerSub() {
    if (S.role === 'owner') return '';
    return '<div class="chips">' + [['resultado', 'Resultado'], ['costos', 'Costos'], ['gastos', 'Gastos']].map(function (x) {
      return '<button class="chip' + (ui.tab === x[0] ? ' on' : '') + '" data-act="tab" data-arg="' + x[0] + '">' + x[1] + '</button>';
    }).join('') + '</div>';
  }

  function byProductCard(p) {
    if (!p.byProduct.length) return '';
    var rows = p.byProduct.slice(0, 8).map(function (b) {
      return '<div class="row"><span>' + esc(b.name) + '</span><strong class="gain ' + (b.gain < 0 ? 'lose' : 'win') + '">' + (b.gain < 0 ? 'pierdes ' + money(-b.gain) : 'ganas ' + money(b.gain)) + ' · ' + b.pct + ' %</strong></div>';
    }).join('');
    return card('<h2>' + ic('coins') + 'Por producto</h2><p class="muted">Los de menor margen primero.</p>' + rows);
  }

  function ownerHome() {
    var all = ownerAll(), O = ownerObj();
    var period = ui.period || 'semana', r = C.range(period, Date.now()), p = all ? C.groupProfit(S, r.from, r.to) : C.profit(O, r.from, r.to);
    var chips = [['hoy', 'Hoy'], ['semana', '7 días'], ['mes', '30 días']].map(function (x) {
      return '<button class="chip' + (period === x[0] ? ' on' : '') + '" aria-pressed="' + (period === x[0]) + '" data-act="period" data-arg="' + x[0] + '">' + x[1] + '</button>';
    }).join('');
    var body;
    if (!p.reports) body = S.role === 'owner' ? card('<p>No hay reportes en este período. Carga el reporte del día que te envía el administrador.</p>' + btn('tab', 'Cargar reporte', 'primary', 'reportes')) : S.solo ? card('<p>Todavía no hay ventas en este período. Aparecen aquí cuando vendes y cierras tu caja.</p>' + btn('tab', 'Ir a Caja', 'primary', 'caja')) : card('<p>Todavía no hay ventas en este período. Carga los cierres de los vendedores en la pestaña Cierre.</p>' + btn('tab', 'Ir a Cierre', 'primary', 'cierre'));
    else {
      var win = p.profit >= 0, max = Math.max(p.sales, p.cost + p.waste + p.expenses, Math.abs(p.profit));
      body = '<div class="verdict ' + (win ? 'win' : 'lose') + '"><div>' + (win ? 'Vas ganando' : 'Vas perdiendo') + '</div><div class="big2">' + money(Math.abs(p.profit)) + '</div>' +
        '<div class="small2">' + (!p.sales ? '' : win ? 'Ganancia: ' + Math.round(p.profit / p.sales * 100) + ' % de lo que vendes (' + Math.round(p.profit / p.sales * 100) + ' CUP de cada 100 CUP)' : 'Estás gastando más de lo que vendes') + '</div></div>' +
        card(bar('Ventas', p.sales, max, 'sales') + bar('Costo de la mercancía', p.cost, max, 'cost') + (p.waste ? bar('Producto dañado o perdido', p.waste, max, 'cost') : '') + bar('Gastos', p.expenses, max, 'exp') + bar(win ? 'Ganancia' : 'Pérdida', p.profit, max, win ? 'sales' : 'exp')) +
        (p.missing ? '<div class="alert">Faltan los costos de ' + p.missing + ' producto(s): ' + p.missingNames.map(esc).join(', ') + '. La ganancia real es menor de la que se ve. ' + btn('tab', 'Poner costos', 'small', 'costos') + '</div>' : '') +
        (all ? compareCard(p) : '') + byProductCard(p) +
        '<p class="muted">Gastos: ' + money(p.boxExpenses) + ' de caja de los vendedores y ' + money(p.ownerExpenses) + ' tuyos.</p>';
    }
    var rc = all ? p.receivable : C.receivable(O), recv = rc.total ? card('<div class="row"><span>' + ic('user') + 'Por cobrar (fiados)</span><strong>' + money(rc.total) + '</strong></div>' +
      rc.list.map(function (x) { return row(esc(x.name) + (x.local ? ' <span class="muted">' + esc(x.local) + '</span>' : ''), money(x.balance), 'muted'); }).join('')) : '';
    return header('Resultado') + ownerSub() + ownerSelector() + card('<strong>' + esc(all ? (S.group ? S.group.name : 'Mis negocios') : O.business || 'Mi negocio') + '</strong><div class="muted">' + (all ? 'Todos los locales' : S.role === 'owner' ? 'Dueño' : 'Administrador y dueño') + '</div>') + recv + '<div class="chips">' + chips + '</div>' + body +
      (S.role === 'owner' || S.solo ? '' : btn('toggleOwner', 'Desactivar el módulo del dueño', 'outline'));
  }

  function ownerReports() {
    var items = [], cur = curLocal();
    (cur ? [cur] : C.ownerLocals(S)).forEach(function (l) { l.reports.forEach(function (r) { items.push({ r: r, name: l.business }); }); });
    var list = items.sort(function (a, b) { return b.r.time - a.r.time; }).map(function (x) {
      var r = x.r, total = r.closings.reduce(function (a, c) { return a + c.totals.cash + c.totals.transfer + (c.totals.credit || 0); }, 0);
      return card('<div class="row"><strong>' + dayName(r.time) + (cur ? '' : ' <span class="muted">' + esc(x.name) + '</span>') + '</strong><strong>' + money(total) + '</strong></div><div class="muted">' + r.closings.map(function (c) { return esc(c.name); }).join(', ') + '</div>' +
        (r.received || []).map(function (x) { return '<div class="muted">Entró del almacén (N.º ' + x.n + '): ' + x.items.map(function (i) { return esc(i.name) + ' ' + i.qty; }).join(', ') + '</div>'; }).join('') +
        (r.sent || []).map(function (x) { return '<div class="muted">Salió hacia ' + esc(x.toName) + ' (N.º ' + x.n + '): ' + x.items.map(function (i) { return esc(i.name) + ' ' + i.qty; }).join(', ') + '</div>'; }).join(''));
    }).join('');
    return header('Reportes') + ownerSelector() + '<p>El administrador te envía un reporte al cerrar cada día.</p>' + fileButton('Cargar reporte del día') + (list || '<p>Aún no has cargado ninguno.</p>');
  }

  function n2(n) {
    var v = Math.round(Number(n) * 100) / 100, parts = String(v).split('.');
    return num(parts[0]) + (parts[1] ? ',' + parts[1] : '');
  }

  function gainLine(label, price, cost, per) {
    var m = C.margin(price, cost);
    return '<div class="gain ' + (m.loss ? 'lose' : 'win') + '">' + label + ': te cuesta ' + n2(cost) + ', lo vendes a ' + n2(price) + ' · ' +
      (m.loss ? 'pierdes ' + n2(-m.gain) + (per ? ' por ' + per : '') + ' (vendes por debajo del costo)' : 'ganas ' + n2(m.gain) + (per ? ' por ' + per : '') + ' (' + m.pct + ' %)') + '</div>';
  }

  function costResult(p, O) {
    var c = O.costs[p.id], out = '';
    if (typeof c !== 'number') return '<span class="muted">Pon el costo para ver si ganas con ese precio.</span>';
    if (p.price) out += gainLine('Cada ' + esc(p.unit), p.price, c, esc(p.unit));
    p.pres.forEach(function (x) {
      var cp = (O.costPack || {})[p.id + '|' + x.id];
      if (x.price) out += gainLine('Cada ' + esc(x.name), x.price, typeof cp === 'number' ? cp : c * x.qty, esc(x.name));
    });
    return out;
  }

  function refreshCost(id) {
    var O = ownerObj(), p = C.catalog(O).filter(function (x) { return x.id === id; })[0];
    var box = root.querySelector('[data-gains="' + id + '"]');
    if (p && box) box.innerHTML = costResult(p, O);
    return O;
  }

  function ownerCosts() {
    if (S.role === 'owner' && !curLocal()) return header('Costos') + ownerSelector(true) + card('<p>Los costos son de cada local. Elige un local arriba para ponerlos.</p>');
    var O = ownerObj();
    var list = C.catalog(O).slice().sort(function (a, b) { return a.name.localeCompare(b.name, 'es'); }).map(function (p) {
      var c = O.costs[p.id], has = typeof c === 'number';
      var out = '<div class="card costcard"><strong>' + esc(p.name) + '</strong>' + (p.hidden ? '<span class="muted">Ya no lo vendes, pero tiene ventas: pon su costo.</span>' : '') + (p.price ? '<span class="muted">Hoy lo vendes a ' + money(p.price) + ' por ' + esc(p.unit) + '</span>' : '') +
        '<label class="costrow"><span>Costo por ' + esc(p.unit) + '</span><input data-cost="' + p.id + '" type="number" inputmode="decimal" min="0" placeholder="Costo" aria-label="Costo de ' + esc(p.name) + ' por ' + esc(p.unit) + '" value="' + (has ? c : '') + '"></label>';
      p.pres.forEach(function (x) {
        var key = p.id + '|' + x.id, cp = (O.costPack || {})[key];
        out += '<label class="costrow"><span>Costo de cada ' + esc(x.name) + ' <span class="muted">(trae ' + num(x.qty) + ' ' + C.pl(p.unit, x.qty) + ')</span></span><input data-costpack="' + key + '" type="number" inputmode="decimal" min="0" placeholder="Costo" aria-label="Costo de cada ' + esc(x.name) + ' de ' + esc(p.name) + '" value="' + (typeof cp === 'number' ? cp : '') + '"></label>';
      });
      return out + '<div class="gains" data-gains="' + p.id + '">' + costResult(p, O) + '</div></div>';
    }).join('');
    var ls = C.ownerLocals(S), copy = S.role === 'owner' && ls.length > 1 ? card('<h2>Copiar costos de otro local</h2><p class="muted">Pone los costos de los productos que se llaman igual y todavía no tienen costo aquí.</p>' +
      '<label><span class="lt">' + ic('file') + 'Copiar desde</span><select data-f="copyfrom"><option value="">Elige el local</option>' + ls.filter(function (l) { return l !== O; }).map(function (l) { return '<option value="' + esc(l.businessId) + '">' + esc(l.business) + '</option>'; }).join('') + '</select></label>' + btn('copyCosts', 'Copiar costos', 'outline')) : '';
    return header('Costos') + ownerSub() + ownerSelector(true) + copy + '<p>Lo que te cuesta comprar. Si compras por saco o por caja, pon el costo del saco o de la caja y la app calcula el de cada libra o lata. Así ves si el precio que le diste al administrador te deja ganancia.</p>' + (list || '<p>Aparecen cuando haya productos o ventas cargadas.</p>');
  }

  var KIND_NAMES = { once: 'Una vez', daily: 'Cada día', monthly: 'Cada mes', percent: '% de las ventas' };

  function shortDate(t) { var d = new Date(t); return d.getDate() + ' ' + MONTHS[d.getMonth()].slice(0, 3); }
  // 'AAAA-MM-DD' (campo de fecha) a milisegundos, en hora local. Vacío = sin fecha.
  function pickDate(v, end) {
    if (!v) return null;
    var x = String(v).split('-').map(Number);
    var t = new Date(x[0], x[1] - 1, x[2]).getTime();
    return end ? C.eod(t) : t;
  }
  function dateInput(name, label) {
    return '<label><span class="lt">' + ic('file') + label + '</span><input data-f="' + name + '" type="date" value="' + f(name) + '"></label>';
  }

  function expenseDesc(e, O) {
    var k = C.expKind(e), from = C.expFrom(e), to = e.to != null ? ' hasta ' + shortDate(e.to) : '';
    if (k === 'once') return money(e.amount) + ' · una vez · ' + shortDate(from);
    if (k === 'daily') return money(e.amount) + ' por día · desde ' + shortDate(from) + to;
    if (k === 'monthly') return money(e.amount) + ' cada mes · desde ' + shortDate(from) + to;
    var who = e.seller ? 'las ventas de ' + ((C.sellersOf(O).filter(function (v) { return v.id === e.seller; })[0] || {}).name || 'un vendedor') : 'todas las ventas';
    return e.amount + ' % de ' + who + ' · desde ' + shortDate(from) + to;
  }

  function ownerExpenses() {
    var O = ownerObj(), type = ui.form.gtype || 'once', now = Date.now(), all = ownerAll(), m1 = new Date(new Date(now).getFullYear(), new Date(now).getMonth(), 1).getTime();
    var month = all ? { lines: C.groupProfit(S, m1, now).generalLines } : C.profit(O, m1, now);
    var counted = {}; month.lines.forEach(function (l) { counted[l.id] = l.counted; });
    var list = O.expenses.slice().reverse().map(function (e) {
      var k = C.expKind(e), live = k !== 'once' && (e.to == null || e.to >= C.sod(now));
      return '<div class="expline"><div><strong>' + esc(e.what) + '</strong><div class="muted">' + esc(expenseDesc(e, O)) + '</div><div class="muted">Este mes cuenta: ' + money(counted[e.id] || 0) + '</div></div>' +
        '<div class="acts">' + (k === 'once' ? btn('repeatExpense', 'Otro igual, hoy', 'small', e.id) : '') +
        (live ? btn('stopExpense', 'Dejar de contar desde hoy', 'small', e.id) : '') + btn('delOwnerExpense', 'Quitar', 'small', e.id) + '</div></div>';
    }).join('');
    var opts = Object.keys(KIND_NAMES).map(function (k) { return '<option value="' + k + '"' + (type === k ? ' selected' : '') + '>' + KIND_NAMES[k] + '</option>'; }).join('');
    var sellers = '';
    if (type === 'percent') {
      sellers = '<label><span class="lt">' + ic('file') + 'Sobre las ventas de</span><select data-f="gseller"><option value="">Todas las ventas</option>' +
        C.sellersOf(O).map(function (v) { return '<option value="' + esc(v.id) + '"' + (ui.form.gseller === v.id ? ' selected' : '') + '>' + esc(v.name) + '</option>'; }).join('') + '</select></label>';
    }
    return header('Gastos') + ownerSub() + ownerSelector() + (all ? '<div class="alert">Estás en «Todos»: estos son gastos generales del grupo (contador, transporte común...). Para un gasto de un solo local, elígelo arriba.</div>' : '') + '<p>Alquiler, salarios, transporte... Lo que se gasta en el negocio además de la mercancía. Un salario con porcentaje son dos gastos: uno fijo y uno de %.</p>' +
      card(input('gasto', 'Concepto (ej. Salario de Ana, Viaje)') +
        '<label><span class="lt">' + ic('file') + 'Tipo de gasto</span><select data-f="gtype">' + opts + '</select></label>' +
        input('monto', type === 'percent' ? 'Porcentaje (%)' : 'Monto', 'number') + sellers +
        dateInput('gfrom', (type === 'once' ? 'Fecha' : 'Desde') + ' (vacío = hoy)') + (type === 'once' ? '' : dateInput('gto', 'Hasta (opcional)')) +
        btn('addOwnerExpense', 'Anotar gasto', 'primary')) +
      (list ? card(list) : '');
  }

  function aboutModal() {
    var end = S && S.role !== 'owner' ? C.trialEnd(S) : 0, days = Math.max(0, Math.ceil((end - Date.now()) / 86400000));
    return '<div class="modal" role="dialog" aria-modal="true" aria-label="Acerca de"><div class="box">' +
      '<img src="splash.png" alt="Mi Negocio" width="150"><div class="muted">Versión ' + C.VERSION + '</div>' +
      '<div class="who">' + ic('user') + '<span>' + esc(C.AUTHOR.name) + '</span></div>' +
      '<div class="who">' + ic('phone') + '<span>' + esc(C.AUTHOR.phone) + '</span></div>' +
      (S && S.role && S.role !== 'owner' ? '<div class="muted">' + (S.license ? licenseLine() : Date.now() > end ? 'La prueba terminó' : 'Prueba: quedan ' + days + ' de ' + C.TRIAL_DAYS + ' días') + '</div>' : '') +
      (S && S.role === 'admin' && S.solo ? btn('toAdmin', 'Pasar a administrador con vendedores', 'outline') : '') +
      (S && S.role === 'admin' ? btn('lic', S.license ? 'Licencia' : 'Activar licencia', 'outline') : '') +
      (S && S.role === 'admin' && !S.solo ? (S.group ? '<div class="muted">Dependencia de «' + esc(S.group.name) + '»</div>' : '') + (S.businessId ? btn('sendBiz', 'Enviar datos de mi negocio al dueño', 'outline') : '') + fileButton('Cargar vínculo del dueño') : '') +
      (S && S.role ? btn('backup', 'Copia de seguridad', 'primary') + (S.backupPin ? btn('changePin', 'Cambiar PIN', 'outline') : '') + (S.lastBackup ? '<div class="muted">Última copia: ' + esc(dayName(S.lastBackup) + ' ' + when(S.lastBackup)) + '</div>' : '') : '') +
      restoreButton('Restaurar copia') + btn('about', 'Cerrar', S && S.role ? 'outline' : 'primary') + '</div></div>';
  }

  function nav(items) {
    return '<nav' + (items.length > 6 ? ' class="many"' : '') + '>' + items.map(function (i) {
      return '<button class="' + (ui.tab === i[0] || (i[0] === 'resultado' && S.role === 'admin' && (ui.tab === 'costos' || ui.tab === 'gastos')) ? 'on' : '') + '" data-act="tab" data-arg="' + i[0] + '">' + ic(i[0], 'nav') + '<span>' + i[1] + '</span></button>';
    }).join('') + '</nav>';
  }

  function render() {
    var body, menu = '';
    if (ui.restore) body = restoreScreen();
    else if (ui.pinSetup) body = pinSetup();
    else if (ui.lic && S && S.role === 'admin') body = licenseScreen();
    else if (!S) body = welcome();
    else if (S.role === 'seller') {
      if (!S.products.length) body = sellerLoad();
      else {
        body = ui.tab === 'vender' ? sellerSell() : ui.tab === 'caja' ? sellerBox() : ui.tab === 'fiados' ? fiadosSeller() : ui.tab === 'cargar' ? sellerLoad() : sellerHome();
        menu = nav([['inicio', 'Inicio'], ['vender', 'Vender'], ['caja', 'Caja'], ['fiados', 'Fiados']]);
      }
    } else if (S.role === 'owner') {
      body = ui.tab === 'reportes' ? ownerReports() : ui.tab === 'costos' ? ownerCosts() : ui.tab === 'gastos' ? ownerExpenses() : ui.tab === 'locales' ? ownerLocales() : ownerHome();
      menu = nav([['resultado', 'Resultado'], ['reportes', 'Reportes'], ['costos', 'Costos'], ['gastos', 'Gastos'], ['locales', 'Locales']]);
    } else if (!S.ready) body = setup();
    else {
      var own = !!S.ownerOn;
      if (S.solo) {
        body = ui.tab === 'vender' ? asSeller(sellerSell) : ui.tab === 'caja' ? asSeller(sellerBox) : ui.tab === 'fiados' ? asSeller(fiadosSeller) : ui.tab === 'productos' ? adminProducts() : ui.tab === 'cierre' ? adminClose() :
          ui.tab === 'resultado' ? ownerHome() : ui.tab === 'costos' ? ownerCosts() : ui.tab === 'gastos' ? ownerExpenses() : adminHome();
        menu = nav([['inicio', 'Inicio'], ['vender', 'Vender'], ['caja', 'Caja'], ['fiados', 'Fiados'], ['productos', 'Inventario'], ['cierre', 'Día'], ['resultado', 'Dueño']]);
      } else if (S.almacen) {
        body = ui.tab === 'productos' ? adminProducts() : ui.tab === 'traslados' ? transfersScreen() : almacenHome();
        menu = nav([['inicio', 'Inicio'], ['productos', 'Productos'], ['traslados', 'Traslados']]);
      } else {
      body = ui.tab === 'productos' ? adminProducts() : ui.tab === 'vendedores' ? adminSellers() : ui.tab === 'cierre' ? adminClose() : ui.tab === 'fiados' ? adminFiados() :
        own && ui.tab === 'resultado' ? ownerHome() : own && ui.tab === 'costos' ? ownerCosts() : own && ui.tab === 'gastos' ? ownerExpenses() : adminHome();
      menu = nav([['inicio', 'Inicio'], ['productos', 'Productos'], ['vendedores', 'Vendedores'], ['cierre', 'Cierre'], ['fiados', 'Fiados']].concat(own ? [['resultado', 'Dueño']] : []));
      }
    }
    var keep = document.activeElement && document.activeElement.dataset && document.activeElement.dataset.q !== undefined;
    if (ui.restore || ui.pinSetup || (ui.lic && S && S.role === 'admin')) menu = '';
    root.innerHTML = '<main>' + (ui.err ? '<div class="alert" role="alert">' + esc(ui.err) + '</div>' : '') + body + '</main>' + menu + (ui.about ? aboutModal() : '') + (ui.dialog ? dialogHtml() : '');
    if (keep) { var q = root.querySelector('[data-q]'); if (q) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); } }
  }

  /* ---------- Acciones ---------- */


  // Trabajo solo: las pantallas y acciones del vendedor trabajan sobre el vendedor interno (S.me).
  var inSolo = false, SOLO_ADMIN = null;
  function selS() { return S && S.solo ? C.soloSeller(S) : S; }
  function asSeller(fn) {
    var admin = S;
    S = C.soloSeller(admin); SOLO_ADMIN = admin; inSolo = true;
    try { return fn(); } finally { S = admin; inSolo = false; }
  }
  var SELLER_ACTS = { add: 1, dec: 1, clear: 1, pay: 1, back: 1, cash: 1, transfer: 1, addExpense: 1, delExpense: 1, addWaste: 1, delWaste: 1, allBills: 1, hide: 1, openShift: 1, close: 1, closeMore: 1, fiar: 1, fiarOk: 1, cobrar: 1, delCobro: 1 };

  function clearSale() { ui.cart = {}; ui.paying = false; ui.paid = ''; ui.fiando = false; delete ui.form.fclient; delete ui.form.fname; delete ui.form.fphone; }

  function finishSale(how) {
    C.sell(S, ui.cart, how, Date.now());
    clearSale();
    ui.msg = how === 'efectivo' ? 'Venta en efectivo' : 'Transferencia anotada';
  }

  function kindOf(text) { try { return JSON.parse(text).kind; } catch (e) { return ''; } }

  var actions = {
    beAdmin: function () { S = C.newAdmin(Date.now()); },
    beSeller: function () { S = C.newSeller(Date.now()); },
    beSolo: function () { S = C.newSolo(Date.now()); ui.tab = 'inicio'; },
    beOwner: function () { S = C.newOwner(Date.now()); ui.tab = 'resultado'; },
    tab: function (a) { ui.tab = a; ui.fiando = false; ui.tr = null; ui.pl = null; ui.msg = ''; ui.form = {}; ui.edit = ''; ui.pending = null; ui.q = ''; ui.searching = false; },
    about: function () { ui.about = !ui.about; },
    toggleSummary: function () { S.summary = !S.summary; ui.sumOff = 0; ui.sumDay = 0; },
    sumMove: function (d) { ui.sumOff = Math.min(0, ui.sumOff + Number(d)); ui.sumDay = 0; },
    sumDay: function (d) { ui.sumDay = ui.sumDay === Number(d) ? 0 : Number(d); },
    search: function () { ui.searching = !ui.searching; if (!ui.searching) ui.q = ''; },
    apply: function () { C.applyInventory(S, ui.pending.text); ui.pending = null; ui.tab = 'inicio'; clearSale(); },
    discard: function () { ui.pending = null; },
    add: function (key) {
      var t = cartTiles().filter(function (x) { return x.key === key; })[0];
      if (!t || t.product.stock - baseNeed(t.pid) < t.factor) return;
      ui.cart[key] = (ui.cart[key] || 0) + 1; ui.msg = '';
    },
    dec: function (id) {
      if (ui.cart[id] > 1) ui.cart[id]--; else delete ui.cart[id];
      if (!Object.keys(ui.cart).length) { ui.paying = false; ui.paid = ''; }
    },
    addPres: function (id) {
      C.addPresentation(S, id, ui.form.presName, ui.form.presQty, ui.form.presPrice);
      ui.form.presName = ui.form.presQty = ui.form.presPrice = '';
    },
    editPres: function (arg) {
      var a = arg.split('|'), p = S.products.filter(function (x) { return x.id === a[0]; })[0];
      var x = p.pres.filter(function (y) { return y.id === a[1]; })[0];
      ui.form.editPres = x.id; ui.form.pQty = x.qty; ui.form.pPrice = x.price;
    },
    savePres: function (arg) {
      var a = arg.split('|');
      C.editPresentation(S, a[0], a[1], ui.form.pQty, ui.form.pPrice);
      delete ui.form.editPres; delete ui.form.pQty; delete ui.form.pPrice;
    },
    cancelPres: function () { delete ui.form.editPres; delete ui.form.pQty; delete ui.form.pPrice; },
    delPres: function (arg) { var a = arg.split('|'); C.removePresentation(S, a[0], a[1]); },
    delProduct: function (id) {
      var p = S.products.filter(function (x) { return x.id === id; })[0];
      ask('¿Quitar ' + p.name + '? Si ya tiene ventas guardadas, solo se oculta.', function () {
        ui.msg = C.deleteProduct(S, id) === 'oculto' ? p.name + ' se ocultó porque tiene ventas en el historial.' : p.name + ' se borró.';
      });
    },
    clear: function () { clearSale(); ui.msg = ''; },
    pay: function () {
      if (!cartTotal()) throw new Error('Toca al menos un producto.');
      ui.paying = true;
    },
    back: function () { ui.paying = false; ui.paid = ''; ui.fiando = false; },
    fiar: function () {
      if (!cartTotal()) throw new Error('Toca al menos un producto.');
      ui.fiando = true;
    },
    fiarOk: function () {
      var name = (ui.form.fname || '').trim();
      if (!name) throw new Error('Pon el nombre del cliente.');
      C.sell(S, ui.cart, 'fiado', Date.now(), { name: name, phone: ui.form.fphone || '' });
      clearSale();
      ui.msg = 'Fiado anotado a ' + name;
    },
    cobrar: function () {
      if (!ui.form.cclient) throw new Error('Elige el cliente.');
      C.addCobro(S, ui.form.cclient, ui.form.cmonto, Date.now());
      delete ui.form.cclient; delete ui.form.cmonto;
      ui.msg = 'Cobro anotado';
    },
    delCobro: function (id) { C.removeCobro(S, id); },
    client: function (id) { ui.client = ui.client === id ? '' : id; ui.form = {}; ui.msg = ''; },
    payDirect: function () {
      if (!ui.client) throw new Error('Elige el cliente.');
      C.adminCobro(S, ui.client, ui.form.dmonto, Date.now());
      delete ui.form.dmonto;
      ui.msg = 'Pago anotado';
    },
    cash: function () {
      if (ui.paid && Number(ui.paid) < cartTotal()) throw new Error('El pago no alcanza.');
      finishSale('efectivo');
    },
    transfer: function () {
      if (!cartTotal()) throw new Error('Toca al menos un producto.');
      ask('¿Ya comprobaste que llegó la transferencia?', function () { finishSale('transferencia'); });
    },
    addExpense: function () { C.addExpense(S, ui.form.gasto, ui.form.monto); ui.form = {}; },
    delExpense: function (i) { S.expenses.splice(Number(i), 1); },
    addWaste: function () {
      var f = ui.form;
      C.addWaste(S, f.wproduct, f.wqty, f.wreason || C.WASTE_REASONS[0], Date.now());
      delete f.wproduct; delete f.wqty; delete f.wreason;
    },
    delWaste: function (id) { C.removeWaste(S, id); },
    allBills: function () { ui.allBills = !ui.allBills; },
    hide: function (b) {
      var i = S.hiddenBills.indexOf(Number(b));
      if (i >= 0) S.hiddenBills.splice(i, 1);
      else { S.hiddenBills.push(Number(b)); delete S.count[b]; }
    },
    openShift: function () { C.openShift(S, ui.form.openFund, Date.now()); delete ui.form.openFund; },
    close: function () { closeTurn(true); },
    closeMore: function () { closeTurn(false); },
    resend: function () { S.lastWhere = deliver(S.lastName || fileName('cierre', S.name), S.lastFile, 'Cierre'); },
    dlg: function (i) {
      var b = ui.dialog.buttons[Number(i)];
      ui.dialog = null;
      if (b.fn) b.fn();
    },
    addSeller: function () { C.addSeller(S, ui.form.seller, []); ui.form.seller = ''; },
    addProduct: function () {
      var f = ui.form;
      if (isPacked()) C.addPackedProduct(S, { name: f.name, cat: f.cat, pack: f.unit, inner: f.inner, innerQty: f.innerQty, packPrice: f.price, innerPrice: f.innerPrice, packs: f.stock, minPacks: f.min });
      else C.addProduct(S, f);
      ui.form = { seller: f.seller }; ui.msg = '';
    },
    finish: function () {
      if (!C.setupDone(S)) throw new Error('Falta el nombre del negocio, un vendedor o los productos.');
      S.ready = true;
      ui.tab = S.solo || S.almacen ? 'inicio' : 'vendedores';
    },
    edit: function (id) {
      var p = S.products.filter(function (x) { return x.id === id; })[0];
      ui.edit = id;
      ui.form = { newPrice: p.price, newMin: p.min, entryPres: '' };
    },
    adjust: function (id) {
      var p = S.products.filter(function (x) { return x.id === id; })[0], f = ui.form;
      if (!String(f.adjBig || '').trim() && !String(f.adjRest || '').trim())
        throw new Error('Pon cuánto contaste.');
      var pr = p.pres.filter(function (x) { return x.id === (f.adjPres || (p.pres[0] && p.pres[0].id)); })[0];
      var total = (C.int(f.adjBig) ? C.int(f.adjBig) * (C.int(f.adjPer) || (pr ? pr.qty : 1)) : 0) + C.int(f.adjRest);
      ask('La existencia de ' + p.name + ' pasa de ' + p.stock + ' a ' + total + ' ' + C.pl(p.unit, total) + '. El vendedor la recibirá en el próximo inventario que le envíes. ¿Corregir?', function () {
        C.adjustStock(S, id, total);
        ui.msg = 'Existencia de ' + p.name + ' corregida.'; ui.edit = ''; ui.form = {};
      });
    },
    saveEdit: function (id) {
      var p = S.products.filter(function (x) { return x.id === id; })[0];
      if (!C.int(ui.form.newPrice)) throw new Error('Pon un precio.');
      p.price = C.int(ui.form.newPrice);
      p.min = C.int(ui.form.newMin);
      if (C.int(ui.form.entry)) C.addEntry(S, id, ui.form.entry, ui.form.entryPres, ui.form.entryPer);
      ui.edit = ''; ui.form = {};
    },
    cat: function (a) {
      var parts = a.split('|');
      var v = S.sellers.filter(function (x) { return x.id === parts[0]; })[0];
      var i = v.cats.indexOf(parts[1]);
      if (i >= 0) v.cats.splice(i, 1); else v.cats.push(parts[1]);
    },
    send: function (id) {
      var v = S.sellers.filter(function (x) { return x.id === id; })[0];
      var file = C.exportInventory(S, id);
      save();
      deliver(fileName('inventario', v.name), file, 'Inventario creado');
    },
    delSeller: function (id) {
      if (S.sellers.length === 1) throw new Error('Debe quedar al menos un vendedor.');
      ask('¿Quitar este vendedor?', function () { S.sellers = S.sellers.filter(function (x) { return x.id !== id; }); });
    },
    addBill: function () {
      var b = C.int(ui.form.bill);
      if (!b || C.BILLS.concat(S.extraBills).indexOf(b) >= 0) throw new Error('Pon una denominación nueva.');
      S.extraBills.push(b);
      ui.form = {};
      ui.msg = '';
    },
    sendDay: function (i) { deliver(fileName('reporte', S.business + 'dia'), C.exportDay(S, Number(i)), 'Reporte creado'); },
    period: function (p) { ui.period = p; },
    addOwnerExpense: function () {
      var f = ui.form, type = f.gtype || 'once';
      C.addOwnerExpense(ownerObj(), f.gasto, f.monto, type, Date.now(),
        { from: pickDate(f.gfrom), to: pickDate(f.gto, true), seller: f.gseller });
      ui.form = {};
    },
    stopExpense: function (id) { C.stopExpense(ownerObj(), id, Date.now()); },
    repeatExpense: function (id) { C.repeatExpense(ownerObj(), id, Date.now()); },
    delOwnerExpense: function (id) { var l = ownerObj().expenses; l.forEach(function (e, i) { if (e.id === id) l.splice(i, 1); }); },
    toggleAlmacen: function () { C.setAlmacen(S, !S.almacen); },
    makeTransfer: function () {
      var items = Object.keys(ui.form).filter(function (k) { return k.indexOf('tq_') === 0; }).map(function (k) { return { id: k.slice(3), qty: ui.form[k] }; });
      var t = C.makeTransfer(S, ui.form.tdest, items, Date.now());
      ui.form = {};
      deliver(fileName('traslado', t.toName + t.n), C.transferFile(S, t.id), 'Traslado N.º ' + t.n + ' creado');
    },
    resendTr: function (id) { var t = S.transfers.filter(function (x) { return x.id === id; })[0]; deliver(fileName('traslado', t.toName + t.n), C.transferFile(S, id), 'Traslado N.º ' + t.n); },
    sendWh: function () { deliver(fileName('almacen', S.business), C.exportWarehouse(S, Date.now()), 'Reporte de traslados creado'); },
    applyTr: function () {
      var prices = {};
      ui.tr.pv.items.forEach(function (it, i) { if (!it.exists) prices[i] = ui.form['tp' + i]; });
      var pv = C.applyTransfer(S, ui.tr.text, prices, Date.now());
      ui.tr = null; ui.form = {};
      inform('Traslado N.º ' + pv.n + ' cargado: ya está en tu inventario.');
    },
    cancelTr: function () { ui.tr = null; ui.form = {}; },
    sendPrices: function () { deliver(fileName('precios', S.business), C.exportPrices(S, Date.now()), 'Lista de precios creada'); },
    togglePl: function () { ui.pl.create = !ui.pl.create; },
    cancelPl: function () { ui.pl = null; },
    applyPl: function () {
      var n = C.applyPrices(S, ui.pl.text, ui.pl.create, Date.now());
      ui.pl = null;
      inform(n ? 'Listo: ' + n + ' producto(s) actualizados.' : 'No había nada que cambiar.');
    },
    selLocal: function (id) { ui.sel = id; ui.form = {}; ui.msg = ''; },
    makeGroup: function () { C.createGroup(S, ui.form.gname); ui.form = {}; ui.msg = 'Grupo creado.'; },
    sendLink: function () { deliver(fileName('vinculo', S.group.name), C.makeLink(S), 'Vínculo creado'); },
    sendBiz: function () { ui.about = false; deliver(fileName('negocio', S.business), C.exportBusiness(S), 'Datos de tu negocio listos'); },
    copyCosts: function () {
      var to = curLocal();
      if (!ui.form.copyfrom) throw new Error('Elige de qué local copiar.');
      var n = C.copyCosts(S, ui.form.copyfrom, to.businessId);
      inform(n ? 'Se copiaron ' + n + ' costo(s).' : 'No había costos nuevos para copiar: los productos no se llaman igual o ya tienen costo.');
    },
    toggleOwner: function () {
      if (C.isDependency(S)) throw new Error('Esta licencia es de dependencia: el dueño ve las cuentas en su propio teléfono.');
      S.ownerOn = !S.ownerOn;
      if (S.ownerOn) { S.summary = true; ui.tab = 'resultado'; } else ui.tab = 'inicio';
    },
    backup: function () {
      ui.about = false;
      if (!S.backupPin) { ui.pinSetup = true; ui.form.pin1 = ui.form.pin2 = ''; return; }
      makeCopy();
    },
    changePin: function () { ui.about = false; ui.pinSetup = true; ui.form.pin1 = ui.form.pin2 = ''; },
    cancelPin: function () { ui.pinSetup = false; },
    savePin: function () {
      var a = ui.form.pin1 || '', b = ui.form.pin2 || '';
      if (!C.validPin(a)) throw new Error('El PIN debe tener exactamente 6 números.');
      if (a !== b) throw new Error('Los dos PIN no son iguales.');
      S.backupPin = a;
      ui.pinSetup = false; ui.form.pin1 = ui.form.pin2 = '';
      makeCopy();
    },
    cancelRestore: function () { ui.restore = null; ui.form.rpin = ''; },
    doRestore: function () {
      var data = C.readBackup(ui.restore.text, ui.form.rpin || '');
      S = data;
      S.lastBackup = S.lastBackup || ui.restore.time;
      ui.restore = null; ui.form.rpin = ''; ui.tab = S.role === 'owner' ? 'resultado' : 'inicio'; ui.pending = null; ui.cart = {};
      inform('Copia restaurada. Ya tienes tu negocio como estaba.');
    },
    lic: function () { ui.about = false; ui.lic = true; ui.form.lcode = ''; },
    cancelLic: function () { ui.lic = false; },
    doActivate: function () {
      C.activate(S, ui.form.lcode);
      ui.lic = false; ui.form.lcode = '';
      inform((C.isDependency(S) ? 'Licencia de dependencia activada' : 'Licencia activada') + ': hasta ' + S.license.limit + ' vendedores. Gracias por tu compra.');
    },
    toAdmin: function () {
      ui.about = false;
      ask('¿Pasar a administrador con vendedores? Conservas tus productos, ventas y costos. La pestaña Vender desaparece de este teléfono y agregas vendedores con su propio teléfono.', function () {
        C.soloToAdmin(S); ui.tab = 'vendedores';
        inform('Listo. Ahora agrega a tus vendedores en la pestaña Vendedores.');
      });
    },
    noWork: function (id) { C.setOff(S, id, true); },
    undoNoWork: function (id) { C.setOff(S, id, false); },
    closeDay: function () {
      ask('¿Cerrar el día con ' + S.closings.length + ' cierre(s) cargado(s)?', function () {
        C.closeDay(S, Date.now());
        if (S.backupPin) makeCopy('Día cerrado. ');
        else ui.dialog = { text: 'Día cerrado. Te recomendamos crear una copia de seguridad para no perder tu negocio si pierdes o cambias el teléfono.', buttons: [{ label: 'Ahora no', cls: 'outline' }, { label: 'Crear copia', cls: 'primary', fn: function () { ui.pinSetup = true; ui.form.pin1 = ui.form.pin2 = ''; } }] };
      });
    }
  };


  function makeCopy(prefix) {
    S.lastBackup = Date.now();
    var file = C.makeBackup(S, S.backupPin, S.lastBackup);
    deliver(fileName('copia', S.business || 'negocio'), file, (prefix || '') + 'Copia de seguridad creada');
    ui.dialog.text += '\nEnvíala a otro teléfono o a tu WhatsApp. Sin tu PIN no se puede abrir.';
  }


  // Trabajo solo: cerrar la caja suma el cierre al día, sin archivos.
  function soloCloseTurn(last) {
    var admin = SOLO_ADMIN, empty = !S.sales.length && !S.expenses.length;
    ask((empty ? 'No hay ventas ni gastos en este turno. ' : '') + (last ? '¿Cerrar la caja de hoy? Las ventas se suman al día y la caja queda cerrada.' :
      '¿Cerrar este turno? Después podrás abrir la caja otra vez hoy; el día no se puede cerrar hasta que cierres el último turno.'), function () {
      C.soloClose(admin, Date.now(), last);
      clearSale();
      inform(last ? 'Caja cerrada. Ya está sumada al día; cuando quieras, cierra el día en la pestaña Día.' : 'Turno cerrado. Abre la caja otra vez cuando empieces el siguiente.');
    });
  }

  function closeTurn(last) {
    if (inSolo) return soloCloseTurn(last);
    var empty = !S.sales.length && !S.expenses.length;
    ask((empty ? 'No hay ventas ni gastos en este turno. ' : '') + (last ? '¿Cerrar el turno? Se crea el archivo para el administrador y se guarda en el teléfono. La caja queda cerrada.' :
      '¿Cerrar este turno? Se avisa al administrador que hoy vendrá otro cierre tuyo, y no podrá cerrar el día sin él.'), function () {
      var file = C.closeShift(S, Date.now(), last), name = fileName('cierre', S.name);
      S.lastName = name;
      S.lastWhere = deliver(name, file, 'Cierre creado');
      save();
      clearSale();
    });
  }

  function run(fn) {
    ui.err = '';
    try { fn(); save(); } catch (e) { ui.err = e.message; }
    render();
  }

  root.addEventListener('click', function (ev) {
    var el = ev.target.closest('[data-act]');
    if (!el) return;
    var act = el.dataset.act;
    run(function () { if (S && S.solo && SELLER_ACTS[act]) asSeller(function () { actions[act](el.dataset.arg); }); else actions[act](el.dataset.arg); if (S && S.solo) C.soloDone(S); });
    if (act === 'tab' || ui.err) window.scrollTo(0, 0);
  });

  root.addEventListener('input', function (ev) {
    var t = ev.target;
    if (t.dataset.f) {
      ui.form[t.dataset.f] = t.type === 'checkbox' ? t.checked : t.value;
      var key = t.dataset.f;
      if (key === 'fclient') {
        var kc = C.sellerClients(selS()).filter(function (x) { return x.id === t.value; })[0];
        ui.form.fname = kc ? kc.name : ''; ui.form.fphone = kc ? kc.phone : ''; render();
      } else if (key === 'unit' || key === 'inner' || key === 'gtype') render();
      else if (isPacked() && (key === 'price' || key === 'innerQty' || key === 'innerPrice' || key === 'stock')) {
        if (key === 'innerPrice') ui.form.innerTouched = t.value !== '';
        else if (!ui.form.innerTouched) {
          ui.form.innerPrice = C.packProposal(ui.form.price, ui.form.innerQty) || '';
          var ip = root.querySelector('[data-f="innerPrice"]'); if (ip) ip.value = ui.form.innerPrice;
        }
        var ps = document.getElementById('packsum'); if (ps) ps.textContent = packSummary();
      }
    }
    else if (t.dataset.q !== undefined) { ui.q = t.value; render(); }
    else if (t.dataset.paid !== undefined) {
      ui.paid = t.value;
      document.getElementById('change').textContent = changeText(cartTotal());
    } else if (t.dataset.bill) {
      var sv = selS(); sv.count[t.dataset.bill] = C.int(t.value); save();
      document.getElementById('sum').innerHTML = boxSummary(C.totals(sv));
    } else if (t.dataset.fund !== undefined) {
      var sf = selS(); sf.fund = C.int(t.value); save();
      document.getElementById('sum').innerHTML = boxSummary(C.totals(sf));
    } else if (t.dataset.cost !== undefined) {
      var Oc = ownerObj();
      C.setCost(Oc, t.dataset.cost, t.value);
      // Si el costo se puso directo por unidad, los costos por saco o caja anotados antes ya no valen.
      Object.keys(Oc.costPack || {}).forEach(function (k) {
        if (k.indexOf(t.dataset.cost + '|') === 0) { delete Oc.costPack[k]; var pb = root.querySelector('[data-costpack="' + k + '"]'); if (pb) pb.value = ''; }
      });
      save(); refreshCost(t.dataset.cost);
    } else if (t.dataset.costpack !== undefined) {
      var ids = t.dataset.costpack.split('|'), O = ownerObj();
      var cp = C.catalog(O).filter(function (x) { return x.id === ids[0]; })[0];
      var px = cp && cp.pres.filter(function (x) { return x.id === ids[1]; })[0];
      if (px) C.setCostPack(O, ids[0], ids[1], px.qty, t.value);
      save();
      var unitBox = root.querySelector('[data-cost="' + ids[0] + '"]');
      if (unitBox && typeof O.costs[ids[0]] === 'number') unitBox.value = O.costs[ids[0]];
      refreshCost(ids[0]);
    } else if (t.dataset.business !== undefined) {
      S.business = t.value; save();
    }
  });

  root.addEventListener('change', function (ev) {
    var t = ev.target;
    if (t.dataset.restore !== undefined && t.files.length) {
      var rr = new FileReader();
      rr.onload = function () {
        run(function () {
          var text = String(rr.result), info = C.backupInfo(text);
          ui.about = false; ui.restore = { text: text, business: info.business, role: info.role, time: info.time }; ui.form.rpin = '';
        });
        window.scrollTo(0, 0);
      };
      rr.readAsText(t.files[0]);
      return;
    }
    if (t.dataset.file === undefined || !t.files.length) return;
    var reader = new FileReader();
    reader.onload = function () {
      run(function () {
        var text = String(reader.result);
        if (S.role === 'seller') {
          var p = C.previewInventory(S, text);
          p.text = text;
          ui.pending = p;
        } else if (S.role === 'owner') {
          if (kindOf(text) === 'negocio') { var lc = C.addLocal(S, text); ui.msg = 'Local agregado: ' + lc.business; ui.sel = ''; } else C.importDay(S, text);
        } else if (kindOf(text) === 'traslado') {
          var pvw = C.previewTransfer(S, text); ui.tr = { text: text, pv: pvw }; ui.tab = 'productos'; ui.form = {};
          pvw.items.forEach(function (it, i) { if (!it.exists) ui.form['tp' + i] = it.price; });
        } else if (kindOf(text) === 'precios') {
          ui.pl = { text: text, pv: C.previewPrices(S, text), create: false }; ui.tab = 'productos'; ui.form = {};
        } else if (kindOf(text) === 'vinculo') { C.applyLink(S, text); ui.about = false; inform('Listo: tu negocio es dependencia de «' + S.group.name + '». Tus reportes solo los puede cargar tu dueño.'); }
        else C.importClosing(S, text);
      });
      window.scrollTo(0, 0);
    };
    reader.readAsText(t.files[0]);
  });

  render();
  // Versión web: pide al navegador que no borre los datos de la app.
  try { if (window.MN_WEB && navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) { /* sin soporte */ }
  var splash = document.getElementById('splash');
  setTimeout(function () {
    splash.classList.add('out');
    setTimeout(function () { splash.remove(); }, 400);
  }, 1500);
})();
