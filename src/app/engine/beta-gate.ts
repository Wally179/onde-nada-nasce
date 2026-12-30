/** O capítulo 2 está em teste: a passagem do fim do 1 pede a senha de beta tester. Trava de cortesia, não é segurança. */
export const needsBetaPassword = (fromNodeId: string, nextId: string | undefined): boolean =>
  fromNodeId === 'cap2_start' && !!nextId?.startsWith('cap2_') && nextId !== 'cap2_start';

export const isBetaPassword = (typed: string): boolean => typed.trim().toLowerCase() === 'nada';
