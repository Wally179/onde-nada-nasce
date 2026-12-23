import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { StoryNode } from '../types/game';
import type { RollTier } from './dice';
import { BACK_TO_CHASE, eventPool, nextScene } from './chase-events';
import { EngineState, chooseOption, createWorld, enterNode, resolveDescription, visibleOptions } from './story-engine';

const nodes = JSON.parse(readFileSync(join(process.cwd(), 'src/app/data/storyData.json'), 'utf-8')).nodes as Record<string, StoryNode>;
const events = Object.values(nodes).filter(n => n.event);
const TARGETS = ['cap1_fuga_mochila', 'cap1_fuga_nome', 'cap1_fuga_porta'];
const PARTIES = [[], ['muro'], ['mecanica'], ['muro', 'mecanica']];
const TIERS: RollTier[] = ['sucesso', 'preco', 'falha', 'apagado'];

function running(party: string[] = [], inventory: string[] = ['Carta da Tia Maria', 'Canivete suíço']): EngineState {
  const state: EngineState = {
    world: { ...createWorld(), party }, inventory, tokens: 3,
    stats: { hp: 20, maxHp: 20, sanity: 100, stamina: 100, strength: 3, agility: 3, intelligence: 4, charisma: 3 },
  };
  return enterNode(state, nodes['cap1_a_descida']);
}

const onEvent = (state: EngineState, id: string, target = TARGETS[0]): EngineState =>
  ({ ...state, world: { ...state.world, chase: { ...state.world.chase!, returnTo: target, events: [id] } } });

test('são 12 imprevistos, e quem está sozinho tem 10', () => {
  assert.equal(events.length, 12);
  assert.equal(eventPool(running(['muro', 'mecanica']), nodes).length, 12);
  assert.equal(eventPool(running(), nodes).length, 10);
});

test('o imprevisto entra na frente da cena e depois devolve o jogador a ela', () => {
  const first = nextScene(running(), TARGETS[0], nodes, () => 0);
  assert.ok(nodes[first.nodeId].event);
  assert.equal(first.state.world.chase?.returnTo, TARGETS[0]);
  const back = nextScene(first.state, BACK_TO_CHASE, nodes, () => 0);
  assert.equal(back.nodeId, TARGETS[0]);
  const second = nextScene(back.state, TARGETS[1], nodes, () => 0);
  assert.ok(nodes[second.nodeId].event);
  assert.notEqual(second.nodeId, first.nodeId);
});

test('não há imprevisto fora da fuga, no começo dela, nem ao entrar na casa', () => {
  const calm = { ...running(), world: createWorld() };
  assert.equal(nextScene(calm, TARGETS[0], nodes, () => 0).nodeId, TARGETS[0]);
  for (const id of ['cap1_a_descida', 'cap1_casa_da_tocha', 'death']) assert.equal(nextScene(running(), id, nodes, () => 0).nodeId, id);
});

test('ninguém cai sem estar no grupo', () => {
  const ids = (party: string[]) => eventPool(running(party), nodes).map(n => n.id);
  assert.ok(!ids([]).some(id => /queda_/.test(id)));
  assert.ok(ids(['muro']).includes('cap1_fuga_queda_muro') && !ids(['muro']).includes('cap1_fuga_queda_mecanica'));
});

test('em qualquer grupo, todo imprevisto tem de 2 a 4 botões, narra algo e volta para a fuga', () => {
  for (const party of PARTIES) {
    for (const inventory of [[], ['Canivete suíço']]) {
      const start = running(party, inventory);
      for (const event of [...eventPool(start, nodes), nodes['cap1_fuga_peso_aberta']]) {
        const state = onEvent(start, event.id);
        const options = visibleOptions(event, state).filter(v => !v.locked).map(v => v.option);
        assert.ok(options.length >= 2 && options.length <= 4, `${event.id} [${party}]: ${options.length}`);
        for (const option of options) {
          for (const tier of option.check ? TIERS : [undefined]) {
            const r = chooseOption(state, event, option, tier);
            assert.ok(r.log.length, `${event.id}:${option.id}`);
            const next = nextScene(r.state, r.nextId!, nodes, () => 0).nodeId;
            assert.ok(next === TARGETS[0] || next === 'cap1_fuga_peso_aberta', `${event.id}:${option.id} -> ${next}`);
          }
        }
      }
    }
  }
});

test('abrir a mochila nunca mostra nada, e ignorar deixa a dúvida até a casa', () => {
  const inside = nodes['cap1_fuga_peso_aberta'];
  const bag = running();
  const opened = chooseOption(onEvent(bag, 'cap1_fuga_peso'), inside, inside.options[0]);
  assert.match(opened.log[0], /Nada\./);
  assert.deepEqual(opened.state.inventory, bag.inventory);

  const doubt = nodes['cap1_fuga_peso'];
  const ignored = chooseOption(onEvent(bag, doubt.id), doubt, doubt.options[1]).state;
  const house = nodes['cap1_casa_da_tocha'];
  assert.match(resolveDescription(house, ignored), /A mochila está encostada/);
  assert.ok(visibleOptions(house, ignored).some(v => v.option.id === 'B'));
  assert.ok(!visibleOptions(house, opened.state).some(v => v.option.id === 'B'));
});

test('o som volta quando o imprevisto do silêncio acaba', () => {
  const silence = nodes['cap1_fuga_som'];
  const { log } = chooseOption(onEvent(running(), silence.id), silence, silence.options.find(o => o.id === 'D')!);
  assert.match(log[log.length - 1], /O som volta/);
});

test('o toque do Nada não faz esquecer os imprevistos já vistos', () => {
  const state = onEvent(running(), 'cap1_fuga_voz');
  const voice = nodes['cap1_fuga_voz'];
  const { world } = chooseOption(state, voice, voice.options.find(o => o.text === 'Responder.')!).state;
  assert.equal(world.chase?.distance, 1);
  assert.deepEqual(world.chase?.events, ['cap1_fuga_voz']);
  assert.equal(world.chase?.returnTo, TARGETS[0]);
});
