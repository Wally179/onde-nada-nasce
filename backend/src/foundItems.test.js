const { test } = require('node:test');
const assert = require('node:assert/strict');
const { NOTHING_TEXT, enforceFoundItems, listedName, resolveFound, stillClaims } = require('./foundItems');

const listed = ['Moeda de 1 Real (esquecida debaixo da cama)', 'Canivete suíço (no fundo da gaveta da mesa)'].map(listedName);
const rules = { listed, owned: ['Carta da Tia Maria', '300 Cruzeiros Reais'], improvise: true, keys: true };
const never = async () => { throw new Error('não devia chamar a IA'); };

test('o que está escrito na cena entra, com o nome da lista', () => {
  assert.equal(resolveFound('Canivete suíço', rules).item, 'Canivete suíço');
  assert.equal(resolveFound('canivete', rules).item, 'Canivete suíço');
  assert.equal(resolveFound('Moeda brilhante de 1 Real', rules).item, 'Moeda de 1 Real');
});

test('chave e coisas com cara de pista são barradas', () => {
  for (const name of ['Chave de latão', 'Chave da lata de biscoito', 'Mapa rasgado', 'Bilhete dobrado', 'Moeda antiga com um símbolo', 'Faca de pão', 'Fita K7', 'Pedra lisa', 'Balas de revólver', 'Isqueiro']) {
    assert.deepEqual(resolveFound(name, rules), { item: null, info: null, blocked: name });
  }
});

test('dinheiro da época e consumíveis passam mesmo fora da lista, menos na fuga', () => {
  for (const name of ['Nota de 50 cruzeiros', 'Moedas de cruzeiro real', 'Pacote de bolacha', 'Caixa de fósforos', 'Maço de cigarros', 'Balas de hortelã', 'Garrafa de água']) {
    assert.equal(resolveFound(name, rules).item, name);
    assert.equal(resolveFound(name, { ...rules, improvise: false }).blocked, name);
  }
  assert.equal(resolveFound('Nota de 10 reais', rules).blocked, 'Nota de 10 reais');
  assert.equal(resolveFound('Pacote de bolacha', { ...rules, foundHere: ['Pacote de bolacha'] }).item, null);
});

test('o que já é do jogador não entra de novo nem é barrado', () => {
  assert.deepEqual(resolveFound('Carta da Tia Maria', rules), { item: null, info: null, blocked: null });
});

test('dizer que não há chave pode; dizer que achou, não', () => {
  assert.equal(stillClaims('Não há chave nenhuma entre os livros.', 'Chave de latão'), false);
  assert.equal(stillClaims('Você procura. Uma chave cai no chão.', 'Chave de latão'), true);
  assert.equal(stillClaims('Sem pensar, você guarda a chave.', 'Chave de latão'), true);
  assert.equal(stillClaims('Há um mapa no fundo.', 'Pequeno mapa'), true);
});

test('item barrado sai da mochila, da narração e das lembranças', async () => {
  const r = { a: { narrative: 'Entre os livros há uma chave.', itemFound: 'Chave de latão', npcFacts: { muro: ['Viu a chave.', 'Riu da poeira.'] }, staminaCost: 2 } };
  const { a } = await enforceFoundItems(r, rules, { action: 'procurar nos livros', generate: async () => '{"a":"Entre os livros, só poeira."}' });
  assert.deepEqual(a, { narrative: 'Entre os livros, só poeira.', itemFound: null, itemInfo: null, itemUsed: null, npcFacts: { muro: ['Riu da poeira.'] }, staminaCost: 2 });
  assert.equal(r.a.itemFound, 'Chave de latão');
});

test('se a correção falha ou insiste no item, vale o texto de reserva', async () => {
  const r = { a: { narrative: 'Há uma chave.', itemFound: 'Chave de latão', npcFacts: {} } };
  for (const generate of [async () => 'nada', never, async () => '{"a":"Você guarda a chave."}']) {
    assert.equal((await enforceFoundItems(r, rules, { action: 'x', generate })).a.narrative, NOTHING_TEXT);
  }
});

test('narração que pega algo sem dizer o item é conferida; as outras não custam uma chamada', async () => {
  const claims = { a: { narrative: 'Você encontra uma chave e guarda no bolso.', itemFound: null } };
  const fixed = await enforceFoundItems(claims, rules, { action: 'x', generate: async () => '{"a":"Você não encontra nada."}' });
  assert.equal(fixed.a.narrative, 'Você não encontra nada.');
  const plain = { a: { narrative: 'Você olha pela janela.', itemFound: null }, b: { narrative: 'Você acha o canivete.', itemFound: 'Canivete suíço' } };
  const same = await enforceFoundItems(plain, rules, { action: 'x', generate: never });
  assert.deepEqual([same.a.narrative, same.b.itemFound], ['Você olha pela janela.', 'Canivete suíço']);
});

test('chave que abre algo ali mesmo passa; sem destino, sem dizer qual ou para longe, não', () => {
  const key = (name, opens, narrative, extra = {}) => resolveFound(name, { ...rules, ...extra }, { info: { kind: 'chave', opens }, narrative });
  assert.equal(key('Chaves da dispensa', 'dispensa', 'Algo frio entre as almofadas.').info.opens, 'dispensa');
  assert.equal(key('Chave pequena', 'armário da cozinha', 'É a chave do armário.').item, 'Chave pequena');
  assert.equal(key('Chave de latão', 'gaveta', 'Uma chave cai do livro.').item, null);
  assert.equal(key('Chave de latão', null, 'Uma chave cai do livro.').item, null);
  assert.equal(key('Chave de latão', 'casa da Tia Maria', 'A chave da casa da Tia Maria.').item, null);
  assert.equal(key('Chaves da dispensa', 'dispensa', '', { keys: false }).item, null);
});

test('consumível fora do vocabulário passa se tiver efeito conhecido; objeto com cara de pista, não', () => {
  const info = { kind: 'consumivel', effect: 'sanidade', description: 'Doce.', useText: 'Bom.', stamina: 999 };
  assert.deepEqual(resolveFound('Goiabada cascão', rules, { info }).info, { kind: 'consumivel', effect: 'sanidade', description: 'Doce.', useText: 'Bom.' });
  assert.equal(resolveFound('Queijo coalho', rules, { info: { ...info, effect: 'forca' } }).item, null);
  assert.equal(resolveFound('Amuleto', rules, { info }).item, null);
});

test('item usado precisa estar com o jogador, ou ter sido achado agora', async () => {
  const use = itemUsed => ({ a: { narrative: 'Você come.', itemFound: null, itemUsed, itemLost: itemUsed } });
  const own = { ...rules, owned: ['Pão embrulhado num guardanapo'] };
  const { a } = await enforceFoundItems(use('pão'), own, { action: 'x', generate: never });
  assert.equal(a.itemUsed, 'Pão embrulhado num guardanapo');
  const now = await enforceFoundItems({ a: { narrative: 'Acha e come.', itemFound: 'Maçã', itemUsed: 'maçã' } }, own, { action: 'x', generate: never });
  assert.equal(now.a.itemUsed, 'Maçã');
  assert.equal((await enforceFoundItems(use('bolo'), own, { action: 'x', generate: never })).a.itemUsed, null);
});

test('ferramenta não vira comida, remédio sem efeito declarado vale, e café não é bala de café', () => {
  const info = { kind: 'consumivel', effect: 'folego' };
  assert.equal(resolveFound('Martelo', rules, { info }).item, null);
  assert.equal(resolveFound('Mertiolate', rules).item, 'Mertiolate');
  assert.equal(resolveFound('Goiabada', rules).item, 'Goiabada');
  assert.equal(resolveFound('Café', { ...rules, listed: ['Balas de café'] }).item, 'Café');
});

test('chave de um lugar vale quando a cena é nele', () => {
  const at = location => resolveFound('Chave pequena', { ...rules, location }, { info: { opens: 'armário do posto' }, narrative: 'Do armário.' }).item;
  assert.equal(at('Posto de Gasolina - Fronteira'), 'Chave pequena');
  assert.equal(at('Sala da República'), null);
});
