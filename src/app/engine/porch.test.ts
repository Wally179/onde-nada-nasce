import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { StoryNode } from '../types/game';
import { currentGoal } from './notebook';
import { EngineState, applyEffects, buttonOptions, chooseOption, createWorld, enterNode, resolveDescription, resolveSetting } from './story-engine';

const nodes = JSON.parse(readFileSync(join(process.cwd(), 'src/app/data/storyData.json'), 'utf-8')).nodes as Record<string, StoryNode>;
const HOUSE = nodes['cap1_casa_dentro'];
const PORCH = nodes['cap1_varanda'];
const LETTER = 'Carta da Tia Maria';

type Setup = { party?: string[]; flags?: string[]; letter?: boolean; visited?: string[] };
function arrive({ party = [], flags = [], letter = true, visited = [] }: Setup = {}): string {
  const base: EngineState = {
    world: { ...createWorld(), visited }, inventory: letter ? [LETTER] : [], tokens: 3,
    stats: { hp: 20, maxHp: 20, sanity: 100, stamina: 100, strength: 3, agility: 3, intelligence: 4, charisma: 3 },
  };
  return resolveDescription(PORCH, enterNode(applyEffects(base, { party, set: flags }), PORCH));
}

const BOTH = /Três\. Que bom/;
const MURO = /Não, meu filho/;
const MECANICA = /Isso não foi montado/;
const MISSING = /Faltou alguém/;
const ALONE = /Veio sozinho/;
const DROPPED = /Então alguém vai ler/;
const BURNT = /Papel é fácil/;
const YOUNGER = /Você não é o que eu chamei.*Cadê o meu irmão\?.*destino arrumou outro caminho.*Ainda\./s;
const ALL = [BOTH, MURO, MECANICA, MISSING, ALONE, DROPPED, BURNT, YOUNGER];

function only(text: string, ...expected: RegExp[]) {
  for (const re of ALL) assert.equal(re.test(text), expected.includes(re), String(re));
}

test('a janela dá o rangido e libera os fundos, que levam à varanda', () => {
  let state: EngineState = enterNode({
    world: createWorld(), inventory: [], tokens: 0,
    stats: { hp: 20, maxHp: 20, sanity: 100, stamina: 100, strength: 3, agility: 3, intelligence: 4, charisma: 3 },
  }, HOUSE);
  const find = (id: string) => buttonOptions(HOUSE, state).find(v => v.option.id === id)!;
  assert.equal(find('Z').locked, true);
  const looked = chooseOption(state, HOUSE, find('J').option);
  state = looked.state;
  assert.match(looked.log.join(' '), /A única luz é a desta\..*madeira rangendo/s);
  assert.doesNotMatch(looked.log.join(' '), /cadeira/);
  assert.equal(currentGoal(state), 'Um rangido nos fundos da casa.');
  assert.equal(find('Z').option.text, 'Seguir o rangido até os fundos.');
  const left = chooseOption(state, HOUSE, find('Z').option);
  assert.equal(left.nextId, 'cap1_varanda');
  assert.deepEqual(left.log, ['Nos fundos há uma porta aberta. Não estava aberta antes.']);
});

test('a varanda tem uma só saída, sem campo para digitar nem conversa, e termina o capítulo', () => {
  assert.equal(PORCH.location, 'Casa Abandonada');
  assert.equal(PORCH.allowFourthOption, false);
  assert.equal(PORCH.noTalk, true);
  assert.equal(PORCH.opener, undefined);
  assert.deepEqual(PORCH.npcsPresentes, []);
  assert.deepEqual(PORCH.options.map(o => [o.text, o.nextId]), [['O que é essa caixa?', 'cap2_start']]);
  assert.match(PORCH.options[0].result!, /é onde nada nasce\.'$/);
  assert.equal(PORCH.options[0].effects, undefined);
});

test('a velha reage a quem chegou junto', () => {
  only(arrive({ party: ['muro', 'mecanica'] }), BOTH);
  only(arrive({ party: ['muro'] }), MURO);
  only(arrive({ party: ['mecanica'] }), MECANICA);
  only(arrive(), ALONE);
});

test('quem morreu ou ficou na névoa faz falta, e não aparece', () => {
  for (const id of ['muro', 'mecanica']) {
    for (const flag of [`${id}_morreu`, `perdeu_${id}`]) only(arrive({ flags: [flag] }), MISSING);
  }
  only(arrive({ party: ['muro'], flags: ['mecanica_morreu'] }), MURO, MISSING);
});

test('sem a carta, ela pergunta conforme o que foi feito com ela', () => {
  only(arrive({ letter: false, flags: ['largou_a_carta_na_fuga'] }), ALONE, DROPPED);
  only(arrive({ letter: false }), ALONE, BURNT);
});

test('o Caçula é outro: não há pergunta sobre a carta, e as variantes de grupo somam', () => {
  const visited = ['cap1_delegacia'];
  only(arrive({ visited, letter: false }), ALONE, YOUNGER);
  only(arrive({ visited, letter: false, party: ['muro'] }), MURO, YOUNGER);
  only(arrive({ visited, letter: false, flags: ['irmao_largou_a_carta_na_fuga', 'irmao_muro_morreu'] }), ALONE, YOUNGER);
});

test('o começo do capítulo 2 não promete mais a pergunta da carta', () => {
  const state: EngineState = {
    world: createWorld(), inventory: [], tokens: 0,
    stats: { hp: 20, maxHp: 20, sanity: 100, stamina: 100, strength: 3, agility: 3, intelligence: 4, charisma: 3 },
  };
  const text = resolveDescription(nodes['cap2_start'], state);
  assert.match(text, /A carta não está mais com você\./);
  assert.doesNotMatch(text, /vai perguntar/);
});

test('o fim do capítulo continua na varanda, com o close na Maria e na caixa', () => {
  const END = nodes['cap2_start'];
  const base: EngineState = {
    world: { ...createWorld(), visited: ['cap1_varanda'] }, inventory: [], tokens: 0,
    stats: { hp: 20, maxHp: 20, sanity: 100, stamina: 100, strength: 3, agility: 3, intelligence: 4, charisma: 3 },
  };
  const porch = resolveSetting(PORCH, base);
  const end = resolveSetting(END, base);
  for (const key of ['location', 'ambience', 'ambienceTenso'] as const) {
    assert.equal(end[key], porch[key], key);
  }
  assert.equal(porch.image, 'varanda-maria.webp');
  assert.equal(end.image, 'varanda-maria-foco.webp'); // o close só aparece no fim
  assert.equal(end.imageTenso, 'varanda-maria-foco-tenso.webp');
  for (const file of [porch.image!, porch.imageTenso!, end.image!, end.imageTenso!]) {
    assert.ok(existsSync(join(process.cwd(), 'public/assets/locations', file)), file);
  }
});

test('o resumo do capítulo só abre quando o jogador escolhe a opção', () => {
  assert.deepEqual(nodes['cap2_start'].options.map(o => [o.text, o.nextId]), [
    ['Ver o resumo do capítulo.', '__resumo__'],
    ['Começar o Capítulo 2.', 'cap2_caixa'],
    ['Voltar ao menu.', '__menu__'],
  ]);
});

test('a varanda toca o som definitivo, do começo ao fim do capítulo', () => {
  const state: EngineState = {
    world: { ...createWorld(), visited: ['cap1_varanda'] }, inventory: [], tokens: 0,
    stats: { hp: 20, maxHp: 20, sanity: 100, stamina: 100, strength: 3, agility: 3, intelligence: 4, charisma: 3 },
  };
  for (const id of ['cap1_varanda', 'cap2_start']) {
    const s = resolveSetting(nodes[id], state);
    assert.equal(s.ambience, 'varanda-maria.ogg', id);
    assert.equal(s.ambienceTenso, 'varanda-maria.ogg', id);
  }
  assert.ok(existsSync(join(process.cwd(), 'public/assets/audio/ambience/varanda-maria.ogg')));
});
