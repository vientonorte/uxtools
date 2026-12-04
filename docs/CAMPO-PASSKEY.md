> **Reemplazado (4-dic-2026).** Este documento quedó superado por el SSOT v2 de Campo (vault VN: Viento Norte/Campo/campo-ssot-2026-12-04.md). Se conserva como histórico; no usar como fuente de verdad.

## Recuperación desde export cifrado (4-dic-2026)

La pantalla de bloqueo tiene «Abrir desde export cifrado». El archivo `campo-respaldo-*.campo.json` se descifra en el navegador con la **clave del archivo**. Si la clave falla, el archivo no se lee o la copia previa no se puede guardar, no se escribe el cofre. Solo después de abrirlo se puede adoptar ese contenido como cofre, con una passkey nueva o una clave del investigador nueva. La passkey nueva se crea después de que la copia exista. Si ya había un cofre, `keepBackup()` lo copia: en `campo.etnografia.v1.antes-de-migrar` si ese hueco está libre, y si no en una clave nueva con la fecha (`….antes-de-migrar.<ISO>`), sin pisar la copia anterior. Hay que escribir `REEMPLAZAR`.

La clave del archivo no es la clave del investigador ni la passkey. El export se cifra con PBKDF2-SHA256 (600.000 iteraciones, sal nueva de 16 bytes) y AES-GCM. El archivo guarda `kdf: PBKDF2-SHA256`, sal, iv y ciphertext. No guarda `credId` ni `prfSalt`. Una passkey no lo abre. Nada sale del teléfono: no hay `fetch` de ese archivo ni del cofre.

En un cofre passkey el texto pide Face ID o passkey, y dice que no hay clave del investigador. En un cofre de frase pide la clave del investigador y aclara que no es la del archivo. La línea de diagnóstico muestra hostname, build, tipo de cofre (`passkey`, `passphrase` o `none`), si el navegador informa PRF, y el nombre del último error de passkey. No muestra estudios, ids, sales ni ciphertext.

«Primer uso» no pisa un blob que ya esté bajo la clave de almacenamiento: lo copia y pide `REEMPLAZAR`. `STORE`, `ITER`, `rpId` y el KDF de los cofres ya creados no cambian. El ensayo automático usa la clave `campo.etnografia.qa.v1` (campo-qa); el archivo que se publica sigue en `campo.etnografia.v1`.

# Campo · etnografía en /uxtools/campo/

Origen: vientonorte/etnografia-campo rama ds-vn @ 69346eb (anonimizada, códigos P1…P11). Archivos estáticos en `public/campo/`; Vite los copia a `dist/campo/`.

## Cifrado
- Siempre cifrado AES-GCM 256 en localStorage (`campo.etnografia.v1`). No hay modo en claro ni servidor ni cuentas.
- **Passkey (preferido):** WebAuthn con extensión PRF, rpId = `location.hostname` (vientonorte.io en producción).
  1. Primer uso → «Crear passkey y cifrar»: `credentials.create` (residentKey required, UV required, `prf.eval.first = prfSalt` 32 B aleatorios). Si `create` no entrega la salida PRF (iCloud Keychain), se hace un `credentials.get` inmediato.
  2. Clave = HKDF-SHA256(salidaPRF, salt 16 B, info «campo.etnografia aes-gcm v1») → AES-GCM.
  3. Blob guarda solo `kdf: WEBAUTHN-PRF-HKDF-SHA256`, `credId`, `prfSalt`, `salt`, `iv`, `data`. Sin la passkey no hay descifrado (no hay frase de respaldo en ese estudio).
  4. Desbloqueo → «Desbloquear con passkey»: `credentials.get` con allowCredentials = credId y el mismo prfSalt.
- **Fallback sin PRF:** clave del investigador, PBKDF2-SHA256 600.000 iteraciones (blobs antiguos 120k se migran al abrir).
- Si el dispositivo no entrega PRF se muestra el aviso y se usa la clave.

## Requisitos PRF
iOS/iPadOS 18+ o macOS 15+ con Safari y passkey en Apple Contraseñas / iCloud Keychain. No se puede probar en WebKit headless: allí el botón falla cerrado (no guarda nada) y se prueba el fallback.

## Privacidad
`<meta name="robots" content="noindex">` (GitHub Pages no permite cabeceras). Sin analítica, sin terceros, sin datos reales en el código (solo seed de demostración ficticio).

## Riesgo
Borrar la passkey o los datos del sitio en Safari = pérdida irreversible. Exportar con frecuencia.
