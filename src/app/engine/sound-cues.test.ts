import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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

test('só o rangido tem deixa, uma vez dentro da casa; a tosse fica apenas no texto', () => {
  const played = story.flatMap(t => cuesIn(t).map(c => c.sfx));
  assert.deepEqual(played, ['casa-rangido']);
});

test('o som toca quando a escrita chega ao fim da frase da deixa, e não antes', () => {
  const text = 'Você ainda está olhando quando ouve, atrás de você: madeira rangendo. Vai e volta.';
  assert.deepEqual(cuesIn(text), [{ at: text.indexOf('. Vai'), sfx: 'casa-rangido' }]);
  assert.deepEqual(cuesIn("TIA MARIA: 'Demorou.' Ela tosse até a cadeira parar."), []);
});
