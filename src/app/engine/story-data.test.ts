/**
 * Verifica o storyData.json: cenas inexistentes, flags lidas mas nunca gravadas, itens fora do catálogo.
 * Roda com `npm test` a partir da raiz do projeto.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ExplorePoint, StoryNode, StoryOption } from '../types/game';
import type { Condition, Effects, OptionOutcome } from '../types/world';
import { findItem } from '../data/items';
import { BACK_TO_CHASE } from './chase-events';
import { DC_DESPERATE, DC_HARD, DC_RISKY } from './dice';
import { BACKPACK_SLOTS, spaceUsed } from './backpack';
import { MAX_BUTTON_OPTIONS, EngineState, applyEffects, chooseOption, buttonOptions, createWorld, moveGuests, refuseCall, visibleOptions } from './story-engine';

const SPECIAL_TARGETS = new Set(['__menu__', '__resumo__', '__conclusao__', 'death']);
const KNOWN_NPCS = new Set(['muro', 'mecanica']);

const TIERS = ['sucesso', 'preco', 'falha', 'apagado'] as const;

/** Todos os desfechos possíveis de uma opção: os condicionais e os do dado. */
const outcomesOf = (o: StoryOption): OptionOutcome[] => [
  ...(o.outcomes ?? []),
  ...Object.values(o.check?.results ?? {}).flat(),
  ...Object.values(o.minigame?.results ?? {}).flat(),
];

const raw = JSON.parse(readFileSync(join(process.cwd(), 'src/app/data/storyData.json'), 'utf-8'));
const nodes = raw.nodes as Record<string, StoryNode>;
const places = raw.places as Record<string, Pick<StoryNode, 'id' | 'options'>>;
/** Cenas e lugares: os dois têm opções com condições e efeitos. */
const sources = [...Object.values(nodes), ...Object.values(places)] as StoryNode[];
const homeItems = [...new Set(Object.values(places).flatMap(p => effectsOf(p as StoryNode).flatMap(e => e.stash ?? [])))];

function conditionsOf(node: StoryNode): Condition[] {
  const out: Condition[] = [];
  const push = (c?: Condition) => {
    if (!c) return;
    out.push(c);
    (c.any ?? []).forEach(push);
  };
  (node.variants ?? []).forEach(v => push(v.when));
  for (const g of node.goals ?? []) push(g.when);
  for (const o of node.options) {
    push(o.requires);
    push(o.hideWhen);
    outcomesOf(o).forEach(oc => push(oc.when));
    (o.check?.mods ?? []).forEach(m => push(m.when));
  }
  return out;
}

function effectsOf(node: StoryNode): Effects[] {
  const out: Effects[] = [];
  if (node.onEnter) out.push(node.onEnter);
  for (const c of Object.values(node.callable ?? {})) if (c.resists) out.push({ set: [c.resists.flag] });
  for (const g of node.goals ?? []) out.push({ set: g.set }, g.effects ?? {});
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
      for (const t of targets) if (t === BACK_TO_CHASE ? !node.chase : !nodes[t] && !SPECIAL_TARGETS.has(t)) missing.push(`${node.id} -> ${t}`);
    }
  }
  assert.deepEqual(missing, []);
});

test('o id de cada cena bate com a chave', () => {
  for (const [key, node] of Object.entries(nodes)) assert.equal(node.id, key);
});

test('toda flag lida é gravada em algum lugar', () => {
  const written = new Set(sources.flatMap(n => effectsOf(n).flatMap(e => e.set ?? [])));
  // Estas o mural grava quando o jogador confirma a conclusão
  for (const id of ['inimigo', 'entrar', 'esconder']) written.add(`mural_conclusao_${id}`);
  // E estas a troca para o irmão grava (engine/takeover.ts)
  written.add('cap2_muro_capturado').add('cap2_mecanica_capturada');
  const read = sources.flatMap(n => conditionsOf(n).flatMap(c => [...list(c.flag), ...list(c.notFlag)]));
  assert.deepEqual([...new Set(read)].filter(f => !written.has(f)), []);
});

test('todo item citado existe no catálogo', () => {
  const names = sources.flatMap(n => [
    ...conditionsOf(n).flatMap(c => [...list(c.hasItem), c.lacksItem]),
    ...effectsOf(n).flatMap(e => [...(e.addItem ?? []), ...(e.removeItem ?? []), ...(e.stash ?? [])]),
  ]).filter((x): x is string => !!x);
  assert.deepEqual(names.filter(n => findItem(n)?.name !== n), []);
});

test('relações e grupo só citam NPCs conhecidos', () => {
  const ids = sources.flatMap(n => [
    ...conditionsOf(n).flatMap(c => [...Object.keys(c.rel ?? {}), c.inParty, c.notInParty, c.guest, ...list(c.notGuest)]),
    ...effectsOf(n).flatMap(e => [...Object.keys(e.rel ?? {}), ...(e.party ?? []), ...(e.joinParty ?? []), ...(e.leaveParty ?? []), ...(e.joinGuests ?? [])]),
  ]).filter((x): x is string => !!x);
  assert.deepEqual(ids.filter(id => !KNOWN_NPCS.has(id)), []);
});

test('opções de uma cena têm ids únicos', () => {
  for (const node of sources) {
    const ids = node.options.map(o => o.id);
    assert.equal(new Set(ids).size, ids.length, node.id);
  }
});

test(`nenhuma cena mostra mais de ${MAX_BUTTON_OPTIONS} botões, em qualquer grupo, com ou sem a carta`, () => {
  const parties = [[], ['muro'], ['mecanica'], ['muro', 'mecanica']];
  const tooMany: string[] = [];
  for (const party of parties) {
    for (const inventory of [['Carta da Tia Maria'], [], ['Carta da Tia Maria', '300 Cruzeiros Reais', ...homeItems]]) {
      const base: EngineState = {
        world: createWorld(), inventory, tokens: 3,
        stats: { hp: 20, maxHp: 20, sanity: 100, stamina: 100, strength: 3, agility: 3, intelligence: 10, charisma: 3 },
      };
      const inParty = applyEffects(base, { party });
      for (const node of Object.values(nodes)) {
        // Inclui os casos em que alguém foi chamado: um veio e o outro reclamou, ou vieram todos
        const called = Object.keys(node.callable ?? {});
        const refused = moveGuests(refuseCall(inParty, node, called), node, ['muro'], []);
        const n = Math.max(...[inParty, refused, moveGuests(refused, node, called, [])].map(s => buttonOptions(node, s).length));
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

test('o lugar de cada cena existe, e cada ponto tem nome, texto e some depois de examinado', () => {
  const used = Object.values(nodes).flatMap(n => [n.explore, ...(n.settings ?? []).map(s => s.explore)]).filter((x): x is string => !!x);
  assert.deepEqual(used.filter(id => !places[id]), []);
  for (const place of Object.values(places)) {
    for (const p of place.options as ExplorePoint[]) {
      assert.ok(p.label && p.text && p.stay, `${place.id}:${p.id}`);
      assert.ok(p.result || outcomesOf(p).length, `${place.id}:${p.id} não narra nada`);
    }
  }
});

test('todo mini game tem um desfecho garantido para cada jeito de terminar', () => {
  const canLose = ['braco', 'truco', 'riso', 'bafo'];
  for (const place of Object.values(places)) {
    for (const p of place.options) {
      if (!p.minigame) continue;
      const { id, results } = p.minigame;
      for (const end of ['venceu', 'pulou', ...(canLose.includes(id) ? ['perdeu'] : [])] as const) {
        const list = [(results as Record<string, OptionOutcome | OptionOutcome[]>)[end] ?? []].flat();
        const last = list[list.length - 1];
        assert.ok(last?.result && !last.when, `${id}: ${end}`);
      }
    }
  }
});

test('os jogos do Muro só aparecem com ele por perto, no grupo ou chamado', () => {
  const base: EngineState = {
    world: createWorld(), inventory: [], tokens: 0,
    stats: { hp: 20, maxHp: 20, sanity: 100, stamina: 100, strength: 3, agility: 3, intelligence: 10, charisma: 3 },
  };
  const games = (s: EngineState) => visibleOptions(places['sala'], s).filter(v => v.option.minigame).length;
  assert.equal(games(base), 0);
  assert.equal(games(applyEffects(base, { joinParty: ['muro'] })), 2);
  assert.equal(games(applyEffects(base, { joinGuests: ['muro'] })), 2);
});

test('explorar nunca custa vida, sanidade ou fôlego, nem pede dado', () => {
  for (const place of Object.values(places)) {
    assert.ok(place.options.every(o => !o.check));
    for (const e of effectsOf(place as StoryNode)) assert.ok(e.removeItem?.includes('Baseado') || (e.hp ?? 0) >= 0 && (e.sanity ?? 0) >= 0 && (e.stamina ?? 0) >= 0);
  }
});

test('objetivos levam a algo, e quem vai embora estava na cena', () => {
  const written = new Set(sources.flatMap(n => effectsOf(n).flatMap(e => e.set ?? [])));
  for (const node of Object.values(nodes)) {
    for (const g of node.goals ?? []) {
      assert.ok(g.text && (g.set?.length || g.effects || g.nextId), `${node.id}:${g.id}`);
      assert.ok(!g.nextId || nodes[g.nextId], `${node.id}:${g.id}`);
    }
    for (const [npc, flag] of Object.entries(node.leavesOn ?? {})) {
      assert.ok(node.npcsPresentes.includes(npc) && written.has(flag), `${node.id}: ${npc}`);
    }
  }
});

test('o que há na república não cabe todo na mochila', () => {
  assert.ok(spaceUsed(homeItems) > BACKPACK_SLOTS);
});

test('o baseado é segredo: nada na tela aponta para ele, e só se acende ali com companhia', () => {
  const base: EngineState = {
    world: createWorld(), inventory: [], tokens: 0,
    stats: { hp: 20, maxHp: 20, sanity: 50, stamina: 50, strength: 3, agility: 3, intelligence: 10, charisma: 3 },
  };
  const ids = (s: EngineState) => visibleOptions(places['sala'], s).map(v => v.option.id);
  const pillow = visibleOptions(places['sala'], base).find(v => v.option.id === 'almofada')!.option;
  assert.ok(pillow.secret);

  const found = chooseOption(base, places['sala'], places['sala'].options.find(o => o.id === 'almofada')!).state;
  assert.deepEqual(found.inventory, ['Baseado']);
  assert.ok(!ids(found).includes('almofada') && !ids(found).includes('riso'));
  for (const join of [{ joinParty: ['muro'] }, { joinGuests: ['mecanica'] }]) {
    const s = applyEffects(found, join);
    assert.ok(ids(s).includes('riso'));
    const done = chooseOption(s, places['sala'], places['sala'].options.find(o => o.id === 'riso')!, 'perdeu').state;
    assert.deepEqual([done.inventory, done.stats.sanity, done.stats.stamina], [[], 62, 35]);
  }
});
