/* Firma Ed25519 y SHA-512 sin librerías (BigInt). La app solo verifica; firmar lo hace la herramienta privada. */
(function (root) {
  'use strict';
  var M64 = (1n << 64n) - 1n;

  // ---- SHA-512 (las constantes se calculan de las raíces de los primeros primos) ----
  function iroot(n, k) {
    var x = 1n << BigInt(Math.ceil(n.toString(2).length / k) + 1), y;
    for (;;) {
      y = ((BigInt(k) - 1n) * x + n / (x ** (BigInt(k) - 1n))) / BigInt(k);
      if (y >= x) return x;
      x = y;
    }
  }
  var primes = [], c = 2;
  while (primes.length < 80) { var ok = true; for (var q = 0; q < primes.length; q++) if (c % primes[q] === 0) { ok = false; break; } if (ok) primes.push(c); c++; }
  var K = primes.map(function (p) { return iroot(BigInt(p) << 192n, 3) & M64; });
  var H0 = primes.slice(0, 8).map(function (p) { return iroot(BigInt(p) << 128n, 2) & M64; });
  function rotr(x, n) { return ((x >> n) | (x << (64n - n))) & M64; }

  function sha512(bytes) {
    var len = bytes.length, total = Math.ceil((len + 17) / 128) * 128, buf = new Uint8Array(total);
    buf.set(bytes); buf[len] = 0x80;
    var bits = BigInt(len) * 8n;
    for (var i = 0; i < 16; i++) buf[total - 1 - i] = Number((bits >> BigInt(8 * i)) & 0xffn);
    var h = H0.slice(), w = new Array(80);
    for (var off = 0; off < total; off += 128) {
      for (var t = 0; t < 16; t++) { var v = 0n; for (var b = 0; b < 8; b++) v = (v << 8n) | BigInt(buf[off + t * 8 + b]); w[t] = v; }
      for (t = 16; t < 80; t++) {
        var s0 = rotr(w[t - 15], 1n) ^ rotr(w[t - 15], 8n) ^ (w[t - 15] >> 7n);
        var s1 = rotr(w[t - 2], 19n) ^ rotr(w[t - 2], 61n) ^ (w[t - 2] >> 6n);
        w[t] = (w[t - 16] + s0 + w[t - 7] + s1) & M64;
      }
      var a = h[0], bb = h[1], cc = h[2], d = h[3], e = h[4], f = h[5], g = h[6], hh = h[7];
      for (t = 0; t < 80; t++) {
        var S1 = rotr(e, 14n) ^ rotr(e, 18n) ^ rotr(e, 41n), ch = (e & f) ^ (~e & M64 & g);
        var t1 = (hh + S1 + ch + K[t] + w[t]) & M64;
        var S0 = rotr(a, 28n) ^ rotr(a, 34n) ^ rotr(a, 39n), mj = (a & bb) ^ (a & cc) ^ (bb & cc);
        var t2 = (S0 + mj) & M64;
        hh = g; g = f; f = e; e = (d + t1) & M64; d = cc; cc = bb; bb = a; a = (t1 + t2) & M64;
      }
      h = [a, bb, cc, d, e, f, g, hh].map(function (x, i) { return (x + h[i]) & M64; });
    }
    var out = new Uint8Array(64);
    for (i = 0; i < 8; i++) for (b = 0; b < 8; b++) out[i * 8 + b] = Number((h[i] >> BigInt(56 - 8 * b)) & 0xffn);
    return out;
  }

  // ---- Curva Ed25519 ----
  var P = (1n << 255n) - 19n, L = (1n << 252n) + 27742317777372353535851937790883648493n;
  function mod(a, m) { var r = a % (m || P); return r >= 0n ? r : r + (m || P); }
  function pow(b, e, m) { var r = 1n; b = mod(b, m); while (e > 0n) { if (e & 1n) r = mod(r * b, m); b = mod(b * b, m); e >>= 1n; } return r; }
  function inv(a) { return pow(a, P - 2n); }
  var D = mod(-121665n * inv(121666n)), I = pow(2n, (P - 1n) / 4n);
  function recoverX(y, sign) {
    var x2 = mod((y * y - 1n) * inv(D * y * y + 1n)), x = pow(x2, (P + 3n) / 8n);
    if (mod(x * x - x2) !== 0n) x = mod(x * I);
    if (mod(x * x - x2) !== 0n) throw new Error('punto inválido');
    if ((x & 1n) !== BigInt(sign)) x = P - x;
    return x;
  }
  var By = mod(4n * inv(5n)), Bx = recoverX(By, 0), B = [Bx, By, 1n, mod(Bx * By)];
  function add(p, q) {
    var A = mod((p[1] - p[0]) * (q[1] - q[0])), Bb = mod((p[1] + p[0]) * (q[1] + q[0])), C = mod(p[3] * 2n * D * q[3]), Dd = mod(p[2] * 2n * q[2]);
    var E = Bb - A, F = Dd - C, G = Dd + C, H = Bb + A;
    return [mod(E * F), mod(G * H), mod(F * G), mod(E * H)];
  }
  function mul(p, s) {
    var r = [0n, 1n, 1n, 0n];
    while (s > 0n) { if (s & 1n) r = add(r, p); p = add(p, p); s >>= 1n; }
    return r;
  }
  function same(p, q) { return mod(p[0] * q[2] - q[0] * p[2]) === 0n && mod(p[1] * q[2] - q[1] * p[2]) === 0n; }
  function leToInt(b) { var v = 0n; for (var i = b.length - 1; i >= 0; i--) v = (v << 8n) | BigInt(b[i]); return v; }
  function intToLe(v, n) { var o = new Uint8Array(n); for (var i = 0; i < n; i++) { o[i] = Number(v & 0xffn); v >>= 8n; } return o; }
  function encode(p) {
    var zi = inv(p[2]), x = mod(p[0] * zi), y = mod(p[1] * zi), o = intToLe(y, 32);
    if (x & 1n) o[31] |= 0x80;
    return o;
  }
  function decode(b) {
    var y = leToInt(b) & ((1n << 255n) - 1n), x = recoverX(y, b[31] >> 7);
    return [x, y, 1n, mod(x * y)];
  }
  function cat() { var n = 0, i; for (i = 0; i < arguments.length; i++) n += arguments[i].length; var o = new Uint8Array(n), k = 0; for (i = 0; i < arguments.length; i++) { o.set(arguments[i], k); k += arguments[i].length; } return o; }
  function hashInt(a, b, c2) { return leToInt(sha512(cat(a, b, c2 || new Uint8Array(0)))); }
  function expand(seed) {
    var h = sha512(seed), a = h.slice(0, 32);
    a[0] &= 248; a[31] &= 63; a[31] |= 64;
    return { a: leToInt(a), prefix: h.slice(32) };
  }

  function publicKey(seed) { return encode(mul(B, expand(seed).a)); }
  function sign(msg, seed) {
    var e = expand(seed), A = encode(mul(B, e.a)), r = mod(hashInt(e.prefix, msg), L), R = encode(mul(B, r));
    var S = mod(r + mod(hashInt(R, A, msg), L) * e.a, L);
    return cat(R, intToLe(S, 32));
  }
  function verify(sig, msg, pub) {
    try {
      if (sig.length !== 64 || pub.length !== 32) return false;
      var R = decode(sig.slice(0, 32)), A = decode(pub), S = leToInt(sig.slice(32));
      if (S >= L) return false;
      var h = mod(hashInt(sig.slice(0, 32), pub, msg), L);
      return same(mul(B, S), add(R, mul(A, h)));
    } catch (e) { return false; }
  }

  var api = { sha512: sha512, publicKey: publicKey, sign: sign, verify: verify };
  if (typeof module !== 'undefined') module.exports = api;
  else root.Ed = api;
})(this);
