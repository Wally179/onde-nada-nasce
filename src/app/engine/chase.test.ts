import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { StoryNode, StoryOption } from '../types/game';
import { REROLL_STAMINA, RollTier, canReroll, judge, rollDie } from './dice';
import { betterResult, helpersFor } from './dice-help';
import { changeStamina, staminaOf } from './stamina';
import { rollForOption } from './option-check';
import { PLAYER_ATTRIBUTES } from './attributes';
import { npcProfiles } from '../data/npcProfiles';
import { nextScene } from './chase-events';
import { COMPANION_MAX_HP, enterChase, handOverChaseFlags, resolveTouch } from './chase';
import {
  EngineState, applyEffects, chaseAfterFreeAction, chooseOption, createWorld, enterNode, normalizeWorld, visibleOptions,
} from './story-engine';

const nodes = JSON.parse(readFileSync(join(process.cwd(), 'src/app/data/storyData.json'), 'utf-8')).nodes as Record<string, StoryNode>;
const START = 'cap1_a_descida';
const SAFE = 'cap1_casa_da_tocha';
const PARTY_HP: Record<string, number> = { muro: 10, mecanica: 5 };

function makeState(party: string[] = [], over: Partial<EngineState['stats']> = {}, inventory = ['Carta da Tia Maria', '300 Cruzeiros Reais']): EngineState {
  const hp = 20 + party.reduce((sum, id) => sum + PARTY_HP[id], 0);
  return {
    world: { ...createWorld(), party }, inventory, tokens: 3,
    stats: { hp, maxHp: hp, sanity: 100, stamina: 100, ...PLAYER_ATTRIBUTES.Protagonista, ...over },
  };
}

const chased = (party: string[], distance: number, sanityLost: number): EngineState => {
  const s = makeState(party);
  return { ...s, world: { ...s.world, chase: { distance, sanityLost } } };
};

test('o primeiro toque tira só sanidade, do jogador e dos companheiros', () => {
  const { state, log } = resolveTouch(chased(['muro'], 0, 0));
  assert.equal(state.stats.sanity, 90);
  assert.equal(state.stats.hp, 30);
  assert.deepEqual(state.world.companionHarm['muro'], { hp: 0, sanity: 10 });
  assert.deepEqual(state.world.chase, { distance: 1, sanityLost: 10 });
  assert.equal(log.length, 1);
});

test('depois de 10 de sanidade perdidos na fuga, o toque também fere, com as pétalas', () => {
  const { state, log } = resolveTouch(chased(['muro'], 0, 10));
  assert.equal(state.stats.sanity, 90);
  assert.equal(state.stats.hp, 20);
  assert.equal(state.world.companionHarm['muro'].hp, 10);
  assert.match(log[0], /pétalas de rosa/);
  assert.equal(resolveTouch(chased([], 0, 9)).state.stats.hp, 20);
});

test('sem o Nada ter alcançado, nada acontece', () => {
  const s = chased([], 1, 50);
  assert.equal(resolveTouch(s).state, s);
});

test('companheiro sem vida cai e sai do grupo', () => {
  const s = chased(['muro', 'mecanica'], 0, 30);
  const hurt = { ...s, world: { ...s.world, companionHarm: { mecanica: { hp: 10, sanity: 20 } } } };
  const { state, log } = resolveTouch(hurt);
  assert.deepEqual(state.world.party, ['muro']);
  assert.equal(state.world.flags['perdeu_mecanica'], true);
  assert.equal(log.length, 2);
});

test('sanidade perdida em escolhas conta para a fuga, e só durante ela', () => {
  assert.equal(applyEffects(chased([], 3, 0), { sanity: -5 }).world.chase?.sanityLost, 5);
  assert.equal(applyEffects(makeState(), { sanity: -5 }).world.chase, null);
});

test('a fuga começa ao descer, recomeça para o Caçula e termina na casa', () => {
  const first = enterNode(makeState(), nodes[START]);
  assert.deepEqual(first.world.chase, { distance: 1, sanityLost: 0 });
  assert.deepEqual(enterNode({ ...first, world: { ...first.world, chase: null } }, nodes[START]).world.chase, { distance: 1, sanityLost: 0 });
  assert.equal(enterNode(first, nodes[SAFE]).world.chase, null);
  assert.deepEqual(enterChase({ distance: 1, sanityLost: 7 }, {}), { distance: 1, sanityLost: 7 });
});

test('ação livre que falha gasta tempo; aprovada, não', () => {
  assert.equal(chaseAfterFreeAction(chased([], 2, 0), false).state.world.chase?.distance, 1);
  assert.equal(chaseAfterFreeAction(chased([], 2, 0), true).state.world.chase?.distance, 2);
  assert.equal(chaseAfterFreeAction(makeState(), false).log.length, 0);
});

test('saves antigos, sem fuga nem ferimentos, continuam abrindo', () => {
  const world = normalizeWorld({ flags: {} });
  assert.equal(world.chase, null);
  assert.deepEqual(world.companionHarm, {});
});

test('vida máxima dos companheiros bate com o perfil', () => {
  for (const [id, hp] of Object.entries(COMPANION_MAX_HP)) assert.equal(npcProfiles[id].atributos.maxHp, hp);
});

test('o Caçula não herda os fatos da fuga do irmão, mas eles ficam registrados', () => {
  assert.deepEqual(handOverChaseFlags({ perdeu_muro: true, ligou_pro_irmao: true }), { irmao_perdeu_muro: true, ligou_pro_irmao: true });
});

test('todo fato gravado nas cenas de fuga é tratado na troca de personagem', () => {
  const written = Object.values(nodes).filter(n => n.chase || n.id === SAFE).flatMap(n => [
    ...(n.onEnter?.set ?? []),
    ...n.options.flatMap(o => [...(o.effects?.set ?? []), ...[...(o.outcomes ?? []), ...Object.values(o.check?.results ?? {}).flat()].flatMap(oc => oc.effects?.set ?? [])]),
  ]);
  for (const f of written) assert.deepEqual(handOverChaseFlags({ [f]: true }), { [`irmao_${f}`]: true }, f);
});

/** `touches`: quantas vezes o Nada alcançou o grupo. `events`: imprevistos que apareceram. */
type Ending = { alive: boolean; hp: number; party: number; touches: number; events?: string[] };
const TIERS: RollTier[] = ['sucesso', 'preco', 'falha', 'apagado'];

function playable(node: StoryNode, state: EngineState): StoryOption[] {
  return visibleOptions(node, state).filter(v => !v.locked && !v.option.hidden).map(v => v.option);
}

const enter = (state: EngineState, nextId: string): EngineState => (nextId === 'death' ? state : enterNode(state, nodes[nextId]));

const touchesIn = (log: string[]): number => log.filter(l => /^Ele (te )?alcança/.test(l)).length;

/** Joga todos os caminhos das cenas fixas pelos botões, com todos os resultados do dado (sem imprevistos). */
function allEndings(start: EngineState): Ending[] {
  const out: Ending[] = [];
  const walk = (state: EngineState, id: string, touches: number) => {
    if (id === 'death' || id === SAFE) {
      out.push({ alive: id === SAFE, hp: state.stats.hp, party: state.world.party.length, touches });
      return;
    }
    const node = nodes[id];
    const options = playable(node, state);
    if (options.length < 2 || options.length > 4) assert.fail(`${id}: ${options.length} opções`);
    for (const option of options) {
      for (const tier of option.check ? TIERS : [undefined]) {
        const r = chooseOption(state, node, option, tier);
        if (!r.nextId) assert.fail(`${id}:${option.id} sem destino`);
        walk(enter(r.state, r.nextId), r.nextId, touches + touchesIn(r.log));
      }
    }
  };
  walk(enterNode(start, nodes[START]), START, 0);
  return out;
}

const HOME_BAG = ['Carta da Tia Maria', '300 Cruzeiros Reais', 'Foto dos três', 'Gravador com a fita dos três', 'Pilhas do controle', 'Canivete suíço'];

const CASES: [string, EngineState][] = [
  ['sozinho', makeState()],
  ['sozinho sem carta', makeState([], {}, ['300 Cruzeiros Reais'])],
  ['com o Muro', makeState(['muro'])],
  ['com a Mecânica', makeState(['mecanica'])],
  ['os três', makeState(['muro', 'mecanica'])],
  ['sozinho com foto e gravador', makeState([], {}, HOME_BAG)],
  ['os três com foto e gravador', makeState(['muro', 'mecanica'], {}, HOME_BAG)],
  ['Caçula', makeState([], PLAYER_ATTRIBUTES.Cacula, ['Revólver .38 raspado (6 balas)'])],
];

for (const [name, start] of CASES) {
  test(`fuga ${name}: dá para chegar inteiro, e dá para se ferir`, () => {
    const ends = allEndings(start);
    assert.ok(ends.some(e => e.alive && e.party === start.world.party.length && e.hp === start.stats.hp), 'nenhum caminho salva todos');
    assert.ok(ends.some(e => e.hp < start.stats.hp), 'nenhum caminho fere');
  });
}

test('sozinho, dá para morrer na fuga', () => {
  assert.ok(allEndings(makeState()).some(e => !e.alive));
});

/** Gerador fixo: a simulação dá sempre o mesmo resultado. */
function seeded(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

/** Uma fuga com dados de verdade, escolhendo ao acaso; nas falhas insiste e depois pede ajuda, enquanto houver fôlego. */
function simulate(start: EngineState, random: () => number): Ending {
  let id = START;
  let state = enterNode(start, nodes[START]);
  let touches = 0;
  let events: string[] = [];
  while (id !== SAFE && id !== 'death') {
    const options = playable(nodes[id], state);
    const option = options[Math.floor(random() * options.length)];
    let tier: RollTier | undefined;
    if (option.check) {
      const roll = rollForOption(option.check, state);
      let result = judge(rollDie(random), roll);
      if (result.tier === 'falha' && canReroll(result, staminaOf(state, roll.who))) {
        state = changeStamina(state, roll.who, -REROLL_STAMINA);
        result = judge(rollDie(random), roll);
      }
      for (const helper of helpersFor(state, roll, result, [])) {
        if (result.tier !== 'falha' || helper.tired) continue;
        state = changeStamina(state, helper.id, -REROLL_STAMINA);
        result = betterResult(result, judge(rollDie(random), helper.check));
      }
      tier = result.tier;
    }
    const r = chooseOption(state, nodes[id], option, tier);
    touches += touchesIn(r.log);
    events = r.state.world.chase?.events ?? events;
    const next = nextScene(r.state, r.nextId!, nodes, random);
    id = next.nodeId;
    state = enter(next.state, id);
  }
  return { alive: id === SAFE, hp: state.stats.hp, party: state.world.party.length, touches, events };
}

const RUNS = 4000;
for (const [name, start] of CASES) {
  test(`fuga ${name}: escolhendo ao acaso, a maioria chega, mas o Nada costuma alcançar`, () => {
    const random = seeded(1994);
    const ends = Array.from({ length: RUNS }, () => simulate(start, random));
    const share = (f: (e: Ending) => boolean) => ends.filter(f).length / RUNS;
    const alive = share(e => e.alive);
    const untouched = share(e => e.touches === 0);
    if (process.env['FUGA_STATS']) console.log(name, 'vivos', alive.toFixed(2), 'intocados', untouched.toFixed(2), 'rasgados', share(e => e.touches > 1).toFixed(2), 'grupo', share(e => e.alive && e.party === start.world.party.length).toFixed(2));
    assert.ok(ends.filter(e => e.alive).every(e => new Set(e.events).size === 3 && e.events!.length === 3), 'cada fuga tem 3 imprevistos diferentes');
    assert.ok(alive >= 0.7, `só ${alive} chegam vivos`);
    assert.ok(untouched <= 0.6, `${untouched} nunca são alcançados`);
  });
}
