import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isBetaPassword, needsBetaPassword } from './beta-gate';

test('beta: só a passagem do fim do capítulo 1 para o 2 pede senha', () => {
  assert.equal(needsBetaPassword('cap2_start', 'cap2_caixa'), true);
  assert.equal(needsBetaPassword('cap2_start', '__menu__'), false);
  assert.equal(needsBetaPassword('cap2_start', '__resumo__'), false);
  assert.equal(needsBetaPassword('cap2_caixa', 'cap2_casa'), false);
});

test('beta: a senha é nada, sem ligar para maiúscula ou espaço', () => {
  assert.equal(isBetaPassword('nada'), true);
  assert.equal(isBetaPassword('  NADA '), true);
  assert.equal(isBetaPassword(''), false);
  assert.equal(isBetaPassword('nada2'), false);
});
