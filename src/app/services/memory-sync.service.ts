import { Injectable, effect, inject } from '@angular/core';
import { GameService } from './game.service';
import { AuthService } from './auth.service';
import { NpcMemories, changedMemoryIds } from '../engine/npc-memory';

/** Espera um pouco antes de gravar, para juntar várias mudanças seguidas numa ida ao servidor. */
const PUSH_DELAY_MS = 800;

/**
 * Guarda a memória dos personagens no servidor a cada mudança, sem depender do orelhão:
 * o que foi dito ou feito na frente deles fica lembrado mesmo que o jogo não seja salvo.
 */
@Injectable({ providedIn: 'root' })
export class MemorySyncService {
  private readonly game = inject(GameService);
  private readonly auth = inject(AuthService);

  /** Conteúdo (JSON) de cada memória como está no servidor. */
  private synced: Record<string, string> = {};
  private suspended = false;
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    effect(() => {
      this.game.npcMemories();
      if (!this.suspended) this.schedulePush();
    });
  }

  /** Ao continuar um jogo: busca o que os personagens lembram e junta com o save. */
  async pull(): Promise<void> {
    if (!this.auth.token()) return;
    this.suspended = true;
    try {
      const remote = await this.auth.requestApi<NpcMemories>('GET', '/memories');
      this.game.mergeRemoteMemories(remote ?? {});
      this.synced = Object.fromEntries(Object.entries(remote ?? {}).map(([id]) => [id, JSON.stringify(this.game.npcMemories()[id])]));
    } catch (err) {
      console.error('[memória] Não foi possível carregar a memória dos personagens:', err);
    } finally {
      this.suspended = false;
      this.schedulePush();
    }
  }

  /** Jogo novo: ninguém lembra de nada. */
  async clear(): Promise<void> {
    this.synced = {};
    if (this.timer) clearTimeout(this.timer);
    if (!this.auth.token()) return;
    try {
      await this.auth.requestApi('DELETE', '/memories');
    } catch (err) {
      console.error('[memória] Não foi possível apagar a memória dos personagens:', err);
    }
  }

  private schedulePush(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.push(), PUSH_DELAY_MS);
  }

  private async push(): Promise<void> {
    this.timer = null;
    if (this.suspended || !this.auth.token()) return;
    const memories = this.game.npcMemories();
    const ids = changedMemoryIds(memories, this.synced);
    if (!ids.length) return;
    const payload = Object.fromEntries(ids.map(id => [id, memories[id]]));
    try {
      await this.auth.requestApi('PUT', '/memories', { memories: payload });
      for (const id of ids) this.synced[id] = JSON.stringify(payload[id]);
    } catch (err) {
      console.error('[memória] Falha ao guardar a memória dos personagens:', err);
    }
  }
}
