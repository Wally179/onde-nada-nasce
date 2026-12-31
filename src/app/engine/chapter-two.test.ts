/** Joga o capítulo 2 muitas vezes ao acaso: nunca trava, e todo final é alcançável. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { StoryNode, StoryOption } from '../types/game';
import { MAX_BUTTON_OPTIONS, EngineState, Verdict, applyEffects, buttonOptions, chooseOption, createWorld, enterNode, resolveDescription, resolveSetting, visibleOptions } from './story-engine';

const raw = JSON.parse(readFileSync(join(process.cwd(), 'src/app/data/storyData.json'), 'utf-8'));
const nodes = raw.nodes as Record<string, StoryNode>;
const places = raw.places as Record<string, Pick<StoryNode, 'id' | 'options'>>;

test('em 2000 partidas sorteadas, o capítulo 2 sempre termina e passa por todas as cenas', () => {
  const seen = new Set<string>();
  let seed = 7;
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const pick = <T>(list: T[]) => list[Math.floor(random() * list.length)];
  const verdict = (o: StoryOption): Verdict | undefined =>
    o.check || o.minigame ? pick(Object.keys((o.check ?? o.minigame)!.results) as Verdict[]) : undefined;

  for (let game = 0; game < 2000; game++) {
    let state: EngineState = {
      world: createWorld(), inventory: [], tokens: 0,
      stats: { hp: 20, maxHp: 20, sanity: 100, stamina: 100, strength: 3, agility: 3, intelligence: 4, charisma: 3 },
    };
    state = applyEffects(state, { party: pick([[], ['muro'], ['mecanica'], ['muro', 'mecanica']]), set: pick([[], ['muro_morreu'], ['mecanica_morreu'], ['muro_morreu', 'perdeu_mecanica']]) });
    state = applyEffects(state, { leaveParty: ['muro', 'mecanica'].filter(id => state.world.flags[`${id}_morreu`] || state.world.flags[`perdeu_${id}`]), addItem: pick([[], ['Canivete suíço']]) });
    const brother = random() < 0.2;
    if (brother) state = enterNode(state, nodes['cap1_delegacia']);
    let id = 'cap2_caixa';
    state = enterNode(state, nodes[id]);
    const path = [id];
    for (let step = 0; id !== '__menu__'; step++) {
      assert.ok(step < 200, path.join(' > '));
      const node = nodes[id];
      seen.add(id);
      assert.ok(resolveDescription(node, state).trim(), id);
      const place = node.explore ? places[node.explore] : undefined;
      if (place && random() < 0.6) {
        const points = visibleOptions(place, state);
        if (points.length) {
          state = chooseOption(state, place, pick(points).option).state;
          continue;
        }
      }
      assert.ok(buttonOptions(node, state).length <= MAX_BUTTON_OPTIONS, `botões demais em ${id}`);
      assert.ok(buttonOptions(node, state).length, `beco sem saída em ${id}: ${path.join(' > ')}`);
      const option = pick(visibleOptions(node, state).filter(v => !v.locked)).option;
      if (option.nextId === '__conclusao__' || option.nextId === '__resumo__') continue;
      const result = chooseOption(state, node, option, verdict(option));
      state = result.state;
      assert.notEqual(result.nextId, 'death', path.join(' > '));
      if (result.nextId) {
        id = result.nextId;
        path.push(id);
        if (id !== '__menu__') state = enterNode(state, nodes[id]);
      }
    }
    if (brother) assert.ok(!path.includes('cap2_irmao'), 'quem já é o irmão não tem outro para assumir');
  }
  const never = Object.keys(nodes).filter(id => id.startsWith('cap2_') && id !== 'cap2_start' && !seen.has(id));
  assert.deepEqual(never, []);
});

test('ligar para o irmão gasta uma ficha, e sem ficha a ligação acontece do mesmo jeito', () => {
  const node = nodes['cap2_orelhao'];
  const call = node.options.find(o => o.id === 'A')!;
  for (const [antes, depois] of [[3, 2], [0, 0]]) {
    const state: EngineState = {
      world: createWorld(), inventory: [], tokens: antes,
      stats: { hp: 20, maxHp: 20, sanity: 100, stamina: 100, strength: 3, agility: 3, intelligence: 4, charisma: 3 },
    };
    assert.ok(visibleOptions(node, state).some(v => v.option === call));
    const result = chooseOption(state, node, call);
    assert.equal(result.state.tokens, depois);
    assert.equal(result.state.world.flags['cap2_recado'], true);
  }
});

test('depois da notícia vem a homenagem aos campeões, e só então o menu', () => {
  assert.equal(nodes['cap2_noticia'].options[0].nextId, 'cap2_homenagem');
  assert.match(nodes['cap2_homenagem'].baseDescription, /Para os 22 de 1994, que vão trazer a taça\. Vai, Brasil!/);
  assert.equal(nodes['cap2_homenagem'].options[0].nextId, '__menu__');
});

const fresh = (party: string[] = []): EngineState => applyEffects({
  world: createWorld(), inventory: [], tokens: 0,
  stats: { hp: 20, maxHp: 20, sanity: 100, stamina: 100, strength: 3, agility: 3, intelligence: 4, charisma: 3 },
}, { party });

test('deixar escapar a tia Maria ou a caixa faz o amigo esperar na sede, sem saída escondida', () => {
  for (const id of ['D', 'E']) {
    const talk = nodes['cap2_conversa2'];
    const slip = talk.options.find(o => o.id === id)!;
    const state = chooseOption(fresh(), talk, slip).state;
    assert.equal(state.world.flags['cap2_suspeita'], true);
    assert.deepEqual(buttonOptions(nodes['cap2_saida'], state).map(v => v.option.nextId ?? 'dado'), ['cap2_luta']);
    assert.match(resolveDescription(nodes['cap2_saida'], state), /Esperei você/);
    assert.match(resolveDescription(nodes['cap2_luta'], state), /se levanta\. Sorri\. Encosta a porta\./);
  }
  const calm = fresh();
  assert.deepEqual(buttonOptions(nodes['cap2_saida'], calm).map(v => v.option.id), ['A']);
  assert.doesNotMatch(resolveDescription(nodes['cap2_saida'], calm), /Esperei você/);
});

test('o irmão encontra quem ficou de fora, com fala para cada caso', () => {
  const text = (party: string[], flags: string[] = []) =>
    resolveDescription(nodes['cap2_irmao'], applyEffects(fresh(party), { set: flags }));
  assert.match(text(['muro', 'mecanica']), /Os dois estão esperando/);
  assert.match(text(['muro']), /Ele me deixou de fora/);
  assert.match(text(['mecanica']), /Ele não quis me levar/);
  assert.doesNotMatch(text(['muro'], ['cap2_mecanica_capturada']), /deixou de fora/);
  assert.doesNotMatch(text(['muro', 'mecanica']), /Ele me deixou|não quis me levar/);
});

test('sozinho no ônibus só há a cruzada, e largar no meio não diz que você terminou', () => {
  const bus = nodes['cap2_onibus'];
  assert.deepEqual(buttonOptions(bus, fresh()).map(v => v.option.id), ['D']);
  const option = bus.options.find(o => o.id === 'D')!;
  const done = chooseOption(fresh(), bus, option, 'venceu');
  assert.match(done.log.join(' '), /N, A, D, A/);
  assert.equal(done.state.world.flags['cap2_stop'], true);
  const quit = chooseOption(fresh(), bus, option, 'pulou');
  assert.doesNotMatch(quit.log.join(' '), /N, A, D, A/);
  assert.equal(quit.nextId, 'cap2_arquivo');
});

const find = (id: string, option: string) => nodes[id].options.find(o => o.id === option)!;

test('ninguém fica sem o que a história precisa: bilhete, envelope e guardanapo chegam por qualquer caminho', () => {
  const rush = chooseOption(fresh(), nodes['cap2_amanhecer'], find('cap2_amanhecer', 'A'));
  assert.ok(rush.state.inventory.includes('Bilhete dos dois dias') && /caiu? um bilhete/.test(rush.log.join(' ')));
  const calm = chooseOption(fresh(), nodes['cap2_amanhecer'], find('cap2_amanhecer', 'B')).state;
  assert.doesNotMatch(chooseOption(calm, nodes['cap2_amanhecer'], find('cap2_amanhecer', 'A')).log.join(' '), /bilhete/);
  const late = chooseOption(fresh(), nodes['cap2_arquivo'], find('cap2_arquivo', 'A'));
  assert.ok(late.state.inventory.includes('Envelope da Aparecida'));
  for (const o of nodes['cap2_conversa2'].options) {
    assert.ok(chooseOption(fresh(), nodes['cap2_conversa2'], o).state.inventory.includes('Guardanapo com o endereço'), o.id);
  }
});

test('a rua do sobrado só aparece pela amizade, e as páginas são pedidas já na varanda', () => {
  assert.match(nodes['cap2_caixa'].baseDescription, /Ache as páginas/);
  for (const id of ['cap2_arquivo', 'cap2_cultistas', 'cap2_tarde']) {
    assert.doesNotMatch(JSON.stringify(nodes[id]), /endereço (no|do|de um sobrado no) Rio/, id);
  }
  assert.match(nodes['cap2_cultistas'].baseDescription, /Nunca descobri a rua/);
});

test('o fim responde ao que o jogador trouxe do sobrado', () => {
  const end = (s: EngineState) => resolveDescription(nodes['cap2_noticia'], s);
  const withPages = applyEffects(fresh(), { addItem: ['Páginas arrancadas'] });
  assert.match(end(withPages), /quem cantou/);
  assert.match(end(applyEffects(withPages, { set: ['cap2_leu_as_paginas'] })), /quem cantou/);
  assert.match(end(fresh()), /continuam naquela casa/);
  assert.equal(end(withPages).match(/O bar inteiro canta/g)?.length, 1);
});

test('querer abrir ou largar a caixa custa sanidade, e ela continua com você', () => {
  for (const [id, option] of [['cap2_caixa', 'T'], ['cap2_carroca', 'L'], ['cap2_rio', 'T']]) {
    const after = chooseOption(fresh(), nodes[id], find(id, option));
    assert.ok(after.state.stats.sanity < 100, id);
    assert.equal(after.nextId, null, id);
  }
});

test('o que se descobre na calma muda a parte tensa', () => {
  const lines = (id: string, flags: string[], party: string[] = []) => buttonOptions(nodes[id], applyEffects(fresh(party), { set: flags })).map(v => v.option.id);
  assert.ok(!lines('cap2_conversa', []).includes('S') && lines('cap2_conversa', ['cap2_sabe_a_frase']).includes('S'));
  assert.deepEqual(lines('cap2_entrada', ['cap2_confiam'], ['muro', 'mecanica']), ['T']);
  assert.ok(!lines('cap2_luta', []).includes('C') && lines('cap2_luta', ['cap2_leu_as_fichas']).includes('C'));
});

test('a figurinha acalma o senhor, sai da mochila e volta na notícia', () => {
  const place = nodes['cap2_invasao'];
  const give = find('cap2_invasao', 'G');
  assert.ok(!visibleOptions(place, fresh()).some(v => v.option === give));
  const { state } = chooseOption(applyEffects(fresh(), { addItem: ['Figurinha do Romário'] }), place, give);
  assert.ok(!state.inventory.includes('Figurinha do Romário'));
  assert.match(resolveDescription(nodes['cap2_noticia'], state), /figurinha amassada/);
  assert.doesNotMatch(resolveDescription(nodes['cap2_noticia'], fresh()), /figurinha/);
});

test('em casa, só vem quem ainda pode vir, um só por botão, e o Caçula não encontra ninguém', () => {
  const home = nodes['cap2_republica'];
  const ids = (s: EngineState) => buttonOptions(home, s).map(v => v.option.id);
  assert.ok(ids(fresh()).includes('U') && ids(fresh()).includes('E'));
  assert.deepEqual(ids(applyEffects(fresh(), { set: ['muro_morreu'] })).filter(i => i === 'U' || i === 'E'), ['E']);
  const joined = chooseOption(fresh(), home, find('cap2_republica', 'U')).state;
  assert.deepEqual(joined.world.party, ['muro']);
  assert.ok(!ids(joined).includes('E'));
  const brother = enterNode(fresh(), nodes['cap1_delegacia']);
  assert.ok(!ids(brother).includes('U') && !ids(brother).includes('E'));
  assert.doesNotMatch(resolveDescription(home, brother), /MURO|MECÂNICA/);
  for (const flags of [[], ['muro_morreu'], ['perdeu_mecanica'], ['muro_morreu', 'mecanica_morreu']]) {
    const text = resolveDescription(home, applyEffects(fresh(), { set: flags }));
    assert.equal(/MURO:/.test(text), flags.includes('perdeu_mecanica'), flags.join());
    assert.equal(/MECÂNICA:/.test(text), !flags.includes('perdeu_mecanica') && !flags.includes('mecanica_morreu'), flags.join());
  }
});

test('o menino do bafo chama os nomes do álbum brasileiro', () => {
  const text = nodes['cap2_padaria'].baseDescription;
  for (const name of ['Taffarel', 'Zetti', 'Romário', 'Evair', 'Palhinha']) assert.ok(text.includes(name), name);
  assert.match(text, /Tão com o pai dele\./);
});

test('nenhum botão entrega: escapar só acontece escrevendo, e a cena avisa para não falar demais', () => {
  const talk = nodes['cap2_conversa2'];
  assert.equal(talk.allowFourthOption, true);
  assert.match(talk.baseDescription, /Evite falar demais/);
  assert.deepEqual(buttonOptions(talk, fresh()).map(v => v.option.id), ['A', 'B', 'C']);
  assert.ok(talk.options.filter(o => o.id === 'D' || o.id === 'E').every(o => o.secret));
});

test('caixa enterrada no quintal: o irmão a acha no quintal, sem armário nem Central', () => {
  const node = nodes['cap2_irmao'];
  const cases: [string[], string[]][] = [
    [['muro', 'mecanica'], []], [['muro'], []], [['mecanica'], []], [[], []],
    [['muro'], ['cap2_mecanica_capturada']], [['mecanica'], ['cap2_muro_capturado']],
  ];
  for (const [party, flags] of cases) {
    const state = applyEffects(fresh(party), { set: ['cap2_no_quintal', ...flags] });
    const text = resolveDescription(node, state);
    const place = resolveSetting(node, state);
    assert.doesNotMatch(text + place.location, /armário|Central/, party.join());
    assert.match(text, /debaixo do tanque/);
    assert.equal(place.image, 'pensao-quintal.webp');
    if (party.includes('muro')) assert.match(text, /O Muro|MURO/);
    if (party.includes('mecanica')) assert.match(text, /Mecânica|MECÂNICA/);
  }
  const locker = applyEffects(fresh(['muro', 'mecanica']), { set: ['cap2_no_armario'] });
  assert.match(resolveDescription(node, locker), /ao lado do armário/);
});
