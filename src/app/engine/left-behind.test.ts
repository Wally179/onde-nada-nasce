import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { StoryNode, StoryOption } from '../types/game';
import type { RollTier } from './dice';
import { COMPANION_MAX_HP, handOverChaseFlags, isDying, resolveTouch } from './chase';
import { vitalsOf } from './companion';
import { helpersFor } from './dice-help';
import { judge } from './dice';
import { rollForOption } from './option-check';
import { EngineState, applyEffects, buttonOptions, chooseOption, createWorld, describeWorldForAI, enterNode, resolveDescription } from './story-engine';

const nodes = JSON.parse(readFileSync(join(process.cwd(), 'src/app/data/storyData.json'), 'utf-8')).nodes as Record<string, StoryNode>;
const HOUSE = nodes['cap1_casa_da_tocha'];
const AFTER = nodes['cap1_casa_depois'];
const IDS = ['mecanica', 'muro'];
const TIERS: RollTier[] = ['sucesso', 'preco', 'falha', 'apagado'];

function atHouse(party: string[], lost: string[], inventory: string[] = []): EngineState {
  const state: EngineState = {
    world: { ...createWorld(), party, flags: Object.fromEntries(lost.map(id => [`perdeu_${id}`, true])) }, inventory, tokens: 3,
    stats: { hp: 20, maxHp: 20, sanity: 100, stamina: 100, strength: 2, agility: 3, intelligence: 5, charisma: 3 },
  };
  return enterNode(state, HOUSE);
}
const buttons = (node: StoryNode, s: EngineState) => buttonOptions(node, s).map(v => v.option);
const find = (node: StoryNode, s: EngineState, text: RegExp): StoryOption => {
  const option = buttons(node, s).find(o => text.test(o.text));
  assert.ok(option, `${node.id}: ${text}`);
  return option;
};
const NAME: Record<string, RegExp> = { mecanica: /Débora!/, muro: /Renan!/ };
/** Chama pelo nome e entra na cena da volta. */
function call(state: EngineState, id: string, from = HOUSE): { state: EngineState; node: StoryNode } {
  const r = chooseOption(state, from, find(from, state, NAME[id]));
  const node = nodes[r.nextId!];
  return { state: enterNode(r.state, node), node };
}

test('chamado pelo nome, quem ficou na névoa volta com 0 de vida, morrendo', () => {
  for (const id of IDS) {
    const { state, node } = call(atHouse([], [id]), id);
    assert.equal(node.id, `cap1_casa_volta_${id}`);
    assert.equal(vitalsOf(state, id).hp, 0);
    assert.ok(isDying(state.world, id));
    assert.ok(!state.world.flags[`perdeu_${id}`]);
    assert.match(describeWorldForAI(state, {}), /ESTÁ MORRENDO/);
  }
});

test('vale para quem foi deixado e para quem caiu sem vida na fuga', () => {
  const s = atHouse(['mecanica'], []);
  const chased = { ...s, world: { ...s.world, chase: { distance: 0, sanityLost: 30 }, companionHarm: { mecanica: { hp: 10, sanity: 20 } } } };
  const fallen = resolveTouch(chased).state;
  assert.ok(!fallen.world.party.includes('mecanica') && !isDying(fallen.world, 'mecanica'));
  assert.ok(isDying(call(enterNode(fallen, HOUSE), 'mecanica').state.world, 'mecanica'));

  const run = nodes['cap1_fuga_nome'];
  const left = chooseOption(atHouse(['muro', 'mecanica'], []), run, run.options.find(o => o.id === 'C')!);
  assert.ok(isDying(call(enterNode(left.state, HOUSE), 'mecanica').state.world, 'mecanica'));
});

test('o socorro é um teste de Inteligência: se der certo, vive ferido; se falhar, morre', () => {
  for (const id of IDS) {
    const { state, node } = call(atHouse([], [id], ['Mertiolate']), id);
    const aids = buttons(node, state).filter(o => o.check);
    assert.deepEqual(aids.map(o => o.check!.stat), ['intelligence', 'intelligence']);
    assert.ok(aids[0].check!.dc < aids[1].check!.dc, 'o remédio ajuda');
    for (const aid of aids) {
      for (const tier of TIERS) {
        const r = chooseOption(state, node, aid, tier);
        const saved = tier === 'sucesso' || tier === 'preco';
        assert.equal(r.nextId, AFTER.id);
        assert.equal(r.state.world.party.includes(id), saved, `${id} ${tier}`);
        assert.equal(!!r.state.world.flags[`${id}_morreu`], !saved);
        assert.ok(!isDying(r.state.world, id));
        if (saved) assert.ok(vitalsOf(r.state, id).hp > 0 && vitalsOf(r.state, id).hp < COMPANION_MAX_HP[id] / 2);
      }
    }
  }
});

test('sem ajuda, a pessoa morre, e não dá para chamar de novo', () => {
  for (const id of IDS) {
    const { state, node } = call(atHouse([], [id]), id);
    const r = chooseOption(state, node, find(node, state, /Só segurar a mão/));
    assert.ok(r.state.world.flags[`${id}_morreu`]);
    assert.deepEqual(buttons(AFTER, enterNode(r.state, AFTER)).map(o => o.nextId), ['cap1_casa_dentro']);
  }
});

test('dá para trazer os dois, um depois do outro', () => {
  const first = call(atHouse([], IDS), 'mecanica');
  const healed = chooseOption(first.state, first.node, find(first.node, first.state, /camisa/), 'sucesso').state;
  const second = call(enterNode(healed, AFTER), 'muro', AFTER);
  const end = enterNode(chooseOption(second.state, second.node, find(second.node, second.state, /camisa/), 'sucesso').state, AFTER);
  assert.deepEqual([...end.world.party].sort(), IDS);
  assert.match(resolveDescription(AFTER, end), /A Mecânica está sentada.*O Muro está sentado/s);
});

test('quem não chama sabe o que escolheu; quem não perdeu ninguém segue como antes', () => {
  const s = atHouse(['muro'], ['mecanica']);
  assert.ok(!buttons(HOUSE, s).some(o => o.id === 'A'));
  const end = chooseOption(s, HOUSE, find(HOUSE, s, /Não chamar/)).state;
  assert.match(resolveDescription(nodes['cap2_start'], end), /não chamou/);
  assert.deepEqual(buttons(HOUSE, atHouse(['muro'], [])).map(o => o.id), ['A']);
});

test('quem está morrendo não ajuda no dado, e quem está bem ajuda', () => {
  const { state, node } = call(atHouse(['muro'], ['mecanica']), 'mecanica');
  const roll = rollForOption(find(node, state, /camisa/).check!, state);
  assert.deepEqual(helpersFor(state, roll, judge(5, roll), []).map(h => h.id), ['muro']);
});

test('nenhuma cena da casa passa de 4 botões', () => {
  const s = applyEffects(atHouse([], IDS, ['Mertiolate']), { set: ['ignorou_a_mochila'] });
  assert.ok(buttons(HOUSE, s).length <= 4);
});

test('o Caçula não herda a volta nem a morte dos companheiros', () => {
  const ids = ['cap1_casa_volta_mecanica', 'cap1_casa_volta_muro', AFTER.id, HOUSE.id];
  const json = JSON.stringify(ids.map(id => nodes[id].options));
  const written = [...json.matchAll(/"set":\[([^\]]*)\]/g)].flatMap(m => JSON.parse(`[${m[1]}]`) as string[]);
  assert.ok(written.length);
  for (const f of written) assert.deepEqual(handOverChaseFlags({ [f]: true }), { [`irmao_${f}`]: true }, f);
});
