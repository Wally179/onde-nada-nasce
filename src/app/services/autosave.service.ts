import { Injectable, inject, signal } from '@angular/core';
import { GameState } from '../types/game';
import { AuthService } from './auth.service';
import { isGameOver } from '../engine/takeover';

const PROGRESS_KEY = 'andamento:';
const OTHER_GAME_KEY = 'outraPartida:';

/**
 * A partida em andamento, guardada só neste navegador: fechar a aba ou recarregar não perde o que foi feito.
 * O orelhão continua sendo o único save de verdade: morrer apaga o andamento.
 */
@Injectable({ providedIn: 'root' })
export class AutosaveService {
  private readonly auth = inject(AuthService);
  readonly progress = signal<GameState | null>(null);

  /** Lê o andamento deste usuário (ao chegar no menu). */
  refresh(): void {
    this.progress.set(this.read());
  }

  store(state: GameState): void {
    if (state.stats.hp <= 0 || isGameOver(state.currentNodeId)) this.clear();
    else this.write(PROGRESS_KEY, JSON.stringify(state));
  }

  clear(): void {
    this.write(PROGRESS_KEY, null);
    this.progress.set(null);
  }

  /** Começou outra partida: o que o servidor lembra dos personagens deixa de valer para o save do orelhão. */
  markOtherGame(other: boolean): void {
    this.write(OTHER_GAME_KEY, other ? '1' : null);
  }

  isOtherGame(): boolean {
    try {
      return localStorage.getItem(OTHER_GAME_KEY + this.user()) === '1';
    } catch {
      return false;
    }
  }

  private user(): string {
    return this.auth.username() ?? '';
  }

  private read(): GameState | null {
    try {
      const raw = localStorage.getItem(PROGRESS_KEY + this.user());
      const state = raw ? (JSON.parse(raw) as GameState) : null;
      return state?.currentNodeId && state.stats?.hp > 0 ? state : null;
    } catch (err) {
      console.warn('[andamento] Não foi possível ler a partida guardada:', err);
      return null;
    }
  }

  private write(key: string, value: string | null): void {
    try {
      if (value === null) localStorage.removeItem(key + this.user());
      else localStorage.setItem(key + this.user(), value);
    } catch (err) {
      console.warn('[andamento] Não foi possível guardar a partida:', err);
    }
  }
}
