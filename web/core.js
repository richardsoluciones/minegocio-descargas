/* Lógica de Mi Negocio: sin interfaz, sin internet. */
(function (root) {
  'use strict';

  var DAY = 86400000;
  var TRIAL_DAYS = 15;
  var VERSION = '0.7.2';
  var Ed = typeof module !== 'undefined' ? require('./ed25519.js') : root.Ed;
  // Unidades en que se vende suelto, y empaques (caja, saco...) que traen unidades adentro.
  var SELL_UNITS = ['unidad', 'libra', 'kilo', 'litro', 'lata', 'pomo', 'botella', 'paquete', 'vaso', 'taza'];
  var PACKS = ['caja', 'saco', 'bolsa', 'cartón'];
  var UNITS = SELL_UNITS.concat(PACKS);
  var BILLS = [1, 3, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000];
  // Catálogo fijo: el número es también el del icono.
  var GROUPS = ['Alimentos y productos de consumo', 'Hogar y cuidado personal', 'Comercio y productos especializados'];
  var CATALOG = [
    [1, 0, 'Granos y alimentos básicos'], [2, 0, 'Carnes y embutidos'], [3, 0, 'Pescados y mariscos'],
    [4, 0, 'Frutas y vegetales'], [5, 0, 'Lácteos y huevos'], [6, 0, 'Panadería y repostería'],
    [7, 0, 'Comidas preparadas y comida rápida'], [8, 0, 'Dulces, confituras y snacks'], [9, 0, 'Bebidas'],
    [10, 0, 'Conservas y enlatados'], [11, 0, 'Congelados y refrigerados'], [12, 0, 'Ingredientes, aceite, condimentos y especias'],
    [13, 1, 'Limpieza del hogar'], [14, 1, 'Higiene personal y belleza'], [15, 1, 'Hogar y utensilios de cocina'],
    [16, 1, 'Bebés y niños'], [17, 1, 'Mascotas'],
    [18, 2, 'Papelería y material de oficina'], [19, 2, 'Ropa, calzado y accesorios'], [20, 2, 'Electrónica y accesorios'],
    [21, 2, 'Ferretería y herramientas'], [22, 2, 'Juguetes y entretenimiento'], [23, 2, 'Regalos y artículos decorativos'],
    [24, 2, 'Otros productos']
  ].map(function (c) { return { n: c[0], group: c[1], name: c[2] }; });
  // Nombres de la versión 0.1.
  var OLD_CATS = { 'Bebidas': 'Bebidas', 'Cárnicos': 'Carnes y embutidos', 'Granos': 'Granos y alimentos básicos', 'Confituras': 'Dulces, confituras y snacks',
    'Ingredientes, condimentos y especias': 'Ingredientes, aceite, condimentos y especias' };
  var AUTHOR = { name: 'Richard Soluciones', phone: '+53 54657962' };

  function catNumber(name) {
    var c = CATALOG.filter(function (x) { return x.name === name; })[0];
    return c ? c.n : 24;
  }

  function migrate(s) {
    var fix = function (n) { return OLD_CATS[n] || n; };
    (s.products || []).forEach(function (p) { p.cat = fix(p.cat); p.unit = p.unit || 'unidad'; p.pres = p.pres || []; });
    (s.sellers || []).forEach(function (v) {
      var seen = {};
      v.cats = v.cats.map(fix).filter(function (c) { return seen[c] ? false : (seen[c] = true); });
    });
    // Vendedores de antes de existir "abrir caja": si estaban a mitad de turno siguen abiertos.
    if (s.role === 'seller' && s.open === undefined) { s.open = true; s.openDay = dayKey(s.lastSeen || Date.now()); s.openTime = s.lastSeen || 0; }
    if (s.role === 'admin') s.ledger = s.ledger || [];
    if (s.role === 'admin') { s.transfers = s.transfers || []; s.received = s.received || []; s.recv = s.recv || []; }
    if (s.role === 'owner') { s.more = s.more || []; s.general = s.general || []; }
    if (s.role === 'seller') { s.cobros = s.cobros || []; s.clients = s.clients || []; }
    if (s.license) { try { s.license = checkLicense(s, s.license.code); } catch (e) { s.license = null; } }
    return s;
  }

  // ---------- Copia de seguridad cifrada con PIN de 6 números ----------
  // El PIN no se guarda en el archivo: sin él no hay forma de abrirlo.
  var KDF_ROUNDS = 3000;
  function validPin(p) { return /^\d{6}$/.test(String(p)); }
  function utf8(s) { return unescape(encodeURIComponent(s)); }
  function unutf8(b) { return decodeURIComponent(escape(b)); }
  function toHex(b) { var o = ''; for (var i = 0; i < b.length; i++) o += ('0' + b.charCodeAt(i).toString(16)).slice(-2); return o; }
  function fromHex(h) { var o = ''; for (var i = 0; i + 1 < h.length; i += 2) o += String.fromCharCode(parseInt(h.substr(i, 2), 16)); return o; }
  function randomHex(n) {
    var out = '', i;
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) { var a = new Uint8Array(n); crypto.getRandomValues(a); for (i = 0; i < n; i++) out += ('0' + a[i].toString(16)).slice(-2); return out; }
    for (i = 0; i < n; i++) out += ('0' + Math.floor(Math.random() * 256).toString(16)).slice(-2);
    return out;
  }
  function deriveKey(pin, salt) {
    var k = sha256(salt + ':' + pin);
    for (var i = 0; i < KDF_ROUNDS; i++) k = sha256(k + salt + pin);
    return k;
  }
  function xorStream(bytes, key) {
    var out = '', block = '', j;
    for (var i = 0; i < bytes.length; i++) {
      j = i % 32;
      if (j === 0) block = fromHex(sha256(key + ':' + (i / 32)));
      out += String.fromCharCode(bytes.charCodeAt(i) ^ block.charCodeAt(j));
    }
    return out;
  }
  function makeBackup(state, pin, now) {
    if (!validPin(pin)) throw new Error('El PIN debe tener 6 números.');
    var salt = randomHex(16), key = deriveKey(pin, salt);
    var data = toHex(xorStream(utf8(JSON.stringify(state)), key));
    return JSON.stringify({ app: 'mi-quiosco', kind: 'copia', business: state.business || '', role: state.role || '', time: now, version: VERSION,
      salt: salt, data: data, mac: sha256(key + 'mac' + data) });
  }
  function backupInfo(text) {
    var f;
    try { f = JSON.parse(text); } catch (e) { throw new Error('El archivo no es de Mi Negocio.'); }
    if (!f || f.app !== 'mi-quiosco') throw new Error('El archivo no es de Mi Negocio.');
    if (f.kind !== 'copia') throw new Error('Ese archivo no es una copia de seguridad.');
    return { business: f.business, role: f.role, time: f.time };
  }
  function readBackup(text, pin) {
    backupInfo(text);
    var f = JSON.parse(text);
    if (!validPin(pin)) throw new Error('El PIN debe tener 6 números.');
    var key = deriveKey(pin, f.salt);
    if (f.mac !== sha256(key + 'mac' + f.data)) throw new Error('PIN incorrecto o archivo dañado.');
    return migrate(JSON.parse(unutf8(xorStream(fromHex(f.data), key))));
  }
  // Detecta cambios hechos a mano en un archivo. No es protección contra un programador.
  var SEAL = 'mi-quiosco/v1/7f3a9c';

  function sha256(text) {
    var bytes = new TextEncoder().encode(text);
    var k = [], h = [], n = 2, found = 0;
    function frac(x) { return ((x - Math.floor(x)) * 4294967296) | 0; }
    while (found < 64) {
      var prime = true;
      for (var d = 2; d * d <= n; d++) if (n % d === 0) { prime = false; break; }
      if (prime) {
        if (found < 8) h[found] = frac(Math.pow(n, 1 / 2));
        k[found] = frac(Math.pow(n, 1 / 3));
        found++;
      }
      n++;
    }
    var len = (((bytes.length + 8) >> 6) + 1) * 16;
    var m = new Int32Array(len);
    for (var i = 0; i < bytes.length; i++) m[i >> 2] |= bytes[i] << (24 - (i % 4) * 8);
    m[bytes.length >> 2] |= 0x80 << (24 - (bytes.length % 4) * 8);
    m[len - 1] = bytes.length * 8;
    function r(x, s) { return (x >>> s) | (x << (32 - s)); }
    var w = new Int32Array(64);
    for (var off = 0; off < len; off += 16) {
      var a = h[0], b = h[1], c = h[2], e = h[4], f = h[5], g = h[6], dd = h[3], hh = h[7];
      for (var t = 0; t < 64; t++) {
        if (t < 16) w[t] = m[off + t];
        else {
          var x = w[t - 15], y = w[t - 2];
          w[t] = (w[t - 16] + (r(x, 7) ^ r(x, 18) ^ (x >>> 3)) + w[t - 7] + (r(y, 17) ^ r(y, 19) ^ (y >>> 10))) | 0;
        }
        var t1 = (hh + (r(e, 6) ^ r(e, 11) ^ r(e, 25)) + ((e & f) ^ (~e & g)) + k[t] + w[t]) | 0;
        var t2 = ((r(a, 2) ^ r(a, 13) ^ r(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
        hh = g; g = f; f = e; e = (dd + t1) | 0; dd = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      var add = [a, b, c, dd, e, f, g, hh];
      for (var j = 0; j < 8; j++) h[j] = (h[j] + add[j]) | 0;
    }
    return h.map(function (v) { return ('00000000' + (v >>> 0).toString(16)).slice(-8); }).join('');
  }

  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function pack(kind, data) {
    var body = JSON.stringify(data);
    return JSON.stringify({ app: 'mi-quiosco', kind: kind, body: body, seal: sha256(SEAL + kind + body + SEAL) });
  }

  function unpack(text, kind) {
    var f;
    try { f = JSON.parse(text); } catch (e) { throw new Error('El archivo no es de Mi Negocio.'); }
    if (!f || f.app !== 'mi-quiosco') throw new Error('El archivo no es de Mi Negocio.');
    if (f.kind !== kind) throw new Error(kind === 'inventario' ? 'Ese archivo no es un inventario.' : kind === 'dia' ? 'Ese archivo no es un reporte del día.' : kind === 'negocio' ? 'Ese archivo no son los datos de un negocio.' : kind === 'vinculo' ? 'Ese archivo no es un vínculo del dueño.' : kind === 'traslado' ? 'Ese archivo no es un traslado.' : kind === 'precios' ? 'Ese archivo no es una lista de precios.' : 'Ese archivo no es un cierre.');
    if (f.seal !== sha256(SEAL + f.kind + f.body + SEAL)) throw new Error('El archivo fue modificado o está dañado.');
    return JSON.parse(f.body);
  }

  function int(v) {
    var n = Math.floor(Number(v));
    return isFinite(n) && n > 0 ? n : 0;
  }

  function sum(list, fn) {
    return list.reduce(function (a, x) { return a + fn(x); }, 0);
  }

  function newAdmin(now) {
    return { role: 'admin', business: '', businessId: uid(), trialStart: now, lastSeen: now,
      products: [], sellers: [], closings: [], days: [], extraBills: [], closedDates: [], ledger: [], summary: false, ownerOn: false, own: { costs: {}, expenses: [] } };
  }

  function newSeller(now) {
    return { role: 'seller', business: '', businessId: '', sellerId: '', name: '', seq: 0, trialEnd: 0, lastSeen: now,
      open: false, openDay: '', openTime: 0, products: [], sales: [], expenses: [], wastes: [], cobros: [], clients: [], fund: 0, count: {}, hiddenBills: [], extraBills: [], closeN: 0, lastFile: '', lastName: '', lastWhere: '' };
  }

  function trialEnd(s) {
    return s.role === 'admin' ? s.trialStart + TRIAL_DAYS * DAY : s.trialEnd;
  }

  // Vencida la prueba, o si atrasaron la fecha del teléfono, no se registra nada nuevo.
  function blocked(s, now) {
    if (licensed(s)) return '';
    if (now < s.lastSeen - DAY) return 'La fecha del teléfono está atrasada.';
    if (now > trialEnd(s)) return 'Los 15 días de prueba terminaron.';
    return '';
  }


  // ---------- Licencia ----------
  // La app solo lleva la clave PÚBLICA: comprueba códigos pero no puede fabricarlos.
  var LIC_PUB = 'ef8cb1fbc8a1f7fa71ba08abf232c8bf3ad8796daa900ff1f651eac0dbf0ae68';
  var DEFAULT_SELLERS = 10;
  var B32 = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  function hexBytes(h) { var o = new Uint8Array(h.length / 2); for (var i = 0; i < o.length; i++) o[i] = parseInt(h.substr(i * 2, 2), 16); return o; }
  function strBytes(t) { var b = utf8(t), o = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) o[i] = b.charCodeAt(i); return o; }
  function b32enc(bytes) {
    var out = '', bits = 0, acc = 0;
    for (var i = 0; i < bytes.length; i++) { acc = (acc << 8) | bytes[i]; bits += 8; while (bits >= 5) { out += B32[(acc >> (bits - 5)) & 31]; bits -= 5; } acc &= (1 << bits) - 1; }
    if (bits) out += B32[(acc << (5 - bits)) & 31];
    return out;
  }
  function b32dec(text) {
    var bytes = [], bits = 0, acc = 0;
    for (var i = 0; i < text.length; i++) { var v = B32.indexOf(text[i]); if (v < 0) return null; acc = (acc << 5) | v; bits += 5; if (bits >= 8) { bytes.push((acc >> (bits - 8)) & 255); bits -= 8; acc &= (1 << bits) - 1; } }
    return new Uint8Array(bytes);
  }
  // Código corto del negocio (el que el cliente te manda por WhatsApp).
  function bizCode(s) {
    var h = fromHex(sha256('negocio:' + s.businessId)), raw = new Uint8Array(5);
    for (var i = 0; i < 5; i++) raw[i] = h.charCodeAt(i);
    var c = b32enc(raw);
    return c.slice(0, 4) + '-' + c.slice(4, 8);
  }
  // Tipo de licencia: 1 = negocio individual, 2 = dependencia de un grupo (sin módulo del dueño en su teléfono).
  function licMessage(code, limit, type) { return strBytes(type ? 'MQ2|' + code.replace('-', '') + '|' + limit + '|' + type : 'MQ1|' + code.replace('-', '') + '|' + limit); }
  function groups(t) { return t.replace(/(.{5})/g, '$1-').replace(/-$/, ''); }
  // Tu herramienta privada genera esto: límite de vendedores + firma.
  function makeLicenseCode(seedHex, code, limit, type) {
    type = type === 2 ? 2 : 1;
    var sig = Ed.sign(licMessage(code, limit, type), hexBytes(seedHex)), all = new Uint8Array(66);
    all[0] = limit; all[1] = type; all.set(sig, 2);
    return groups(b32enc(all));
  }
  // Devuelve el límite de vendedores si el código es válido para ese negocio.
  function checkLicense(s, text) {
    var clean = String(text || '').toUpperCase().replace(/[^A-Z2-9]/g, ''), bytes = b32dec(clean);
    if (!bytes || bytes.length < 65) throw new Error('El código de activación no es válido.');
    // 65 bytes: código viejo (individual). 66 bytes: lleva el tipo.
    var old = bytes.length < 66, limit = bytes[0], type = old ? 1 : bytes[1];
    bytes = old ? bytes.slice(0, 65) : bytes.slice(0, 66);
    if (!limit || (type !== 1 && type !== 2) || !Ed.verify(bytes.slice(old ? 1 : 2), licMessage(bizCode(s), limit, old ? 0 : type), hexBytes(LIC_PUB)))
      throw new Error('Ese código no es de este negocio o está mal escrito.');
    return { code: clean, limit: limit, type: type === 2 ? 'dependencia' : 'individual' };
  }
  function licensed(s) { return !!(s && s.license); }
  function isDependency(s) { return !!(s && s.license && s.license.type === 'dependencia'); }
  function sellerLimit(s) { return licensed(s) ? s.license.limit : DEFAULT_SELLERS; }
  function activate(s, text) {
    if (s.role !== 'admin') throw new Error('La licencia se activa en el teléfono del administrador.');
    var lic = checkLicense(s, text);
    if (lic.type === 'dependencia' && s.solo) throw new Error('Una dependencia necesita vendedores: pasa primero a administrador con vendedores.');
    s.license = lic;
    if (lic.type === 'dependencia') { s.ownerOn = false; s.summary = false; }
  }
  // Vencida la prueba sin licencia, el administrador solo consulta y reenvía lo ya hecho.
  function needLicense(s, now, what) {
    var why = blocked(s, now);
    if (why) throw new Error(why + ' Activa la licencia para ' + what + '.');
  }


  // ---------- Trabajo solo ----------
  // Un teléfono hace de administrador y de vendedor. El "vendedor" (a.me) comparte los productos del
  // administrador, así que vende y anota sobre la misma existencia; al cerrar la caja su cierre entra solo.
  var SOLO_ID = 'self';
  function newSolo(now) {
    var a = newAdmin(now);
    a.solo = true; a.ownerOn = true; a.summary = true;
    a.sellers = [{ id: SOLO_ID, name: 'Yo', cats: CATALOG.map(function (c) { return c.name; }), seq: 0, lastN: 0 }];
    a.me = null;
    return a;
  }
  function soloSeller(a) {
    var m = a.me;
    if (!m) { m = a.me = newSeller(a.lastSeen); }
    m.sellerId = SOLO_ID; m.name = 'Yo'; m.businessId = a.businessId; m.business = a.business;
    m.extraBills = a.extraBills; m.trialEnd = trialEnd(a); m.license = a.license || null;
    if (a.lastSeen > m.lastSeen) m.lastSeen = a.lastSeen;
    // La lista de productos es la del administrador (mismos objetos) y no se guarda dos veces.
    Object.defineProperty(m, 'products', { value: a.products.filter(function (p) { return !p.hidden; }), enumerable: false, writable: true, configurable: true });
    Object.defineProperty(m, 'clients', { value: ledgerBalances(a).map(function (c) { return { id: c.id, name: c.name, phone: c.phone, balance: c.balance }; }), enumerable: false, writable: true, configurable: true });
    a.products.forEach(function (p) { p.holder = SOLO_ID; });
    return m;
  }
  function soloDone(a) {
    if (a.me && a.me.lastSeen > a.lastSeen) a.lastSeen = a.me.lastSeen;
  }
  // Cierra la caja y suma el cierre al día, sin archivos.
  function soloClose(a, now, last) {
    var m = soloSeller(a);
    if (m.open && (a.closedDates || []).indexOf(m.openDay) >= 0)
      throw new Error('Esa caja se abrió el ' + m.openDay.split('-').reverse().join('/') + ' y ese día ya lo cerraste.');
    var file = closeShift(m, now, last);
    m.lastFile = ''; m.lastName = ''; m.lastWhere = '';
    importClosing(a, file, now, true);
    soloDone(a);
    return file;
  }
  // Pasar a administrador con vendedores: el día debe estar cerrado y la caja también.
  function soloToAdmin(a) {
    if (!a.solo) throw new Error('Este teléfono ya es administrador.');
    if (a.me && a.me.open) throw new Error('Cierra tu caja antes de pasar a administrador.');
    if (a.closings.length) throw new Error('Cierra el día antes de pasar a administrador.');
    a.solo = false;
    a.sellers = a.sellers.filter(function (v) { return v.id !== SOLO_ID; });
    a.products.forEach(function (p) { p.holder = ''; p.rev++; });
    delete a.me;
  }


  // ---------- Fiados ----------
  function norm(t) { return String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ''); }
  function clientId(name) { return 'c-' + norm(name); }
  function cleanClient(c) {
    var name = String((c && c.name) || '').trim().replace(/\s+/g, ' ');
    if (!norm(name)) throw new Error('Pon el nombre del cliente.');
    return { id: clientId(name), name: name, phone: String((c && c.phone) || '').trim() };
  }
  function byName(x, y) { return x.name.localeCompare(y.name, 'es'); }
  // Libro de deudas del administrador: saldo de cada cliente a partir de fiados y cobros.
  function ledgerBalances(a) {
    var map = {};
    (a.ledger || []).forEach(function (e) {
      var c = map[e.client.id] || (map[e.client.id] = { id: e.client.id, name: e.client.name, phone: '', balance: 0, last: 0 });
      c.name = e.client.name; if (e.client.phone) c.phone = e.client.phone;
      c.balance += e.type === 'fiado' ? e.amount : -e.amount;
      if (e.time > c.last) c.last = e.time;
    });
    return Object.keys(map).map(function (k) { return map[k]; }).sort(byName);
  }
  // Lo que este vendedor anotó en el turno y todavía no está en el libro.
  function pendingOf(s, id) {
    return sum((s.sales || []).filter(function (x) { return x.how === 'fiado' && x.client && x.client.id === id; }), function (x) { return x.total; }) -
      sum((s.cobros || []).filter(function (x) { return x.client.id === id; }), function (x) { return x.amount; });
  }
  // Clientes con su saldo, como los ve un vendedor: lo que sabía al último envío más lo suyo de este turno.
  function sellerClients(s) {
    var map = {};
    (s.clients || []).forEach(function (c) { map[c.id] = { id: c.id, name: c.name, phone: c.phone || '', base: c.balance || 0 }; });
    (s.sales || []).forEach(function (x) { if (x.how === 'fiado' && x.client && !map[x.client.id]) map[x.client.id] = { id: x.client.id, name: x.client.name, phone: x.client.phone || '', base: 0 }; });
    return Object.keys(map).map(function (k) { var c = map[k]; c.balance = c.base + pendingOf(s, c.id); return c; }).sort(byName);
  }
  function addCobro(s, id, amount, now) {
    var why = blocked(s, now);
    if (why) throw new Error(why);
    needOpen(s);
    amount = int(amount);
    if (!amount) throw new Error('Pon cuánto te pagó.');
    var c = sellerClients(s).filter(function (x) { return x.id === id; })[0];
    if (!c || c.balance <= 0) throw new Error('Ese cliente no debe nada.');
    if (amount > c.balance) throw new Error(c.name + ' debe ' + c.balance + ' CUP; no puedes cobrar más.');
    (s.cobros = s.cobros || []).push({ id: uid(), client: { id: c.id, name: c.name, phone: c.phone }, amount: amount, time: now });
    touch(s, now);
  }
  function removeCobro(s, id) { s.cobros = (s.cobros || []).filter(function (x) { return x.id !== id; }); }
  // El administrador anota un pago directo (fuera de cualquier caja).
  function adminCobro(a, id, amount, now) {
    needLicense(a, now, 'registrar cobros');
    amount = int(amount);
    if (!amount) throw new Error('Pon cuánto pagó.');
    var c = ledgerBalances(a).filter(function (x) { return x.id === id; })[0];
    if (!c || c.balance <= 0) throw new Error('Ese cliente no debe nada.');
    if (amount > c.balance) throw new Error(c.name + ' debe ' + c.balance + ' CUP; no puede pagar más.');
    (a.ledger = a.ledger || []).push({ id: uid(), type: 'cobro', client: { id: c.id, name: c.name, phone: c.phone }, amount: amount, time: now, day: dayKey(now), who: 'admin', name: 'Administrador', direct: true });
  }
  function movements(a, id) {
    return (a.ledger || []).filter(function (e) { return e.client.id === id; }).sort(function (x, y) { return y.time - x.time; });
  }
  // Lo que se debe al dueño: en vivo si el dueño está en el administrador; si no, lo del último reporte recibido.
  function receivable(o) {
    if (o.receivableLive) return o.receivableLive;
    var best = null;
    (o.reports || []).forEach(function (r) { if (r.receivable && (!best || r.time > best.time)) best = r; });
    return best ? { total: sum(best.receivable, function (x) { return x.balance; }), list: best.receivable, time: best.time } : { total: 0, list: [], time: 0 };
  }

  function touch(s, now) {
    if (now > s.lastSeen) s.lastSeen = now;
  }

  function setupDone(a) {
    return !!(a.business.trim() && (a.almacen || a.sellers.length) && a.products.some(function (p) { return !p.hidden; }));
  }

  function addProduct(a, p) {
    var name = String(p.name || '').trim(), price = int(p.price);
    if (!name || !price) throw new Error('Pon nombre y precio.');
    if (!CATALOG.some(function (c) { return c.name === p.cat; })) throw new Error('Elige una categoría.');
    var unit = p.unit || 'unidad';
    if (UNITS.indexOf(unit) < 0) throw new Error('Elige la unidad de medida.');
    a.products.push({ id: uid(), name: name, cat: String(p.cat).trim(), unit: unit, pres: [], price: price,
      stock: int(p.stock), received: int(p.stock), min: int(p.min), rev: 0, holder: '' });
  }

  // Precio sugerido de cada unidad de adentro: se puede corregir siempre.
  function packProposal(packPrice, innerQty) {
    var q = int(innerQty), pr = int(packPrice);
    return q && pr ? Math.max(1, Math.round(pr / q)) : 0;
  }

  // Producto que se declara en saco, caja...: queda por la unidad de adentro, con el empaque como presentación.
  // p: name, cat, pack, inner, innerQty, packPrice, innerPrice (opcional), packs, minPacks
  function addPackedProduct(a, p) {
    var name = String(p.name || '').trim(), q = int(p.innerQty), packPrice = int(p.packPrice);
    if (!name) throw new Error('Pon el nombre del producto.');
    if (!CATALOG.some(function (c) { return c.name === p.cat; })) throw new Error('Elige una categoría.');
    if (PACKS.indexOf(p.pack) < 0 || SELL_UNITS.indexOf(p.inner) < 0) throw new Error('Elige qué trae adentro.');
    if (q < 2) throw new Error('Pon cuántas trae cada ' + p.pack + ' (2 o más).');
    if (!packPrice) throw new Error('Pon el precio de cada ' + p.pack + '.');
    var price = int(p.innerPrice) || packProposal(packPrice, q);
    if (!price) throw new Error('Pon el precio de cada ' + p.inner + '.');
    var packs = int(p.packs);
    a.products.push({ id: uid(), name: name, cat: String(p.cat).trim(), unit: p.inner,
      pres: [{ id: uid(), name: p.pack, qty: q, price: packPrice }], price: price,
      stock: packs * q, received: packs * q, min: int(p.minPacks) * q, rev: 0, holder: '' });
  }

  function findProduct(a, id) {
    var p = a.products.filter(function (x) { return x.id === id; })[0];
    if (!p) throw new Error('Ese producto no existe.');
    return p;
  }

  // La existencia siempre va en la unidad base; presId dice en qué presentación entró.
  // per: si este lote trae otra cantidad por presentación (sacos de 108 libras en vez de 100), solo para esta entrada.
  function addEntry(a, productId, qty, presId, per) {
    var p = findProduct(a, productId), f = 1;
    if (presId) {
      var pr = p.pres.filter(function (x) { return x.id === presId; })[0];
      if (!pr) throw new Error('Esa presentación no existe.');
      f = int(per) || pr.qty;
    }
    if (!int(qty)) throw new Error('Pon la cantidad que entró.');
    p.stock += int(qty) * f;
    p.received += int(qty) * f;
  }

  // Contar y corregir: la existencia pasa a ser lo contado. El vendedor la recibe en el siguiente inventario.
  function adjustStock(a, productId, total) {
    var p = findProduct(a, productId), n = Math.floor(Number(total));
    if (total === '' || total === null || !isFinite(n) || n < 0) throw new Error('Pon cuánto contaste.');
    var from = p.stock;
    p.stock = n; p.rev++;
    return { from: from, to: n };
  }

  function addPresentation(a, productId, name, qty, price) {
    var p = findProduct(a, productId);
    name = String(name || '').trim();
    if (!name || int(qty) < 2 || !int(price)) throw new Error('Pon el nombre, cuánto trae (2 o más) y el precio.');
    if (name.toLowerCase() === p.unit || p.pres.some(function (x) { return x.name.toLowerCase() === name.toLowerCase(); }))
      throw new Error('Ya existe una presentación con ese nombre.');
    p.pres.push({ id: uid(), name: name, qty: int(qty), price: int(price) });
  }

  // Cambia el precio y cuántas unidades trae una presentación; la existencia (en unidad base) no se toca.
  function editPresentation(a, productId, presId, qty, price) {
    var p = findProduct(a, productId);
    var x = p.pres.filter(function (y) { return y.id === presId; })[0];
    if (!x) throw new Error('Esa presentación no existe.');
    if (int(qty) < 2 || !int(price)) throw new Error('Pon cuánto trae (2 o más) y el precio.');
    x.qty = int(qty); x.price = int(price);
  }

  function removePresentation(a, productId, presId) {
    var p = findProduct(a, productId);
    p.pres = p.pres.filter(function (x) { return x.id !== presId; });
  }

  function pl(word, n) {
    if (n === 1) return word;
    return /[aeiou]$/i.test(word) ? word + 's' : word + 'es';
  }

  // "130 libras (1 saco y 30 libras)"
  function stockText(p) {
    var t = p.stock + ' ' + pl(p.unit || 'unidad', p.stock);
    var big = (p.pres || []).filter(function (x) { return x.qty <= p.stock; }).sort(function (x, y) { return y.qty - x.qty; })[0];
    if (!big) return t;
    var whole = Math.floor(p.stock / big.qty), rest = p.stock - whole * big.qty;
    return t + ' (' + whole + ' ' + pl(big.name, whole) + (rest ? ' y ' + rest + ' ' + pl(p.unit, rest) : '') + ')';
  }

  // Una tarjeta de venta por presentación; todas descuentan de la misma existencia.
  function tiles(products) {
    var out = [];
    products.forEach(function (p) {
      out.push({ key: p.id, pid: p.id, presId: '', name: p.name, label: p.name, price: p.price, factor: 1, presName: p.unit || 'unidad', unit: p.unit || 'unidad', product: p });
      (p.pres || []).forEach(function (x) {
        out.push({ key: p.id + '|' + x.id, pid: p.id, presId: x.id, name: p.name + ' · ' + x.name, label: p.name + ' · ' + x.name, price: x.price, factor: x.qty, presName: x.name, unit: p.unit || 'unidad', product: p });
      });
    });
    return out;
  }

  function hasHistory(a, id) {
    var seen = function (list) {
      return list.some(function (c) { return c.sales.some(function (sl) { return sl.items.some(function (i) { return i.id === id; }); }); });
    };
    return seen(a.closings) || a.days.some(function (d) { return seen(d.closings); });
  }

  // Con ventas en el historial se oculta (para no romper los reportes); sin ventas se borra.
  function deleteProduct(a, id) {
    var i = a.products.map(function (p) { return p.id; }).indexOf(id);
    if (i < 0) throw new Error('Ese producto no existe.');
    if (hasHistory(a, id)) { a.products[i].hidden = true; return 'oculto'; }
    a.products.splice(i, 1);
    return 'borrado';
  }

  function addSeller(a, name, cats) {
    name = String(name || '').trim();
    if (a.almacen) throw new Error('El almacén no tiene vendedores.');
    if (!name) throw new Error('Pon el nombre del vendedor.');
    if (a.sellers.length >= sellerLimit(a)) throw new Error('Tu licencia incluye hasta ' + sellerLimit(a) + ' vendedores. Para ampliarla contacta a ' + AUTHOR.name + ': ' + AUTHOR.phone + '.');
    a.sellers.push({ id: uid(), name: name, cats: cats || [], seq: 0, lastN: 0 });
  }

  function exportInventory(a, sellerId, now) {
    needLicense(a, now || Date.now(), 'enviar inventario nuevo');
    if (!setupDone(a)) throw new Error('Falta el nombre del negocio, un vendedor o los productos.');
    var v = a.sellers.filter(function (x) { return x.id === sellerId; })[0];
    var mine = a.products.filter(function (p) { return !p.hidden && v.cats.indexOf(p.cat) >= 0; });
    if (!mine.length) throw new Error('Este vendedor no tiene categorías con productos.');
    v.seq++;
    mine.forEach(function (p) {
      // Si el producto cambia de manos, el nuevo vendedor recibe la existencia completa.
      if (p.holder !== v.id) { p.holder = v.id; p.rev++; }
    });
    return pack('inventario', {
      businessId: a.businessId, business: a.business, sellerId: v.id, name: v.name, seq: v.seq,
      trialEnd: trialEnd(a), license: a.license ? a.license.code : '', extraBills: a.extraBills,
      clients: ledgerBalances(a).filter(function (c) { return c.balance > 0; }).map(function (c) { return { id: c.id, name: c.name, phone: c.phone, balance: c.balance }; }),
      products: mine.map(function (p) {
        return { id: p.id, name: p.name, cat: p.cat, unit: p.unit || 'unidad', pres: p.pres || [], price: p.price, min: p.min, stock: p.stock, received: p.received, rev: p.rev };
      })
    });
  }

  // Calcula lo que cambia sin aplicarlo, para que el vendedor lo vea antes.
  function previewInventory(s, text) {
    var d = unpack(text, 'inventario');
    if (s.businessId && (s.businessId !== d.businessId || s.sellerId !== d.sellerId) && (s.sales.length || s.expenses.length))
      throw new Error('Cierra tu turno antes de cargar el inventario de otro vendedor o negocio.');
    var same = s.businessId === d.businessId && s.sellerId === d.sellerId;
    if (same && d.seq <= s.seq) throw new Error('Ese inventario ya lo cargaste o es más viejo.');
    var old = {};
    if (same) s.products.forEach(function (p) { old[p.id] = p; });
    var changes = [];
    var products = d.products.map(function (p) {
      var o = old[p.id], stock = p.stock;
      var unit = p.unit || 'unidad', pres = p.pres || [];
      if (!o) changes.push(p.name + ' (nuevo): ' + p.price + ' CUP por ' + unit + ' · ' + p.stock + ' ' + pl(unit, p.stock) + pres.map(function (x) { return ' · ' + x.name + ' ' + x.price + ' CUP'; }).join(''));
      else {
        if (o.rev === p.rev) stock = o.stock + (p.received - o.received);
        else if (o.stock !== p.stock) changes.push(p.name + ': existencia corregida de ' + o.stock + ' a ' + p.stock + ' ' + pl(unit, p.stock));
        if (o.price !== p.price) changes.push(p.name + ': ' + o.price + ' → ' + p.price + ' CUP');
        if (p.received > o.received) changes.push(p.name + ': entrada +' + (p.received - o.received) + ' ' + pl(unit, p.received - o.received));
        var oldPres = {};
        (o.pres || []).forEach(function (x) { oldPres[x.id] = x; });
        pres.forEach(function (x) {
          if (!oldPres[x.id]) changes.push(p.name + ' · ' + x.name + ' (nueva presentación): ' + x.price + ' CUP');
          else {
            if (oldPres[x.id].price !== x.price) changes.push(p.name + ' · ' + x.name + ': ' + oldPres[x.id].price + ' → ' + x.price + ' CUP');
            if (oldPres[x.id].qty !== x.qty) changes.push(p.name + ' · ' + x.name + ': ahora trae ' + x.qty + ' ' + pl(unit, x.qty) + ' (antes ' + oldPres[x.id].qty + ')');
          }
        });
      }
      return { id: p.id, name: p.name, cat: p.cat, unit: unit, pres: pres, price: p.price, min: p.min, stock: stock, received: p.received, rev: p.rev };
    });
    Object.keys(old).forEach(function (id) {
      if (!d.products.some(function (p) { return p.id === id; })) changes.push(old[id].name + ': ya no lo vendes');
    });
    return { data: d, products: products, changes: changes };
  }

  function applyInventory(s, text) {
    var v = previewInventory(s, text), d = v.data;
    if (s.businessId !== d.businessId || s.sellerId !== d.sellerId) { s.closeN = 0; s.lastFile = ''; s.lastName = ''; s.lastWhere = ''; }
    s.businessId = d.businessId; s.business = d.business; s.sellerId = d.sellerId; s.name = d.name;
    s.seq = d.seq; s.trialEnd = d.trialEnd; s.clients = d.clients || [];
    s.license = null;
    if (d.license) { try { s.license = checkLicense(s, d.license); } catch (e) { s.license = null; } } s.extraBills = d.extraBills || []; s.products = v.products;
    return v.changes;
  }

  // cart: { clave de tarjeta: cantidad } (ver tiles); how: 'efectivo' | 'transferencia'
  function dayKey(t) {
    var d = new Date(t), p = function (n) { return (n < 10 ? '0' : '') + n; };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }

  // Abrir la caja: toma la fecha y el fondo inicial. Sin caja abierta no se vende ni se anota nada.
  function openShift(s, fund, now) {
    if (!s.products.length) throw new Error('Primero carga un inventario.');
    var why = blocked(s, now);
    if (why) throw new Error(why);
    if (s.open) throw new Error('La caja ya está abierta.');
    s.open = true; s.openDay = dayKey(now); s.openTime = now; s.fund = int(fund);
    touch(s, now);
  }

  function needOpen(s) { if (!s.open) throw new Error('La caja está cerrada. Ábrela para trabajar.'); }

  function sell(s, cart, how, now, client) {
    var why = blocked(s, now);
    if (why) throw new Error(why);
    needOpen(s);
    var who = how === 'fiado' ? cleanClient(client) : null;
    var byKey = {}, items = [], need = {};
    tiles(s.products).forEach(function (t) { byKey[t.key] = t; });
    Object.keys(cart).forEach(function (key) {
      var q = int(cart[key]), t = byKey[key];
      if (!q) return;
      if (!t) throw new Error('Ese producto ya no está en tu inventario.');
      need[t.pid] = (need[t.pid] || 0) + q * t.factor;
      if (t.product.stock < need[t.pid]) throw new Error('No queda suficiente de ' + t.product.name + '.');
      items.push({ id: t.pid, pres: t.presId, name: t.name, unit: t.unit, qty: q, base: q * t.factor, price: t.price });
    });
    if (!items.length) throw new Error('Toca al menos un producto.');
    s.products.forEach(function (p) { if (need[p.id]) p.stock -= need[p.id]; });
    var sale = { time: now, how: how, items: items, total: sum(items, function (i) { return i.qty * i.price; }) };
    if (who) sale.client = who;
    s.sales.push(sale);
    touch(s, now);
    return sale;
  }

  function totals(s) {
    var by = function (how) { return sum(s.sales.filter(function (x) { return x.how === how; }), function (x) { return x.total; }); };
    var cash = by('efectivo'), expenses = sum(s.expenses, function (e) { return e.amount; });
    var counted = sum(Object.keys(s.count), function (b) { return Number(b) * int(s.count[b]); });
    var collected = sum(s.cobros || [], function (x) { return x.amount; });
    var expected = int(s.fund) + cash + collected - expenses;
    return { cash: cash, transfer: by('transferencia'), credit: by('fiado'), collected: collected, expenses: expenses, expected: expected, counted: counted, diff: counted - expected };
  }

  function addExpense(s, what, amount) {
    needOpen(s);
    if (!String(what || '').trim() || !int(amount)) throw new Error('Pon el concepto y el monto del gasto.');
    s.expenses.push({ what: String(what).trim(), amount: int(amount) });
  }

  // Producto dañado o perdido: baja la existencia, no mueve dinero de la caja y viaja en el cierre.
  var WASTE_REASONS = ['Roto', 'Vencido', 'Se perdió', 'Otro'];

  function addWaste(s, productId, qty, reason, now) {
    needOpen(s);
    var p = s.products.filter(function (x) { return x.id === productId; })[0];
    if (!p) throw new Error('Elige el producto.');
    var n = int(qty);
    if (n < 1) throw new Error('Pon cuántas ' + pl(p.unit, 2) + ' se dañaron o se perdieron.');
    if (n > p.stock) throw new Error('Solo quedan ' + p.stock + ' ' + pl(p.unit, p.stock) + ' de ' + p.name + '.');
    p.stock -= n;
    if (!s.wastes) s.wastes = [];
    s.wastes.push({ id: uid(), pid: p.id, name: p.name, unit: p.unit, qty: n, reason: WASTE_REASONS.indexOf(reason) >= 0 ? reason : 'Otro', time: now });
  }

  function removeWaste(s, id) {
    var w = (s.wastes || []).filter(function (x) { return x.id === id; })[0];
    if (!w) return;
    var p = s.products.filter(function (x) { return x.id === w.pid; })[0];
    if (p) p.stock += w.qty;
    s.wastes.splice(s.wastes.indexOf(w), 1);
  }

  // last = false: este no es el último turno de hoy; el administrador esperará el siguiente cierre.
  function closeShift(s, now, last) {
    if (!s.products.length) throw new Error('Primero carga un inventario.');
    needOpen(s);
    var t = totals(s);
    s.closeN++;
    var file = pack('cierre', {
      id: uid(), n: s.closeN, businessId: s.businessId, sellerId: s.sellerId, name: s.name, time: now, day: s.openDay, opened: s.openTime, last: last !== false,
      fund: int(s.fund), totals: t, sales: s.sales, expenses: s.expenses, wastes: s.wastes || [], cobros: s.cobros || [], count: s.count,
      stocks: s.products.map(function (p) { return { id: p.id, stock: p.stock, received: p.received, rev: p.rev }; })
    });
    s.lastFile = file;
    // Lo que anotó en este turno queda sumado a lo que sabía de cada cliente.
    s.clients = sellerClients(s).filter(function (c) { return c.balance > 0; }).map(function (c) { return { id: c.id, name: c.name, phone: c.phone, balance: c.balance }; });
    s.cobros = [];
    s.sales = []; s.expenses = []; s.wastes = []; s.count = {}; s.fund = 0; s.open = false;
    touch(s, now);
    return file;
  }

  function importClosing(a, text, now, internal) {
    if (!internal) needLicense(a, now || Date.now(), 'cargar cierres nuevos');
    var c = unpack(text, 'cierre');
    if (c.businessId !== a.businessId) throw new Error('Ese cierre es de otro negocio.');
    if (a.closings.some(function (x) { return x.id === c.id; }) ||
        a.days.some(function (d) { return d.closings.some(function (x) { return x.id === c.id; }); }))
      throw new Error('Ese cierre ya estaba cargado.');
    if (c.day && (a.closedDates || []).indexOf(c.day) >= 0)
      throw new Error('Ese cierre es del ' + c.day.split('-').reverse().join('/') + ' y ese día ya lo cerraste. Ya no se puede recibir nada de ese día.');
    var v = a.sellers.filter(function (x) { return x.id === c.sellerId; })[0];
    // Un cierre viejo suma sus ventas, pero no pisa existencias más nuevas.
    if (!v || c.n > v.lastN) {
      c.stocks.forEach(function (st) {
        var p = a.products.filter(function (x) { return x.id === st.id; })[0];
        if (p && p.holder === c.sellerId && p.rev === st.rev) p.stock = st.stock + (p.received - st.received);
      });
      if (v) v.lastN = c.n;
    }
    delete c.stocks;
    if (!a.ledger) a.ledger = [];
    c.sales.forEach(function (sl, i) {
      if (sl.how === 'fiado' && sl.client) a.ledger.push({ id: c.id + ':f' + i, type: 'fiado', client: sl.client, amount: sl.total, time: sl.time, day: c.day, who: c.sellerId, name: c.name });
    });
    (c.cobros || []).forEach(function (co) {
      a.ledger.push({ id: co.id, type: 'cobro', client: co.client, amount: co.amount, time: co.time, day: c.day, who: c.sellerId, name: c.name });
    });
    a.closings.push(c);
    return c;
  }

  function dayTotals(list) {
    return {
      cash: sum(list, function (c) { return c.totals.cash; }),
      transfer: sum(list, function (c) { return c.totals.transfer; }),
      credit: sum(list, function (c) { return c.totals.credit || 0; }),
      collected: sum(list, function (c) { return c.totals.collected || 0; }),
      diff: sum(list, function (c) { return c.totals.diff; })
    };
  }

  // Qué falta para cerrar el día: vendedores sin cierre (y sin la marca "no trabajó hoy") o con otro turno pendiente.
  function dayStatus(a) {
    var missing = [], waiting = [];
    a.sellers.forEach(function (v) {
      var cs = a.closings.filter(function (c) { return c.sellerId === v.id; }).sort(function (x, y) { return x.time - y.time; });
      if (!cs.length) { if (!v.off) missing.push(v.name); }
      else if (cs[cs.length - 1].last === false) waiting.push(v.name);
    });
    return { missing: missing, waiting: waiting, ready: a.closings.length > 0 && !missing.length && !waiting.length };
  }

  function setOff(a, sellerId, off) {
    if (!a.closings.length) throw new Error('Primero carga un cierre: el día empieza con el primer cierre.');
    var v = a.sellers.filter(function (x) { return x.id === sellerId; })[0];
    if (!v) throw new Error('Ese vendedor no existe.');
    v.off = !!off;
  }

  function closeDay(a, now) {
    if (!a.closings.length) throw new Error('No hay cierres cargados.');
    var st = dayStatus(a);
    if (st.missing.length) throw new Error('Falta el cierre de ' + st.missing.join(', ') + '. Si no trabajó hoy, márcalo.');
    if (st.waiting.length) throw new Error(st.waiting.join(', ') + ' avisó que tiene otro turno hoy: falta su cierre final.');
    var dates = [];
    a.closings.forEach(function (c) { if (c.day && dates.indexOf(c.day) < 0) dates.push(c.day); });
    a.days.push({ id: uid(), time: now, dates: dates, totals: dayTotals(a.closings), closings: a.closings });
    a.closedDates = (a.closedDates || []).concat(dates);
    a.sellers.forEach(function (v) { v.off = false; });
    a.closings = [];
    touch(a, now);
  }

  // ---------- Módulo del dueño (opcional): reporte del día y rentabilidad ----------

  function exportDay(a, i) {
    var d = a.days[i];
    if (!d) throw new Error('Ese día no existe.');
    if (!d.id) d.id = uid();
    var prev = i > 0 && a.days[i - 1] ? a.days[i - 1].time : 0;
    return pack('dia', { id: d.id, groupId: a.group ? a.group.id : '', businessId: a.businessId, business: a.business, time: d.time,
      received: (a.recv || []).filter(function (r) { return r.time > prev && r.time <= d.time; }),
      receivable: ledgerBalances(a).filter(function (c) { return c.balance > 0; }).map(function (c) { return { name: c.name, balance: c.balance }; }),
      closings: d.closings.map(function (c) { return { id: c.id, sellerId: c.sellerId, name: c.name, time: c.time, totals: c.totals, sales: c.sales, wastes: c.wastes || [] }; }) });
  }

  function newOwner(now) {
    return { role: 'owner', business: '', businessId: '', lastSeen: now, reports: [], costs: {}, costPack: {}, names: {}, units: {}, expenses: [], more: [], general: [], group: null };
  }

  // ---------- Dueño con varios locales ----------
  // El primer local vive en el propio objeto del dueño; los demás en "more". Cada uno tiene sus reportes, costos y gastos.
  var MAX_SELLING = 3; // el primer local y 2 dependencias que venden; el almacén va aparte
  function newLocal(id, name, type) {
    return { businessId: id, business: name, type: type || 'local', reports: [], costs: {}, costPack: {}, names: {}, units: {}, expenses: [] };
  }
  function ownerLocals(o) { return (o.businessId ? [o] : []).concat(o.more || []); }
  function ownerLocal(o, id) { return ownerLocals(o).filter(function (l) { return l.businessId === id; })[0] || null; }
  function createGroup(o, name) {
    name = String(name || '').trim();
    if (o.group) throw new Error('Ya tienes un grupo.');
    if (!name) throw new Error('Ponle un nombre a tu grupo de negocios.');
    o.group = { id: uid(), name: name, seq: 0 }; o.more = o.more || []; o.general = o.general || [];
  }
  // Datos que el administrador le manda al dueño para que lo incluya en su grupo.
  function exportBusiness(a) {
    if (a.role !== 'admin' || a.solo) throw new Error('Los datos del negocio se envían desde el administrador.');
    if (!a.businessId) throw new Error('Termina de configurar tu negocio primero.');
    return pack('negocio', { businessId: a.businessId, business: a.business, type: a.almacen ? 'almacen' : 'local' });
  }
  function addLocal(o, text) {
    var d = unpack(text, 'negocio'), type = d.type === 'almacen' ? 'almacen' : 'local';
    if (ownerLocal(o, d.businessId)) throw new Error('Ese negocio ya está en tu lista.');
    var locs = ownerLocals(o);
    if (locs.length) {
      if (!o.group) throw new Error('Para llevar varios negocios primero crea tu grupo.');
      if (type === 'almacen' && locs.some(function (l) { return l.type === 'almacen'; })) throw new Error('Tu grupo ya tiene su almacén.');
      if (type !== 'almacen' && locs.filter(function (l) { return l.type !== 'almacen'; }).length >= MAX_SELLING) throw new Error('Tu grupo ya tiene el primer local y 2 dependencias.');
    }
    if (!o.businessId && !(o.more || []).length) { o.businessId = d.businessId; o.business = d.business; o.type = type; return o; }
    var l = newLocal(d.businessId, d.business, type); o.more.push(l); return l;
  }
  // El vínculo le dice al administrador a qué grupo pertenece; sin él sus reportes no los acepta un dueño con grupo.
  function makeLink(o) {
    if (!o.group) throw new Error('Crea tu grupo primero.');
    o.group.seq++;
    return pack('vinculo', { groupId: o.group.id, group: o.group.name, seq: o.group.seq,
      locals: ownerLocals(o).map(function (l) { return { id: l.businessId, name: l.business, type: l.type || 'local' }; }) });
  }
  function applyLink(a, text) {
    if (a.role !== 'admin' || a.solo) throw new Error('El vínculo se carga en el teléfono del administrador.');
    var d = unpack(text, 'vinculo');
    if (!d.locals.some(function (l) { return l.id === a.businessId; })) throw new Error('Este vínculo no incluye a tu negocio. Envíale primero los datos de tu negocio al dueño.');
    if (a.group && a.group.id !== d.groupId) throw new Error('Tu negocio ya pertenece al grupo ' + a.group.name + '.');
    if (a.group && d.seq <= a.group.seq) throw new Error('Ese vínculo ya estaba cargado o es más viejo que el que tienes.');
    a.group = { id: d.groupId, name: d.group, seq: d.seq, locals: d.locals, priceSeq: a.group ? a.group.priceSeq || 0 : 0 };
  }
  // ---------- Almacén y traslados ----------
  // El almacén no vende: solo tiene productos, entradas y salidas hacia los locales de su grupo.
  function setAlmacen(a, on) {
    if (a.role !== 'admin' || a.solo) throw new Error('Solo un administrador puede ser almacén.');
    if (on && (a.sellers.length || a.closings.length || a.days.length)) throw new Error('Un almacén no tiene vendedores ni ventas, y este negocio ya los tiene.');
    a.almacen = !!on;
  }
  function transferTargets(a) {
    return a.group ? a.group.locals.filter(function (l) { return l.id !== a.businessId && l.type !== 'almacen'; }) : [];
  }
  function transferPack(a, t) {
    return pack('traslado', { id: t.id, n: t.n, groupId: a.group.id, from: a.businessId, fromName: a.business, to: t.to, toName: t.toName, time: t.time, items: t.items });
  }
  // items: [{ id, qty }]. Baja la existencia del almacén y deja el traslado numerado.
  function makeTransfer(a, toId, items, now) {
    if (!a.almacen) throw new Error('Solo el almacén hace traslados.');
    if (!a.group) throw new Error('Carga primero el vínculo de tu dueño (Acerca de).');
    needLicense(a, now, 'hacer traslados');
    var to = transferTargets(a).filter(function (l) { return l.id === toId; })[0];
    if (!to) throw new Error('Elige el local de destino.');
    var list = (items || []).map(function (x) { return { p: findProduct(a, x.id), qty: int(x.qty) }; }).filter(function (x) { return x.qty > 0; });
    if (!list.length) throw new Error('Pon qué productos salen y cuántos.');
    list.forEach(function (x) { if (x.qty > x.p.stock) throw new Error('Del almacén no alcanza ' + x.p.name + ': hay ' + x.p.stock + ' ' + pl(x.p.unit, x.p.stock) + '.'); });
    list.forEach(function (x) { x.p.stock -= x.qty; });
    a.tseq = (a.tseq || 0) + 1;
    var t = { id: a.businessId + ':' + a.tseq, n: a.tseq, to: to.id, toName: to.name, time: now, reported: false,
      items: list.map(function (x) { return { name: x.p.name, cat: x.p.cat, unit: x.p.unit, qty: x.qty, price: x.p.price }; }) };
    (a.transfers = a.transfers || []).push(t);
    return t;
  }
  function transferFile(a, id) {
    var t = (a.transfers || []).filter(function (x) { return x.id === id; })[0];
    if (!t) throw new Error('Ese traslado no existe.');
    return transferPack(a, t);
  }
  function previewTransfer(a, text) {
    var d = unpack(text, 'traslado');
    if (a.role !== 'admin' || a.solo) throw new Error('Los traslados se cargan en el teléfono del administrador.');
    if (!a.group || a.group.id !== d.groupId) throw new Error('Ese traslado es de otro grupo de negocios.');
    if (d.to !== a.businessId) throw new Error('Ese traslado es para «' + d.toName + '», no para este negocio.');
    if ((a.received || []).indexOf(d.id) >= 0) throw new Error('Ese traslado ya estaba cargado.');
    var items = d.items.map(function (it) {
      var p = a.products.filter(function (x) { return !x.hidden && norm(x.name) === norm(it.name); })[0];
      if (p && p.unit !== it.unit) throw new Error(it.name + ': aquí se cuenta en ' + p.unit + ' y el traslado viene en ' + it.unit + '. Corrige la unidad antes de cargarlo.');
      return { name: it.name, cat: it.cat, unit: it.unit, qty: it.qty, price: it.price, exists: !!p, pid: p ? p.id : '', have: p ? p.stock : 0, current: p ? p.price : 0 };
    });
    return { id: d.id, n: d.n, fromName: d.fromName, time: d.time, items: items };
  }
  // prices: precio de venta para cada producto nuevo (por posición); si no, el que sugiere el almacén.
  function applyTransfer(a, text, prices, now) {
    needLicense(a, now, 'cargar traslados');
    var pv = previewTransfer(a, text);
    pv.items.forEach(function (it, i) {
      if (!it.exists && !int((prices || {})[i]) && !int(it.price)) throw new Error('Pon el precio de ' + it.name + '.');
    });
    pv.items.forEach(function (it, i) {
      if (it.exists) addEntry(a, it.pid, it.qty);
      else addProduct(a, { name: it.name, cat: it.cat, unit: it.unit, price: int((prices || {})[i]) || int(it.price), stock: it.qty, min: 1 });
    });
    (a.received = a.received || []).push(pv.id);
    (a.recv = a.recv || []).push({ id: pv.id, from: pv.fromName, n: pv.n, time: now, items: pv.items.map(function (it) { return { name: it.name, qty: it.qty, unit: it.unit }; }) });
    return pv;
  }
  // El almacén le avisa al dueño qué salió (los locales avisan lo que entró en su reporte del día).
  function exportWarehouse(a, now) {
    if (!a.almacen) throw new Error('Solo el almacén envía este reporte.');
    var list = (a.transfers || []).filter(function (t) { return !t.reported; });
    if (!list.length) throw new Error('No hay traslados nuevos que reportar.');
    var text = pack('dia', { id: uid(), groupId: a.group ? a.group.id : '', businessId: a.businessId, business: a.business, time: now,
      sent: list.map(function (t) { return { id: t.id, n: t.n, toName: t.toName, time: t.time, items: t.items.map(function (i) { return { name: i.name, qty: i.qty, unit: i.unit }; }) }; }),
      receivable: [], closings: [] });
    list.forEach(function (t) { t.reported = true; });
    return text;
  }

  // ---------- Lista de precios del grupo ----------
  // Cualquier administrador del grupo puede crearla; los demás la cargan con vista previa y deciden.
  function exportPrices(a, now) {
    if (a.role !== 'admin' || a.solo) throw new Error('La lista de precios se crea en el administrador.');
    if (!a.group) throw new Error('Carga primero el vínculo de tu dueño (Acerca de).');
    var items = a.products.filter(function (p) { return !p.hidden; }).map(function (p) { return { name: p.name, cat: p.cat, unit: p.unit, price: p.price }; });
    if (!items.length) throw new Error('No hay productos con precio.');
    a.group.priceSeq = (a.group.priceSeq || 0) + 1;
    return pack('precios', { groupId: a.group.id, n: a.group.priceSeq, from: a.businessId, fromName: a.business, time: now, items: items });
  }
  function previewPrices(a, text) {
    var d = unpack(text, 'precios');
    if (a.role !== 'admin' || a.solo) throw new Error('La lista de precios se carga en el administrador.');
    if (!a.group || a.group.id !== d.groupId) throw new Error('Esa lista es de otro grupo de negocios.');
    if (d.from === a.businessId) throw new Error('Esa lista la creaste tú.');
    if (d.n <= (a.group.priceSeq || 0)) throw new Error('Esa lista (N.º ' + d.n + ') es más vieja o igual a la que ya tienes (N.º ' + a.group.priceSeq + ').');
    var changes = [], missing = [], same = 0;
    d.items.forEach(function (it, i) {
      var p = a.products.filter(function (x) { return !x.hidden && norm(x.name) === norm(it.name); })[0];
      if (!p) missing.push({ i: i, name: it.name, cat: it.cat, unit: it.unit, price: it.price });
      else if (p.unit !== it.unit) changes.push({ name: p.name, from: p.price, to: it.price, skip: 'unidad distinta (' + p.unit + ' / ' + it.unit + ')' });
      else if (p.price !== it.price) changes.push({ name: p.name, from: p.price, to: it.price, pid: p.id });
      else same++;
    });
    return { n: d.n, fromName: d.fromName, changes: changes, missing: missing, same: same };
  }
  function applyPrices(a, text, createMissing, now) {
    needLicense(a, now, 'cargar listas de precios');
    var pv = previewPrices(a, text), n = 0;
    pv.changes.forEach(function (c) { if (c.pid) { findProduct(a, c.pid).price = int(c.to); n++; } });
    if (createMissing) pv.missing.forEach(function (m) { addProduct(a, { name: m.name, cat: m.cat, unit: m.unit, price: m.price, stock: 0, min: 1 }); n++; });
    a.group.priceSeq = pv.n;
    return n;
  }

  function generalObj(o) { return { business: 'General', reports: [], costs: {}, costPack: {}, names: {}, units: {}, expenses: o.general || (o.general = []) }; }

  // Todos los locales juntos: lo mismo que profit(), más lo de cada local y los gastos generales.
  function groupProfit(o, from, to) {
    var per = [], t = { sales: 0, cost: 0, waste: 0, boxExpenses: 0, ownerExpenses: 0, reports: 0 }, miss = {}, by = {}, owed = [];
    ownerLocals(o).forEach(function (l) {
      var p = profit(l, from, to);
      per.push({ id: l.businessId, name: l.business, type: l.type || 'local', p: p });
      Object.keys(t).forEach(function (k) { t[k] += p[k]; });
      p.missingNames.forEach(function (n) { miss[norm(n) + l.businessId] = n + ' (' + l.business + ')'; });
      p.byProduct.forEach(function (b) { var k = norm(b.name), x = by[k] || (by[k] = { id: k, name: b.name, sales: 0, gain: 0 }); x.sales += b.sales; x.gain += b.gain; });
      var r = receivable(l); r.list.forEach(function (c) { owed.push({ local: l.business, name: c.name, balance: c.balance }); });
    });
    var gen = 0, gl = [];
    (o.general || []).forEach(function (e) {
      var c = expenseCount(e, from, to, t.sales); gen += c; gl.push({ id: e.id, what: e.what, counted: Math.round(c) });
    });
    gen = Math.round(gen);
    var ownerExp = t.ownerExpenses + gen, expenses = t.boxExpenses + ownerExp;
    return { sales: t.sales, cost: t.cost, waste: t.waste, boxExpenses: t.boxExpenses, ownerExpenses: ownerExp, general: gen, generalLines: gl, expenses: expenses,
      profit: Math.round(t.sales - t.cost - t.waste - expenses), missing: Object.keys(miss).length, missingNames: Object.keys(miss).map(function (k) { return miss[k]; }),
      reports: t.reports, per: per, receivable: { total: owed.reduce(function (a, c) { return a + c.balance; }, 0), list: owed },
      byProduct: Object.keys(by).map(function (k) { var b = by[k]; return { id: b.id, name: b.name, sales: b.sales, gain: b.gain, pct: b.sales ? Math.round(b.gain / b.sales * 100) : 0 }; })
        .filter(function (b) { return b.sales > 0; }).sort(function (x, y) { return x.pct - y.pct; }) };
  }

  // Copia los costos de un local a otro por nombre de producto (solo los que el otro todavía no tiene y con la misma unidad).
  function copyCosts(o, fromId, toId) {
    var A = ownerLocal(o, fromId), B = ownerLocal(o, toId);
    if (!A || !B || A === B) throw new Error('Elige dos locales distintos.');
    var by = {}, n = 0;
    catalog(A).forEach(function (p) { if (typeof A.costs[p.id] === 'number') by[norm(p.name)] = { cost: A.costs[p.id], unit: p.unit }; });
    catalog(B).forEach(function (p) {
      var m = by[norm(p.name)];
      if (m && m.unit === p.unit && typeof B.costs[p.id] !== 'number') { B.costs[p.id] = m.cost; n++; }
    });
    return n;
  }

  function importDay(o, text) {
    var d = unpack(text, 'dia');
    if (d.groupId && (!o.group || o.group.id !== d.groupId)) throw new Error('Ese reporte es de un grupo de otro dueño.');
    var L = ownerLocal(o, d.businessId);
    if (!L) {
      if (!ownerLocals(o).length) L = o;
      else throw new Error(o.group ? 'Ese negocio no está en tu grupo. Pídele al administrador los datos de su negocio y cárgalos en Locales.' : 'Ese reporte es de otro negocio.');
    }
    return addReport(L, d);
  }
  function addReport(o, d) {
    if (o.businessId && o.businessId !== d.businessId) throw new Error('Ese reporte es de otro negocio.');
    if (o.reports.some(function (r) { return r.id === d.id; })) throw new Error('Ese reporte ya estaba cargado.');
    o.businessId = d.businessId; o.business = d.business;
    d.closings.forEach(function (c) {
      c.sales.forEach(function (s) { s.items.forEach(function (i) { o.names[i.id] = i.name.split(' · ')[0]; o.units = o.units || {}; o.units[i.id] = i.unit || 'unidad'; }); });
      (c.wastes || []).forEach(function (w) { o.names[w.pid] = w.name; o.units = o.units || {}; o.units[w.pid] = w.unit || 'unidad'; });
    });
    o.reports.push(d);
    return d;
  }

  function setCost(o, id, value) {
    var v = Number(value);
    if (value === '' || value === null || !isFinite(v) || v < 0) delete o.costs[id];
    else o.costs[id] = v;
  }

  // Productos con su precio actual y presentaciones. El administrador-dueño los tiene directos;
  // el dueño en otro teléfono los deduce de lo último que se vendió.
  function catalog(o) {
    if (o.catalog) return o.catalog;
    var by = {};
    o.reports.slice().sort(function (x, y) { return x.time - y.time; }).forEach(function (r) {
      r.closings.forEach(function (c) { (c.wastes || []).forEach(function (w) { if (!by[w.pid]) by[w.pid] = { id: w.pid, name: w.name, unit: w.unit || 'unidad', price: 0, pres: [] }; });
        c.sales.forEach(function (sl) { sl.items.forEach(function (i) {
        var p = by[i.id] || (by[i.id] = { id: i.id, name: String(i.name).split(' · ')[0], unit: i.unit || 'unidad', price: 0, pres: [] });
        if (i.pres) {
          var x = p.pres.filter(function (q) { return q.id === i.pres; })[0];
          if (!x) { x = { id: i.pres, name: String(i.name).split(' · ')[1] || '', qty: 0, price: 0 }; p.pres.push(x); }
          x.qty = Math.round((i.base || i.qty) / i.qty); x.price = i.price;
        } else p.price = i.price;
      }); }); });
    });
    return Object.keys(by).map(function (k) { return by[k]; });
  }

  // Costo de cada empaque (saco, caja): se divide entre lo que trae y queda el costo de cada unidad.
  function setCostPack(o, id, presId, qty, value) {
    var key = id + '|' + presId, v = Number(value);
    if (!o.costPack) o.costPack = {};
    if (value === '' || value === null || !isFinite(v) || v < 0 || !int(qty)) { delete o.costPack[key]; return; }
    o.costPack[key] = v;
    o.costs[id] = Math.round(v / int(qty) * 100) / 100;
  }

  // Ganancia de vender a "price" algo que te cuesta "cost".
  function margin(price, cost) {
    var gain = Math.round((price - cost) * 100) / 100;
    return { gain: gain, pct: price > 0 ? Math.round(gain / price * 100) : 0, loss: gain < 0 };
  }

  // monthly: gasto fijo (alquiler, salario...) que se reparte por días a razón de 1/30 por día.
  // ---------- Gastos del dueño: una vez, cada día, cada mes o % de las ventas ----------

  var EXP_KINDS = ['once', 'daily', 'monthly', 'percent'];
  function sod(t) { var d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); }
  function eod(t) { var d = new Date(t); d.setHours(23, 59, 59, 999); return d.getTime(); }
  function calDays(a, b) { return b < a ? 0 : Math.round((sod(b) - sod(a)) / DAY) + 1; }
  function expKind(e) { return e.kind || (e.monthly ? 'monthly' : 'once'); }
  function expFrom(e) { return e.from != null ? e.from : e.time; }

  // kind: 'once' | 'daily' | 'monthly' | 'percent' (true = mensual, como antes). opts: { from, to, seller }
  function addOwnerExpense(o, what, amount, kind, now, opts) {
    opts = opts || {};
    var k = kind === true ? 'monthly' : !kind ? 'once' : kind;
    if (EXP_KINDS.indexOf(k) < 0) throw new Error('Elige el tipo de gasto.');
    var v = k === 'percent' ? Number(amount) : int(amount);
    if (!String(what || '').trim() || !(v > 0)) throw new Error('Pon el concepto y el monto del gasto.');
    if (k === 'percent' && v > 100) throw new Error('El porcentaje no puede pasar de 100.');
    // Si no dicen desde cuándo: el gasto de una vez cuenta ahora; los demás, desde el inicio del día (para incluir las ventas de hoy).
    var from = opts.from != null ? opts.from : k === 'once' ? now : sod(now);
    if (opts.to != null && opts.to < from) throw new Error('La fecha final no puede ser antes de la inicial.');
    o.expenses.push({ id: uid(), time: now, what: String(what).trim(), amount: v, kind: k, from: from,
      to: k === 'once' || opts.to == null ? null : opts.to, seller: k === 'percent' ? (opts.seller || '') : '' });
  }

  // El gasto deja de contar desde hoy; lo que ya contó se queda. Si todavía no había empezado, se quita.
  function stopExpense(o, id, now) {
    var e = o.expenses.filter(function (x) { return x.id === id; })[0];
    if (!e || expKind(e) === 'once') throw new Error('Ese gasto no se puede detener.');
    var end = sod(now) - 1;
    if (expFrom(e) > end) o.expenses.splice(o.expenses.indexOf(e), 1); else e.to = end;
  }

  // Repite un gasto de una vez (otro viaje) con la fecha de hoy.
  function repeatExpense(o, id, now) {
    var e = o.expenses.filter(function (x) { return x.id === id; })[0];
    if (!e || expKind(e) !== 'once') throw new Error('Solo se repiten los gastos de una vez.');
    o.expenses.push({ id: uid(), time: now, what: e.what, amount: e.amount, kind: 'once', from: now, to: null, seller: '' });
  }

  // Lo que un gasto suma entre from y to. base: ventas que cuentan para un porcentaje.
  function expenseCount(e, from, to, base) {
    var k = expKind(e), f = expFrom(e);
    if (k === 'once') return f >= from && f <= to ? e.amount : 0;
    if (k === 'percent') return e.amount / 100 * base;
    var n = calDays(Math.max(from, f), Math.min(to, e.to != null ? e.to : Infinity));
    return k === 'daily' ? e.amount * n : e.amount / 30 * n;
  }

  // Vendedores conocidos: el administrador-dueño tiene la lista; un dueño aparte los saca de los cierres.
  function sellersOf(o) {
    if (o.sellers) return o.sellers;
    var by = {};
    o.reports.forEach(function (r) { r.closings.forEach(function (c) { if (c.sellerId) by[c.sellerId] = c.name || c.sellerId; }); });
    return Object.keys(by).map(function (k) { return { id: k, name: by[k] }; });
  }

  function range(period, now) {
    var start = period === 'hoy' ? sod(now) : sod(now - (period === 'semana' ? 6 : 29) * DAY);
    return { from: start, to: now };
  }

  function profit(o, from, to) {
    var sales = 0, cost = 0, waste = 0, box = 0, missing = {}, n = 0, by = {}, bases = {};
    var pcts = o.expenses.filter(function (e) { return expKind(e) === 'percent'; });
    o.reports.forEach(function (r) {
      if (r.time < from || r.time > to) return;
      n++;
      r.closings.forEach(function (c) {
        box += c.totals.expenses || 0;
        (c.wastes || []).forEach(function (w) {
          if (typeof o.costs[w.pid] === 'number') waste += w.qty * o.costs[w.pid]; else missing[w.pid] = w.name;
        });
        c.sales.forEach(function (s) {
          var total = 0;
          s.items.forEach(function (i) { total += i.qty * i.price; });
          pcts.forEach(function (e) {
            if ((!e.seller || e.seller === c.sellerId) && s.time >= expFrom(e) && s.time <= (e.to != null ? e.to : Infinity)) bases[e.id] = (bases[e.id] || 0) + total;
          });
          s.items.forEach(function (i) {
            sales += i.qty * i.price;
            var b = by[i.id] || (by[i.id] = { id: i.id, name: String(i.name).split(' · ')[0], sales: 0, cost: 0, known: true });
            b.sales += i.qty * i.price;
            if (typeof o.costs[i.id] === 'number') { cost += (i.base || i.qty) * o.costs[i.id]; b.cost += (i.base || i.qty) * o.costs[i.id]; }
            else { missing[i.id] = String(i.name).split(' · ')[0]; b.known = false; }
          });
        });
      });
    });
    var own = 0, lines = [];
    o.expenses.forEach(function (e) {
      var c = expenseCount(e, from, to, bases[e.id] || 0);
      own += c; lines.push({ id: e.id, what: e.what, counted: Math.round(c) });
    });
    own = Math.round(own);
    var expenses = box + own;
    return { sales: sales, cost: Math.round(cost), boxExpenses: box, ownerExpenses: own, lines: lines, expenses: expenses,
      profit: Math.round(sales - cost - waste - expenses), waste: Math.round(waste), missing: Object.keys(missing).length, missingNames: Object.keys(missing).map(function (k) { return missing[k]; }), reports: n,
      byProduct: Object.keys(by).map(function (k) { return by[k]; }).filter(function (b) { return b.known && b.sales > 0; }).map(function (b) {
        var g = Math.round(b.sales - b.cost); return { id: b.id, name: b.name, sales: b.sales, gain: g, pct: Math.round(g / b.sales * 100) };
      }).sort(function (x, y) { return x.pct - y.pct; }) };
  }

  // ---------- Resumen del mes (administrador, opcional) ----------

  function allClosings(a) {
    var list = a.closings.slice();
    a.days.forEach(function (d) { list = list.concat(d.closings); });
    return list;
  }

  // offset 0 = mes en curso, -1 = mes anterior, etc. Cuenta cada venta en el día en que se hizo.
  function monthSummary(a, now, offset) {
    var ref = new Date(now);
    var first = new Date(ref.getFullYear(), ref.getMonth() + (offset || 0), 1);
    var n = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
    var current = first.getFullYear() === ref.getFullYear() && first.getMonth() === ref.getMonth();
    var perDay = [], i, byProduct = {}, lastSale = {};
    for (i = 0; i < n; i++) perDay.push({ cash: 0, transfer: 0, credit: 0 });
    allClosings(a).forEach(function (c) {
      c.sales.forEach(function (sale) {
        var d = new Date(sale.time);
        sale.items.forEach(function (it) { if (!(lastSale[it.id] >= sale.time)) lastSale[it.id] = sale.time; });
        if (d.getFullYear() !== first.getFullYear() || d.getMonth() !== first.getMonth()) return;
        perDay[d.getDate() - 1][sale.how === 'efectivo' ? 'cash' : sale.how === 'fiado' ? 'credit' : 'transfer'] += sale.total;
        sale.items.forEach(function (it) {
          var b = byProduct[it.id] || (byProduct[it.id] = { id: it.id, name: it.name.split(' · ')[0], money: 0 });
          b.money += it.qty * it.price;
        });
      });
    });
    var total = 0, best = { day: 0, amount: 0 };
    perDay.forEach(function (x, k) {
      var t = x.cash + x.transfer + x.credit;
      total += t;
      if (t > best.amount) best = { day: k + 1, amount: t };
    });
    var elapsed = current ? ref.getDate() : n;
    var top = Object.keys(byProduct).map(function (k) { return byProduct[k]; })
      .sort(function (x, y) { return y.money - x.money; }).slice(0, 5);
    // Sin movimiento: 15 días sin venderse; solo cuando el negocio ya lleva ese tiempo usando la app.
    var idle = null;
    if (current && now - a.trialStart >= 15 * DAY) {
      idle = a.products.filter(function (p) { return !p.hidden && !(lastSale[p.id] > now - 15 * DAY); })
        .map(function (p) { return p.name; });
    }
    return { year: first.getFullYear(), month: first.getMonth(), days: n, today: current ? ref.getDate() : 0,
      perDay: perDay, total: total, avg: Math.round(total / elapsed), best: best, top: top, idle: idle };
  }

  // Si el administrador también es el dueño, el módulo del dueño usa directamente los días cerrados
  // (y los cierres cargados todavía sin cerrar el día): sin archivos de por medio.
  function ownerView(a) {
    if (!a.own) a.own = { costs: {}, expenses: [] };
    var reports = a.days.map(function (d) { return { id: d.id, time: d.time, closings: d.closings }; });
    a.closings.forEach(function (c) { reports.push({ id: c.id, time: c.time, closings: [c] }); });
    var names = {}, units = {};
    a.products.forEach(function (p) { units[p.id] = p.unit; });
    reports.forEach(function (r) { r.closings.forEach(function (c) { c.sales.forEach(function (sl) { sl.items.forEach(function (i) {
      names[i.id] = i.name.split(' · ')[0]; if (!units[i.id]) units[i.id] = i.unit || 'unidad';
    }); }); }); });
    if (!a.own.costPack) a.own.costPack = {};
    // Los productos borrados (ocultos) que tienen ventas también cuentan: sin su costo la ganancia sale inflada.
    var sold = {};
    reports.forEach(function (r) { r.closings.forEach(function (c) { c.sales.forEach(function (sl) { sl.items.forEach(function (i) { sold[i.id] = 1; }); }); (c.wastes || []).forEach(function (w) { sold[w.pid] = 1; names[w.pid] = w.name; units[w.pid] = units[w.pid] || w.unit; }); }); });
    var catalog = a.products.filter(function (p) { return !p.hidden || sold[p.id]; }).map(function (p) {
      names[p.id] = p.name; units[p.id] = p.unit;
      return { id: p.id, name: p.name, unit: p.unit, price: p.hidden ? 0 : p.price, hidden: !!p.hidden,
        pres: p.hidden ? [] : p.pres.map(function (x) { return { id: x.id, name: x.name, qty: x.qty, price: x.price }; }) };
    });
    var inCat = {}; catalog.forEach(function (p) { inCat[p.id] = 1; });
    Object.keys(sold).forEach(function (id) {
      if (!inCat[id]) catalog.push({ id: id, name: names[id], unit: units[id] || 'unidad', price: 0, hidden: true, pres: [] });
    });
    var live = ledgerBalances(a).filter(function (c) { return c.balance > 0; });
    return { role: 'owner', business: a.business, receivableLive: { total: sum(live, function (c) { return c.balance; }), list: live.map(function (c) { return { name: c.name, balance: c.balance }; }), time: Date.now() }, reports: reports, costs: a.own.costs, costPack: a.own.costPack, expenses: a.own.expenses, names: names, units: units, catalog: catalog, sellers: a.sellers.map(function (v) { return { id: v.id, name: v.name }; }) };
  }

  function lowStock(products) {
    return products.filter(function (p) { return p.stock <= p.min; });
  }

  var api = { VERSION: VERSION, exportPrices: exportPrices, previewPrices: previewPrices, applyPrices: applyPrices, setAlmacen: setAlmacen, transferTargets: transferTargets, makeTransfer: makeTransfer, transferFile: transferFile, previewTransfer: previewTransfer, applyTransfer: applyTransfer, exportWarehouse: exportWarehouse, MAX_SELLING: MAX_SELLING, newLocal: newLocal, ownerLocals: ownerLocals, ownerLocal: ownerLocal, createGroup: createGroup, exportBusiness: exportBusiness, addLocal: addLocal, makeLink: makeLink, applyLink: applyLink, generalObj: generalObj, groupProfit: groupProfit, copyCosts: copyCosts, isDependency: isDependency, clientId: clientId, ledgerBalances: ledgerBalances, sellerClients: sellerClients, addCobro: addCobro, removeCobro: removeCobro, adminCobro: adminCobro, movements: movements, receivable: receivable, newSolo: newSolo, soloSeller: soloSeller, soloDone: soloDone, soloClose: soloClose, soloToAdmin: soloToAdmin, bizCode: bizCode, makeLicenseCode: makeLicenseCode, checkLicense: checkLicense, activate: activate, licensed: licensed, sellerLimit: sellerLimit, DEFAULT_SELLERS: DEFAULT_SELLERS, setLicenseKey: function (h) { LIC_PUB = h; }, validPin: validPin, makeBackup: makeBackup, readBackup: readBackup, backupInfo: backupInfo, openShift: openShift, dayStatus: dayStatus, setOff: setOff, dayKey: dayKey, WASTE_REASONS: WASTE_REASONS, addWaste: addWaste, removeWaste: removeWaste, UNITS: UNITS, SELL_UNITS: SELL_UNITS, PACKS: PACKS, packProposal: packProposal, addPackedProduct: addPackedProduct, addPresentation: addPresentation, adjustStock: adjustStock, editPresentation: editPresentation, removePresentation: removePresentation, stockText: stockText, tiles: tiles, pl: pl, AUTHOR: AUTHOR, CATALOG: CATALOG, GROUPS: GROUPS, catNumber: catNumber, migrate: migrate,
    deleteProduct: deleteProduct, BILLS: BILLS, TRIAL_DAYS: TRIAL_DAYS, sha256: sha256, pack: pack, unpack: unpack, int: int,
    newAdmin: newAdmin, newSeller: newSeller, trialEnd: trialEnd, blocked: blocked, setupDone: setupDone,
    addProduct: addProduct, addEntry: addEntry, addSeller: addSeller, exportInventory: exportInventory,
    previewInventory: previewInventory, applyInventory: applyInventory, sell: sell, totals: totals,
    addExpense: addExpense, closeShift: closeShift, importClosing: importClosing, dayTotals: dayTotals,
    closeDay: closeDay, lowStock: lowStock,
    exportDay: exportDay, newOwner: newOwner, importDay: importDay, setCost: setCost, addOwnerExpense: addOwnerExpense, range: range, profit: profit, stopExpense: stopExpense, repeatExpense: repeatExpense, sellersOf: sellersOf, expKind: expKind, expFrom: expFrom, sod: sod, eod: eod, catalog: catalog, setCostPack: setCostPack, margin: margin, monthSummary: monthSummary, ownerView: ownerView };
  if (typeof module !== 'undefined') module.exports = api;
  else root.Core = api;
})(this);
