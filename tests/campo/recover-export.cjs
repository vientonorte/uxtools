'use strict';

// Ensayo del candado con la clave de campo-qa (campo.etnografia.qa.v1).
// El fuente publicado sigue en campo.etnografia.v1. Este archivo no abre
// datos reales: el export se genera aquí con «Población Demo Norte».

var assert = require('assert');
var fs = require('fs');
var path = require('path');
var vm = require('vm');

var QA = 'campo.etnografia.qa.v1';
var PROD = 'campo.etnografia.v1';

function makeElement() {
  var el = {
    hidden: false,
    textContent: '',
    value: '',
    className: '',
    id: '',
    style: {},
    dataset: {},
    files: null,
    children: [],
    attrs: {},
    listeners: {},
    classList: { toggle: function () {}, add: function () {}, remove: function () {}, contains: function () { return false; } },
    setAttribute: function (name, value) { el.attrs[name] = value; },
    getAttribute: function (name) { return Object.prototype.hasOwnProperty.call(el.attrs, name) ? el.attrs[name] : null; },
    removeAttribute: function (name) { delete el.attrs[name]; },
    addEventListener: function (type, fn) { (el.listeners[type] || (el.listeners[type] = [])).push(fn); },
    removeEventListener: function () {},
    append: function () {
      for (var i = 0; i < arguments.length; i += 1) if (arguments[i] != null) el.children.push(arguments[i]);
    },
    replaceChildren: function () {
      el.children = [];
      for (var i = 0; i < arguments.length; i += 1) if (arguments[i] != null) el.children.push(arguments[i]);
    },
    prepend: function () {},
    focus: function () {},
    querySelectorAll: function () { return []; },
    querySelector: function () { return null; },
  };
  return el;
}

function qaSource(root) {
  var src = fs.readFileSync(path.join(root, 'public/campo/app.js'), 'utf8');
  assert.ok(/const STORE = "campo\.etnografia\.v1";/.test(src), 'el fuente de producción cambió STORE');
  src = src.replace(/^import .+;\n/, 'const GUIA = { temas: [], objetivo: "", sesiones: [], etica: [], puntos: [], antes: [] };\n');
  src = src.replace('const STORE = "campo.etnografia.v1";', 'const STORE = "campo.etnografia.qa.v1";');
  return src;
}

async function boot(root, opts) {
  opts = opts || {};
  var src = qaSource(root);
  var build = (src.match(/const BUILD = "([^"]+)"/) || [])[1];
  var elements = new Map();
  function byId(id) {
    if (!elements.has(id)) elements.set(id, makeElement());
    return elements.get(id);
  }
  var store = new Map();
  Object.keys(opts.storage || {}).forEach(function (key) { store.set(key, opts.storage[key]); });
  var writes = [];
  var localStorage = {
    getItem: function (key) { return store.has(key) ? store.get(key) : null; },
    setItem: function (key, value) { writes.push(key); store.set(key, String(value)); },
    removeItem: function (key) { writes.push('remove:' + key); store.delete(key); },
    clear: function () { writes.push('clear'); store.clear(); },
    key: function (index) { return Array.from(store.keys())[index] || null; },
    get length() { return store.size; },
  };
  var location = { hostname: opts.hostname || 'qa.local', hash: '', reload: function () {} };
  var navigator = { credentials: opts.credentials || null };
  var windowListeners = {};
  var window = {
    PublicKeyCredential: opts.PublicKeyCredential,
    location: location,
    navigator: navigator,
    addEventListener: function (type, fn) {
      (windowListeners[type] || (windowListeners[type] = [])).push(fn);
    },
    setTimeout: function () { return 0; },
    clearTimeout: function () {},
    crypto: globalThis.crypto,
  };
  var document = {
    visibilityState: 'visible',
    getElementById: byId,
    createElement: function () { return makeElement(); },
    addEventListener: function () {},
    querySelector: function (sel) {
      return String(sel).indexOf('campo-build') !== -1 ? { content: build } : null;
    },
    body: makeElement(),
  };
  var sandbox = {
    __campoTest: opts.testHook !== false,
    window: window,
    document: document,
    location: location,
    navigator: navigator,
    localStorage: localStorage,
    crypto: globalThis.crypto,
    TextEncoder: globalThis.TextEncoder,
    TextDecoder: globalThis.TextDecoder,
    btoa: globalThis.btoa,
    atob: globalThis.atob,
    URLSearchParams: globalThis.URLSearchParams,
    console: { log: function () {}, warn: function () {}, error: function () {}, info: function () {} },
    setTimeout: globalThis.setTimeout,
    clearTimeout: globalThis.clearTimeout,
  };
  vm.runInNewContext(src, sandbox, { filename: 'campo-qa-app.js' });
  await new Promise(function (resolve) { setTimeout(resolve, 0); });
  return { sandbox: sandbox, byId: byId, localStorage: localStorage, writes: writes, build: build, windowListeners: windowListeners };
}

function fire(el, type) {
  var list = el.listeners[type] || [];
  assert.ok(list.length > 0, 'sin listener ' + type);
  return list[0]({ preventDefault: function () {} });
}

function fileWith(text) {
  return { name: 'campo-respaldo-2026-12-04.campo.json', text: function () { return Promise.resolve(text); } };
}

function backupHolding(session, raw) {
  var ls = session.localStorage;
  for (var i = 0; i < ls.length; i += 1) {
    var key = ls.key(i);
    if (key && key.indexOf(QA + '.antes-de-migrar') === 0 && ls.getItem(key) === raw) return key;
  }
  return '';
}

module.exports = function register(test, section, root) {
  section('Campo — recuperar desde export (campo-qa)');

  test('el candado distingue passkey, clave del investigador y clave del archivo', function () {
    var src = fs.readFileSync(path.join(root, 'public/campo/app.js'), 'utf8');
    var html = fs.readFileSync(path.join(root, 'public/campo/index.html'), 'utf8');
    assert.ok(/const STORE = "campo\.etnografia\.v1";/.test(src));
    assert.ok(/const ITER = 600000;/.test(src));
    assert.ok(/const LEGACY_ITER = 120000;/.test(src));
    assert.ok(/rpId: location\.hostname/.test(src));
    assert.ok(/id: location\.hostname/.test(src));
    assert.ok(/campo\.etnografia aes-gcm v1/.test(src));
    assert.ok(!src.includes('Escribe tu clave para abrirlo'));
    assert.ok(!src.includes('Usa tu clave'));
    assert.ok(src.includes('clave del archivo'));
    assert.ok(src.includes('clave del investigador'));
    assert.ok(html.includes('Abrir desde export cifrado'));
    assert.ok(html.includes('id="lock-diag"'));
    var diag = src.slice(src.indexOf('function diagText'), src.indexOf('function renderDiag'));
    assert.ok(diag.includes('vaultKind()'));
    assert.ok(!/credId|prfSalt|localStorage|ciphertext/.test(diag));
    var read = src.slice(src.indexOf('async function readExportText'), src.indexOf('function passkeyErrorName'));
    assert.ok(!/localStorage|fetch\(|console\./.test(read));
    var imp = src.slice(src.indexOf('id: "import-error"'), src.indexOf('function nowLocal'));
    assert.ok(imp.includes('bad-iter'), 'el import trata un iter inválido como clave mala');
    var kb = src.slice(src.indexOf('function keepBackup'), src.indexOf('async function upgrade'));
    var writeAt = kb.indexOf('localStorage.setItem');
    var readAt = kb.indexOf('localStorage.getItem(slot)');
    var doneAt = kb.indexOf('backupDone = true');
    assert.ok(writeAt > 0 && readAt > writeAt && doneAt > readAt, 'backupDone se marca antes de comprobar la copia');
    assert.ok(src.includes('if (globalThis.__campoTest)'));
    assert.ok(html.includes('autocomplete="off"'));
  });

  test('campo-qa: clave mala, archivo dañado y éxito dejan el cofre intacto si fallan', async function () {
    var prep = await boot(root);
    var api = prep.sandbox.__campoRecover;
    assert.ok(api, 'falta __campoRecover');
    var oldState = {
      schema: 4,
      settings: { encrypt: true, retentionDays: 30, autoDelete: false, lockOnLeave: true, cloudEnabled: false },
      activeStudyId: 'old',
      studies: [{ id: 'old', name: 'Estudio QA previo', segments: [], questions: [] }],
      interviews: [], batches: [], observations: [], mystery: [], draft: null,
    };
    var oldRaw = JSON.stringify(await api.encryptJSON(oldState, 'investigador-previo-2026'));
    var payload = {
      kind: 'campo-respaldo', version: 1, schema: 4,
      studies: [{ id: 'demo-norte', name: 'Población Demo Norte', segments: [], questions: [] }],
      interviews: [], batches: [], observations: [], mystery: [],
    };
    var good = JSON.stringify(await api.encryptJSON(payload, 'clave-archivo-demo-2026'));
    var corrupt = JSON.parse(good);
    corrupt.data = corrupt.data.slice(0, -8) + 'AAAAAAAA';

    var storage = {};
    storage[QA] = oldRaw;
    storage[QA + '.antes-de-migrar'] = 'backup-previo';
    var session = await boot(root, { storage: storage });
    function snap() {
      return session.localStorage.getItem(QA) + '|' + session.localStorage.getItem(QA + '.antes-de-migrar');
    }
    var before = snap();
    var file = session.byId('lock-export-file');
    var pass = session.byId('lock-export-pass');
    var form = session.byId('lock-export');

    file.files = [fileWith(good)];
    pass.value = 'clave-archivo-incorrecta';
    session.writes.length = 0;
    await fire(form, 'submit');
    assert.strictEqual(snap(), before);
    assert.strictEqual(session.writes.length, 0);
    assert.ok(session.byId('lock-export-error').textContent.includes('clave del archivo'));
    assert.strictEqual(session.byId('lock-adopt').hidden, true);

    file.files = [fileWith(JSON.stringify(corrupt))];
    pass.value = 'clave-archivo-demo-2026';
    session.writes.length = 0;
    await fire(form, 'submit');
    assert.strictEqual(snap(), before);
    assert.strictEqual(session.writes.length, 0);

    file.files = [fileWith('{')];
    pass.value = 'clave-archivo-demo-2026';
    session.writes.length = 0;
    await fire(form, 'submit');
    assert.strictEqual(snap(), before);
    assert.ok(session.byId('lock-export-error').textContent.includes('No se pudo leer'));

    file.files = [fileWith(good)];
    pass.value = 'clave-archivo-demo-2026';
    session.writes.length = 0;
    await fire(form, 'submit');
    assert.strictEqual(snap(), before, 'abrir el archivo no escribe el cofre');
    assert.strictEqual(session.writes.length, 0);
    assert.strictEqual(session.byId('lock-adopt').hidden, false);
    assert.ok(session.byId('lock-adopt-help').textContent.includes('Estudios: 1'));
    assert.ok(!session.byId('lock-adopt-help').textContent.includes('Población Demo Norte'));
    assert.ok(!session.byId('lock-diag').textContent.includes('Población'));

    session.byId('lock-adopt-pass').value = 'investigador-nuevo-2026';
    session.byId('lock-adopt-again').value = 'investigador-nuevo-2026';
    await fire(session.byId('lock-adopt-form'), 'submit');
    assert.strictEqual(session.localStorage.getItem(QA), oldRaw, 'sin REEMPLAZAR no cambia el cofre');
    assert.strictEqual(session.localStorage.getItem(QA + '.antes-de-migrar'), 'backup-previo');

    session.byId('lock-adopt-replace').value = 'reemplazar';
    session.byId('lock-adopt-pass').value = 'investigador-nuevo-2026';
    session.byId('lock-adopt-again').value = 'investigador-nuevo-2026';
    await fire(session.byId('lock-adopt-form'), 'submit');
    assert.strictEqual(session.localStorage.getItem(QA + '.antes-de-migrar'), 'backup-previo');
    assert.ok(backupHolding(session, oldRaw), 'la copia del cofre actual no está');
    var opened = await session.sandbox.__campoRecover.decryptJSON(JSON.parse(session.localStorage.getItem(QA)), 'investigador-nuevo-2026');
    assert.strictEqual(opened.studies[0].name, 'Población Demo Norte');
    assert.strictEqual(session.localStorage.getItem(PROD), null);
    assert.ok(session.byId('lock-diag').textContent.indexOf('qa.local') !== -1);
    assert.ok(session.byId('lock-diag').textContent.indexOf('build ' + session.build) !== -1);
  });

  test('campo-qa: primer uso no destruye un cofre que ya existe', async function () {
    var session = await boot(root);
    assert.ok(session.byId('lock-help').textContent.includes('clave del archivo'));
    assert.ok(session.byId('lock-diag').textContent.includes('cofre none'));
    assert.ok(session.byId('lock-diag').textContent.includes('PRF no'));
    var existing = '{"enc":true,"marker":"qa-intacto"}';
    session.localStorage.setItem(QA, existing);
    session.byId('lock-pass').value = 'clave-nueva-qa-2026';
    session.byId('lock-again').value = 'clave-nueva-qa-2026';
    await fire(session.byId('lock-form'), 'submit');
    assert.strictEqual(session.localStorage.getItem(QA), existing);
    assert.strictEqual(session.localStorage.getItem(QA + '.antes-de-migrar'), null);
    assert.ok(session.byId('lock-error').textContent.includes('REEMPLAZAR'));
    session.byId('lock-replace').value = 'REEMPLAZAR';
    session.byId('lock-pass').value = 'clave-nueva-qa-2026';
    session.byId('lock-again').value = 'clave-nueva-qa-2026';
    await fire(session.byId('lock-form'), 'submit');
    assert.strictEqual(session.localStorage.getItem(QA + '.antes-de-migrar'), existing);
    assert.notStrictEqual(session.localStorage.getItem(QA), existing);
    assert.strictEqual(JSON.parse(session.localStorage.getItem(QA)).enc, true);
    assert.strictEqual(session.localStorage.getItem(PROD), null);
  });

  test('campo-qa: el error de passkey es solo el nombre y el cofre no se toca', async function () {
    var cred = Buffer.from('cred-demo').toString('base64');
    var salt = Buffer.from('salt-demo-32-bytes-placeholder!!').toString('base64');
    var blob = JSON.stringify({
      v: 3, enc: true, kdf: 'WEBAUTHN-PRF-HKDF-SHA256',
      credId: cred, prfSalt: salt, salt: salt, iv: salt, data: salt,
    });
    function PublicKeyCredential() {}
    PublicKeyCredential.getClientCapabilities = function () { return Promise.resolve({ 'extension:prf': false }); };
    var storage = {};
    storage[QA] = blob;
    var session = await boot(root, {
      storage: storage,
      credentials: {
        get: function () {
          var error = new Error('The operation either timed out or was not allowed.');
          error.name = 'NotAllowedError';
          return Promise.reject(error);
        },
      },
      PublicKeyCredential: PublicKeyCredential,
    });
    var help = session.byId('lock-help').textContent;
    assert.ok(help.includes('passkey'));
    assert.ok(help.includes('no tiene clave del investigador'));
    assert.ok(!/Escribe tu clave/.test(help));
    assert.strictEqual(session.byId('lock-form').hidden, true);
    await fire(session.byId('lock-passkey'), 'click');
    var err = session.byId('lock-error').textContent;
    assert.ok(!/Usa tu clave/.test(err));
    assert.ok(err.includes('clave del archivo'));
    var diag = session.byId('lock-diag').textContent;
    assert.ok(diag.includes('cofre passkey'));
    assert.ok(diag.includes('PRF no'));
    assert.ok(diag.includes('error NotAllowedError'));
    assert.ok(!diag.includes(cred));
    assert.ok(!diag.includes(salt));
    assert.ok(!diag.includes('The operation'));
    assert.strictEqual(session.localStorage.getItem(QA), blob);

    PublicKeyCredential.getClientCapabilities = function () { return Promise.resolve({ 'extension:prf': true }); };
    var none = await boot(root, {
      credentials: {},
      PublicKeyCredential: PublicKeyCredential,
    });
    assert.ok(none.byId('lock-diag').textContent.includes('PRF sí'));
    assert.ok(none.byId('lock-diag').textContent.includes('cofre none'));

    PublicKeyCredential.getClientCapabilities = function () { return Promise.resolve({}); };
    var unknown = await boot(root, {
      credentials: {},
      PublicKeyCredential: PublicKeyCredential,
    });
    assert.ok(unknown.byId('lock-diag').textContent.includes('PRF desconocido'));

    var passStorage = {};
    passStorage[QA] = JSON.stringify({ v: 3, enc: true, kdf: 'PBKDF2-SHA256', iter: 600000, salt: 'AA', iv: 'AA', data: 'AA' });
    var phrase = await boot(root, { storage: passStorage });
    assert.ok(phrase.byId('lock-help').textContent.includes('clave del investigador'));
    assert.ok(phrase.byId('lock-help').textContent.includes('clave del archivo'));
    assert.ok(phrase.byId('lock-diag').textContent.includes('cofre passphrase'));
    assert.strictEqual(phrase.byId('lock-form').hidden, false);
  });

  test('campo-qa: sin salida PRF el diagnóstico dice PRF unsupported y no hay escritura', async function () {
    var cred = Buffer.from('cred-demo').toString('base64');
    var salt = Buffer.from('salt-demo-32-bytes-placeholder!!').toString('base64');
    var blob = JSON.stringify({
      v: 3, enc: true, kdf: 'WEBAUTHN-PRF-HKDF-SHA256',
      credId: cred, prfSalt: salt, salt: salt, iv: salt, data: salt,
    });
    function PublicKeyCredential() {}
    PublicKeyCredential.getClientCapabilities = function () { return Promise.resolve({ 'extension:prf': true }); };
    var storage = {};
    storage[QA] = blob;
    var session = await boot(root, {
      storage: storage,
      credentials: {
        get: function () {
          return Promise.resolve({ getClientExtensionResults: function () { return { prf: { results: {} } }; } });
        },
      },
      PublicKeyCredential: PublicKeyCredential,
    });
    session.writes.length = 0;
    await fire(session.byId('lock-passkey'), 'click');
    assert.ok(session.byId('lock-diag').textContent.includes('error PRF unsupported'));
    assert.ok(!/Usa tu clave/.test(session.byId('lock-error').textContent));
    assert.strictEqual(session.writes.length, 0);
    assert.strictEqual(session.localStorage.getItem(QA), blob);
  });

  test('campo-qa: si la copia falla no hay adopción ni passkey, y el cofre sigue igual', async function () {
    var prep = await boot(root);
    var api = prep.sandbox.__campoRecover;
    var oldRaw = JSON.stringify(await api.encryptJSON({
      schema: 4,
      settings: { encrypt: true, retentionDays: 30, autoDelete: false, lockOnLeave: true, cloudEnabled: false },
      activeStudyId: 'old',
      studies: [{ id: 'old', name: 'Estudio QA previo', segments: [], questions: [] }],
      interviews: [], batches: [], observations: [], mystery: [], draft: null,
    }, 'investigador-previo-2026'));
    var good = JSON.stringify(await api.encryptJSON({
      kind: 'campo-respaldo', version: 1, schema: 4,
      studies: [{ id: 'demo-norte', name: 'Población Demo Norte', segments: [], questions: [] }],
      interviews: [], batches: [], observations: [], mystery: [],
    }, 'clave-archivo-demo-2026'));
    var created = 0;
    var storage = {};
    storage[QA] = oldRaw;
    var session = await boot(root, { storage: storage });
    session.sandbox.navigator.credentials = {
      create: function () { created += 1; return Promise.reject(new Error('no')); },
    };
    var file = session.byId('lock-export-file');
    var pass = session.byId('lock-export-pass');
    file.files = [fileWith(good)];
    pass.value = 'clave-archivo-demo-2026';
    await fire(session.byId('lock-export'), 'submit');
    assert.strictEqual(session.byId('lock-adopt').hidden, false);
    assert.strictEqual(pass.value, '', 'la clave del archivo no queda en el campo');
    var originalSet = session.localStorage.setItem;
    session.localStorage.setItem = function () { throw new Error('QuotaExceededError'); };
    session.byId('lock-adopt-replace').value = 'REEMPLAZAR';
    await fire(session.byId('lock-adopt-passkey'), 'click');
    assert.strictEqual(created, 0, 'creó la passkey antes de la copia');
    assert.strictEqual(session.localStorage.getItem(QA), oldRaw);
    assert.strictEqual(session.localStorage.getItem(QA + '.antes-de-migrar'), null);
    assert.ok(session.byId('lock-adopt-error').textContent.includes('copia'));
    session.localStorage.setItem = originalSet;
    session.byId('lock-adopt-replace').value = 'REEMPLAZAR';
    session.byId('lock-adopt-pass').value = 'investigador-nuevo-2026';
    session.byId('lock-adopt-again').value = 'investigador-nuevo-2026';
    await fire(session.byId('lock-adopt-form'), 'submit');
    assert.strictEqual(session.localStorage.getItem(QA + '.antes-de-migrar'), oldRaw);
    var opened = await session.sandbox.__campoRecover.decryptJSON(JSON.parse(session.localStorage.getItem(QA)), 'investigador-nuevo-2026');
    assert.strictEqual(opened.studies[0].name, 'Población Demo Norte');
    assert.strictEqual(created, 0);
  });

  test('campo-qa: dos adopciones conservan el cofre original y el intermedio', async function () {
    var prep = await boot(root);
    var api = prep.sandbox.__campoRecover;
    function vault(name) {
      return {
        schema: 4,
        settings: { encrypt: true, retentionDays: 30, autoDelete: false, lockOnLeave: true, cloudEnabled: false },
        activeStudyId: 's',
        studies: [{ id: 's', name: name, segments: [], questions: [] }],
        interviews: [], batches: [], observations: [], mystery: [], draft: null,
      };
    }
    function exp(name) {
      return { kind: 'campo-respaldo', version: 1, schema: 4, studies: [{ id: 's', name: name, segments: [], questions: [] }], interviews: [], batches: [], observations: [], mystery: [] };
    }
    var original = JSON.stringify(await api.encryptJSON(vault('Estudio QA previo'), 'investigador-previo-2026'));
    var fileNorte = JSON.stringify(await api.encryptJSON(exp('Población Demo Norte'), 'clave-archivo-demo-2026'));
    var fileSur = JSON.stringify(await api.encryptJSON(exp('Población Demo Sur'), 'clave-archivo-demo-2026'));
    var firstStorage = {};
    firstStorage[QA] = original;
    var first = await boot(root, { storage: firstStorage });
    first.byId('lock-export-file').files = [fileWith(fileNorte)];
    first.byId('lock-export-pass').value = 'clave-archivo-demo-2026';
    await fire(first.byId('lock-export'), 'submit');
    first.byId('lock-adopt-replace').value = 'REEMPLAZAR';
    first.byId('lock-adopt-pass').value = 'investigador-uno-2026';
    first.byId('lock-adopt-again').value = 'investigador-uno-2026';
    await fire(first.byId('lock-adopt-form'), 'submit');
    var mid = first.localStorage.getItem(QA);
    assert.strictEqual(first.localStorage.getItem(QA + '.antes-de-migrar'), original);
    assert.strictEqual((await first.sandbox.__campoRecover.decryptJSON(JSON.parse(mid), 'investigador-uno-2026')).studies[0].name, 'Población Demo Norte');
    var secondStorage = {};
    secondStorage[QA] = mid;
    secondStorage[QA + '.antes-de-migrar'] = original;
    var second = await boot(root, { storage: secondStorage });
    second.byId('lock-export-file').files = [fileWith(fileSur)];
    second.byId('lock-export-pass').value = 'clave-archivo-demo-2026';
    await fire(second.byId('lock-export'), 'submit');
    second.byId('lock-adopt-replace').value = 'REEMPLAZAR';
    second.byId('lock-adopt-pass').value = 'investigador-dos-2026';
    second.byId('lock-adopt-again').value = 'investigador-dos-2026';
    await fire(second.byId('lock-adopt-form'), 'submit');
    assert.strictEqual(second.localStorage.getItem(QA + '.antes-de-migrar'), original);
    assert.strictEqual(backupHolding(second, mid).indexOf(QA + '.antes-de-migrar.'), 0);
    var originalData = await second.sandbox.__campoRecover.decryptJSON(JSON.parse(original), 'investigador-previo-2026');
    var midData = await second.sandbox.__campoRecover.decryptJSON(JSON.parse(mid), 'investigador-uno-2026');
    var lastData = await second.sandbox.__campoRecover.decryptJSON(JSON.parse(second.localStorage.getItem(QA)), 'investigador-dos-2026');
    assert.strictEqual(originalData.studies[0].name, 'Estudio QA previo');
    assert.strictEqual(midData.studies[0].name, 'Población Demo Norte');
    assert.strictEqual(lastData.studies[0].name, 'Población Demo Sur');
  });

  test('campo-qa: rechaza iteración fuera de rango, estudio nulo, archivo grande y el gancho de prueba', async function () {
    var prep = await boot(root);
    var api = prep.sandbox.__campoRecover;
    var packed = await api.encryptJSON({
      kind: 'campo-respaldo', version: 1, schema: 4,
      studies: [{ id: 's', name: 'Población Demo Norte', segments: [], questions: [] }],
      interviews: [], batches: [], observations: [], mystery: [],
    }, 'clave-archivo-demo-2026');
    var low = JSON.parse(JSON.stringify(packed));
    low.iter = 99999;
    var high = JSON.parse(JSON.stringify(packed));
    high.iter = 2000001;
    await assert.rejects(api.readExportText(JSON.stringify(low), 'clave-archivo-demo-2026'), function (error) { return error.message === 'bad-iter'; });
    await assert.rejects(api.readExportText(JSON.stringify(high), 'clave-archivo-demo-2026'), function (error) { return error.message === 'bad-iter'; });
    var badStudies = await api.encryptJSON({
      kind: 'campo-respaldo', version: 1, schema: 4,
      studies: [null], interviews: [], batches: [], observations: [], mystery: [],
    }, 'clave-archivo-demo-2026');
    await assert.rejects(api.readExportText(JSON.stringify(badStudies), 'clave-archivo-demo-2026'), function (error) { return error.message === 'bad-file'; });
    var quiet = await boot(root, { testHook: false });
    assert.strictEqual(quiet.sandbox.__campoRecover, undefined);
    var storage = {};
    storage[QA] = JSON.stringify(packed);
    var session = await boot(root, { storage: storage });
    var before = session.localStorage.getItem(QA);
    session.byId('lock-export-file').files = [{ size: 21 * 1024 * 1024, name: 'grande.campo.json', text: function () { throw new Error('leido'); } }];
    session.byId('lock-export-pass').value = 'clave-archivo-demo-2026';
    await fire(session.byId('lock-export'), 'submit');
    assert.ok(session.byId('lock-export-error').textContent.includes('20 MB'));
    assert.strictEqual(session.localStorage.getItem(QA), before);
    assert.strictEqual(session.byId('lock-export-pass').value, '');
  });

  test('campo-qa: una ficha mystery se adopta con el candado cerrado y el formulario viejo no la pisa', async function () {
    var prep = await boot(root);
    var api = prep.sandbox.__campoRecover;
    var payload = {
      kind: 'campo-respaldo', version: 1, schema: 4,
      studies: [{ id: 'demo-norte', name: 'Población Demo Norte', segments: [], questions: [] }],
      interviews: [], batches: [], observations: [],
      mystery: [{ id: 'ms-demo', espera: '5', uso: '1' }],
    };
    var shaped = api.stateFromExport(payload);
    assert.strictEqual(shaped.mystery[0].studyId, 'demo-norte');
    var good = JSON.stringify(await api.encryptJSON(payload, 'clave-archivo-demo-2026'));
    var session = await boot(root);
    session.byId('lock-export-file').files = [fileWith(good)];
    session.byId('lock-export-pass').value = 'clave-archivo-demo-2026';
    await fire(session.byId('lock-export'), 'submit');
    assert.strictEqual(session.byId('lock-form').hidden, true);
    assert.strictEqual(session.byId('lock-passkey').hidden, true);
    session.byId('lock-pass').value = 'clave-nueva-qa-2026';
    session.byId('lock-again').value = 'clave-nueva-qa-2026';
    await fire(session.byId('lock-form'), 'submit');
    assert.strictEqual(session.localStorage.getItem(QA), null);
    assert.ok(session.byId('lock-error').textContent.includes('archivo abierto'));
    assert.strictEqual(session.byId('lock-adopt').hidden, false);
    await fire(session.byId('lock-adopt-cancel'), 'click');
    assert.strictEqual(session.byId('lock-adopt').hidden, true);
    assert.strictEqual(session.byId('lock-form').hidden, false);
    assert.strictEqual(session.localStorage.getItem(QA), null);
    session.byId('lock-export-file').files = [fileWith(good)];
    session.byId('lock-export-pass').value = 'clave-archivo-demo-2026';
    await fire(session.byId('lock-export'), 'submit');
    session.byId('lock-adopt-pass').value = 'investigador-nuevo-2026';
    session.byId('lock-adopt-again').value = 'investigador-nuevo-2026';
    await fire(session.byId('lock-adopt-form'), 'submit');
    var opened = await session.sandbox.__campoRecover.decryptJSON(JSON.parse(session.localStorage.getItem(QA)), 'investigador-nuevo-2026');
    assert.strictEqual(opened.studies[0].name, 'Población Demo Norte');
    assert.strictEqual(opened.mystery[0].id, 'ms-demo');
    assert.strictEqual(opened.mystery[0].studyId, 'demo-norte');
  });

  test('campo-qa: un respaldo fallido al abrir un cofre legado no reescribe el cofre', async function () {
    function b64(bytes) { return Buffer.from(bytes).toString('base64'); }
    var pass = 'investigador-legado-2026';
    var body = {
      schema: 4,
      settings: { encrypt: true, retentionDays: 30, autoDelete: false, lockOnLeave: true, cloudEnabled: false },
      activeStudyId: 'old',
      studies: [{ id: 'old', name: 'Estudio QA previo', segments: [], questions: [] }],
      interviews: [], batches: [], observations: [], mystery: [], draft: null,
    };
    var salt = crypto.getRandomValues(new Uint8Array(16));
    var iv = crypto.getRandomValues(new Uint8Array(12));
    var base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey']);
    var aes = await crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt: salt, iterations: 120000, hash: 'SHA-256' },
      base, { name: 'AES-GCM', length: 256 }, false, ['encrypt'],
    );
    var data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, aes, new TextEncoder().encode(JSON.stringify(body)));
    var legacy = JSON.stringify({ v: 3, enc: true, kdf: 'PBKDF2-SHA256', iter: 120000, salt: b64(salt), iv: b64(iv), data: b64(new Uint8Array(data)) });
    var storage = {};
    storage[QA] = legacy;
    var session = await boot(root, { storage: storage });
    var originalSet = session.localStorage.setItem;
    session.localStorage.setItem = function (key, value) {
      if (String(key).indexOf('.antes-de-migrar') !== -1) throw new Error('QuotaExceededError');
      return originalSet.call(session.localStorage, key, value);
    };
    session.byId('lock-pass').value = pass;
    await fire(session.byId('lock-form'), 'submit');
    var hide = session.windowListeners.pagehide && session.windowListeners.pagehide[0];
    if (hide) await hide();
    assert.ok(session.byId('lock-error').textContent.includes('copia'));
    assert.strictEqual(session.byId('lock').hidden, false);
    assert.strictEqual(session.localStorage.getItem(QA), legacy);
    assert.strictEqual(session.localStorage.getItem(QA + '.antes-de-migrar'), null);
    session.localStorage.setItem = originalSet;
    session.byId('lock-pass').value = pass;
    await fire(session.byId('lock-form'), 'submit');
    assert.strictEqual(session.byId('lock').hidden, true);
    var opened = await session.sandbox.__campoRecover.decryptJSON(JSON.parse(session.localStorage.getItem(QA)), pass);
    assert.strictEqual(opened.studies[0].name, 'Estudio QA previo');
    assert.strictEqual(session.localStorage.getItem(QA + '.antes-de-migrar'), legacy);
  });
};
