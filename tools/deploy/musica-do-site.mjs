/**
 * No site público, a estação 97.3 toca a nossa música original no lugar de radio.mp3,
 * que pode ser gravação de outro artista. Mexe só no build (dist); a pasta public fica como está.
 */
import { copyFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const original = fileURLToPath(new URL('./radio-original.mp3', import.meta.url));
const published = fileURLToPath(
  new URL('../../dist/onde-nada-nasce/browser/assets/audio/radio/radio.mp3', import.meta.url),
);

if (!existsSync(published)) {
  throw new Error(`Não achei ${published}: rode "ng build" antes e confira o caminho da música.`);
}
copyFileSync(original, published);
