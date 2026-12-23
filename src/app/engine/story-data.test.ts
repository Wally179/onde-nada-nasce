/**
 * Verifica o storyData.json: cenas inexistentes, flags lidas mas nunca gravadas, itens fora do catálogo.
 * Roda com `npm test` a partir da raiz do projeto.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { StoryNode, StoryOption } from '../types/game';
import type { Condition, Effects, OptionOutcome } from '../types/world';
import { findItem } from '../data/items';
import { DC_DESPERATE, DC_HARD, DC_RISKY } from './dice';
import { MAX_BUTTON_OPTIONS, EngineState, applyEffects, buttonOptions, createWorld } from './story-engine';

const SPECIAL_TARGETS = new Set(['__menu__', 'death']);
const KNOWN_NPCS = new Set(['muro', 'mecanica']);

const TIERS = ['sucesso', 'preco', 'falha', 'apagado'] as const;

/** Todos os desfechos possíveis de uma opção: os condicionais e os do dado. */
const outcomesOf = (o: StoryOption): OptionOutcome[] => [
  ...(o.outcomes ?? []),
  ...Object.values(o.check?.results ?? {}).flat(),
];

const raw = JSON.parse(readFileSync(join(process.cwd(), 'src/app/data/storyData.json'), 'utf-8'));
const nodes = raw.nodes as Record<string, StoryNode>;

function conditionsOf(node: StoryNode): Condition[] {
  const out: Condition[] = [];
  const push = (c?: Condition) => {
    if (!c) return;
    out.push(c);
    (c.any ?? []).forEach(push);
  };
  (node.variants ?? []).forEach(v => push(v.when));
  for (const o of node.options) {
    push(o.requires);
    outcomesOf(o).forEach(oc => push(oc.when));
    (o.check?.mods ?? []).forEach(m => push(m.when));
  }
  return out;
}

function effectsOf(node: StoryNode): Effects[] {
  const out: Effects[] = [];
  if (node.onEnter) out.push(node.onEnter);
  for (const o of node.options) {
    if (o.effects) out.push(o.effects);
    outcomesOf(o).forEach(oc => oc.effects && out.push(oc.effects));
  }
  return out;
}

const list = (v: string | string[] | undefined) => (v === undefined ? [] : Array.isArray(v) ? v : [v]);

test('toda cena referenciada existe', () => {
  const missing: string[] = [];
  for (const node of Object.values(nodes)) {
    for (const o of node.options) {
      const targets = [o.nextId, ...outcomesOf(o).map(oc => oc.nextId)].filter((t): t is string => !!t);
      for (const t of targets) if (!nodes[t] && !SPECIAL_TARGETS.has(t)) missing.push(`${node.id} -> ${t}`);
    }
  }
  assert.deepEqual(missing, []);
});

test('o id de cada cena bate com a chave', () => {
  for (const [key, node] of Object.entries(nodes)) assert.equal(node.id, key);
});

test('toda flag lida é gravada em algum lugar', () => {
  const written = new Set(Object.values(nodes).flatMap(n => effectsOf(n).flatMap(e => e.set ?? [])));
  const read = Object.values(nodes).flatMap(n => conditionsOf(n).flatMap(c => [...list(c.flag), ...list(c.notFlag)]));
  assert.deepEqual([...new Set(read)].filter(f => !written.has(f)), []);
});

test('todo item citado existe no catálogo', () => {
  const names = Object.values(nodes).flatMap(n => [
    ...conditionsOf(n).flatMap(c => [c.hasItem, c.lacksItem]),
    ...effectsOf(n).flatMap(e => [...(e.addItem ?? []), ...(e.removeItem ?? [])]),
  ]).filter((x): x is string => !!x);
  assert.deepEqual(names.filter(n => findItem(n)?.name !== n), []);
});

test('relações e grupo só citam NPCs conhecidos', () => {
  const ids = Object.values(nodes).flatMap(n => [
    ...conditionsOf(n).flatMap(c => [...Object.keys(c.rel ?? {}), c.inParty, c.notInParty]),
    ...effectsOf(n).flatMap(e => [...Object.keys(e.rel ?? {}), ...(e.party ?? []), ...(e.joinParty ?? []), ...(e.leaveParty ?? [])]),
  ]).filter((x): x is string => !!x);
  assert.deepEqual(ids.filter(id => !KNOWN_NPCS.has(id)), []);
});

test('opções de uma cena têm ids únicos', () => {
  for (const node of Object.values(nodes)) {
    const ids = node.options.map(o => o.id);
    assert.equal(new Set(ids).size, ids.length, node.id);
  }
});

test(`nenhuma cena mostra mais de ${MAX_BUTTON_OPTIONS} botões, em qualquer grupo, com ou sem a carta`, () => {
  const parties = [[], ['muro'], ['mecanica'], ['muro', 'mecanica']];
  const tooMany: string[] = [];
  for (const party of parties) {
    for (const inventory of [['Carta da Tia Maria'], []]) {
      const base: EngineState = {
        world: createWorld(), inventory, tokens: 3,
        stats: { hp: 20, maxHp: 20, sanity: 100, stamina: 100, strength: 3, agility: 3, intelligence: 10, charisma: 3 },
      };
      const state = applyEffects(base, { party });
      for (const node of Object.values(nodes)) {
        const n = buttonOptions(node, state).length;
        if (n > MAX_BUTTON_OPTIONS) tooMany.push(`${node.id} [${party.join('+') || 'sozinho'}${inventory.length ? '' : ', sem carta'}]: ${n}`);
      }
    }
  }
  assert.deepEqual(tooMany, []);
});

test('opções com dado têm os quatro desfechos, dificuldade conhecida e quem rola está presente', () => {
  const problems: string[] = [];
  for (const node of Object.values(nodes)) {
    for (const o of node.options) {
      if (!o.check) continue;
      const where = `${node.id}:${o.id}`;
      if (o.outcomes) problems.push(`${where} mistura outcomes e check`);
      if (![DC_RISKY, DC_HARD, DC_DESPERATE].includes(o.check.dc)) problems.push(`${where} dificuldade ${o.check.dc}`);
      if (o.check.who && o.requires?.inParty !== o.check.who) problems.push(`${where} não exige ${o.check.who} no grupo`);
      for (const tier of TIERS) {
        const list = [o.check.results[tier] ?? []].flat();
        const last = list[list.length - 1];
        if (!last?.result || last.when) problems.push(`${where} sem desfecho garantido para ${tier}`);
      }
    }
  }
  assert.deepEqual(problems, []);
});
