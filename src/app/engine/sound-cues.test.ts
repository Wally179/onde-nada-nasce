import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SOUND_CUES } from '../data/sound-cues';
import { cuesIn } from './sound-cues';

/** Todos os textos escritos na história. */
function texts(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  return value && typeof value === 'object' ? Object.values(value).flatMap(texts) : [];
}
const story = texts(JSON.parse(readFileSync(join(process.cwd(), 'src/app/data/storyData.json'), 'utf-8')));

test('cada deixa aponta para uma única fala da história', () => {
  for (const cue of SOUND_CUES) {
    assert.equal(story.join('\n').split(cue.phrase).length - 1, 1, cue.phrase);
  }
});

test('toda deixa e todo som de opção têm arquivo; a tosse continua só no texto', () => {
  const data = JSON.parse(readFileSync(join(process.cwd(), 'src/app/data/storyData.json'), 'utf-8'));
  const names = [
    ...SOUND_CUES.flatMap(c => ('sfx' in c ? [c.sfx] : Object.values(c.byFlag))),
    ...Object.values(data.nodes as Record<string, { options: { sfx?: string }[] }>).flatMap(n => n.options.flatMap(o => o.sfx ?? [])),
  ];
  for (const name of names) assert.ok(existsSync(join(process.cwd(), 'public/assets/audio/sfx', name + '.ogg')), name);
  assert.ok(!names.some(n => n.includes('tosse')));
});

test('o irmão ouve a fita que foi escolhida', () => {
  const text = 'Você ouve a primeira música até o fim e entende o que ele nunca disse.';
  assert.deepEqual(cuesIn(text, { cap2_fita_forro: true }).map(c => c.sfx), ['fita-forro']);
  assert.deepEqual(cuesIn(text), []);
});

test('o som toca quando a escrita chega ao fim da frase da deixa, e não antes', () => {
  const text = 'Você ainda está olhando quando ouve, atrás de você: madeira rangendo. Vai e volta.';
  assert.deepEqual(cuesIn(text), [{ at: text.indexOf('. Vai'), sfx: 'casa-rangido' }]);
  assert.deepEqual(cuesIn("TIA MARIA: 'Demorou.' Ela tosse até a cadeira parar."), []);
});
