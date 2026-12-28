import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { narratedLines, rememberNarration, splitJustSaid } from './narrated-speech';

const LIVROS = "A Mecânica passa pela porta, olha a sua mochila e balança a cabeça.\nMECÂNICA: 'Três livros? Sério?'";

test('acha a fala da Mecânica no fim da narração', () => {
  assert.deepEqual(narratedLines(LIVROS), [{ speaker: 'mecanica', text: 'Três livros? Sério?' }]);
});

test('separa várias falas, com parênteses, texto depois e a fala do jogador', () => {
  const text = "MURO: 'E aí... Tá pálido', ele diz.\n\nVOCÊ: 'Preciso de você.'\n\nMECÂNICA (baixinho): 'Copo d'água, já.' Ela sai.";
  assert.deepEqual(narratedLines(text), [
    { speaker: 'muro', text: 'E aí... Tá pálido' },
    { text: 'Preciso de você.' },
    { speaker: 'mecanica', text: "Copo d'água, já." },
  ]);
});

test('reconhece os outros nomes e o jeito que a IA escreve', () => {
  assert.equal(narratedLines("DÉBORA: 'Corre!'")[0].speaker, 'mecanica');
  assert.equal(narratedLines("VENDEDOR: 'Tem nada lá.'")[0].speaker, 'vendedor_posto');
  assert.deepEqual(narratedLines('Ele ri.\nO Muro: "Bora."'), [{ speaker: 'muro', text: 'Bora.' }]);
});

test('citação sem ninguém falando não vira fala', () => {
  assert.deepEqual(narratedLines("As palavras 'terá que temer nada' pulsam. Aviso: 'fechado'."), []);
  assert.deepEqual(narratedLines("Dar razão ao Muro: 'Vamos agora.'"), []);
});

test('quem falou e quem está no grupo lembram; os outros não', () => {
  const m = rememberNarration({}, [LIVROS], ['mecanica', 'muro']);
  assert.deepEqual(Object.keys(m).sort(), ['mecanica', 'muro']);
  assert.equal(m['muro'].recentMessages[0].speaker, 'mecanica');
});

test('narrar de novo leva a fala para o fim sem repetir', () => {
  const first = rememberNarration({}, [LIVROS, "MURO: 'Bora.'"], ['mecanica', 'muro']);
  const again = rememberNarration(first, [LIVROS], ['mecanica', 'muro']);
  assert.deepEqual(again['mecanica'].recentMessages.map(m => m.content), ['Bora.', 'Três livros? Sério?']);
  assert.equal(first['mecanica'].recentMessages.length, 2);
});

test('num save antigo só entra o que faltava', () => {
  const m = rememberNarration({}, [LIVROS], ['mecanica'], true);
  assert.deepEqual(rememberNarration(m, [LIVROS], ['mecanica'], true), m);
});

test('a fala da narração fica depois da conversa antiga', () => {
  const old = { role: 'npc' as const, content: 'Oi.', speaker: 'mecanica' };
  const { mecanica } = rememberNarration({ mecanica: { npcId: 'mecanica', summarizedContext: '', facts: [], recentMessages: [old] } }, [LIVROS], []);
  const { before, justSaid } = splitJustSaid(mecanica.recentMessages);
  assert.deepEqual(before, [old]);
  assert.equal(justSaid[0].content, 'Três livros? Sério?');
});

test('toda fala rotulada da história é reconhecida', () => {
  const data = readFileSync('src/app/data/storyData.json', 'utf8');
  const texts: string[] = [];
  JSON.parse(data, (_k, v) => { if (typeof v === 'string') texts.push(v); return v; });
  for (const t of texts) {
    const labels = t.match(/(?<!\p{L})\p{Lu}{4,}(?: \([^)]*\))?: ?'/gu) ?? [];
    assert.equal(narratedLines(t).length, labels.length, t);
  }
});
