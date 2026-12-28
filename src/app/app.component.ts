import { Component, computed, inject, signal, OnInit, HostListener, effect, untracked } from '@angular/core';
import { AmbiencePlayerComponent } from './components/audio/ambience-player.component';
import { SfxService } from './services/sfx.service';
import { GameService } from './services/game.service';
import { AuthService } from './services/auth.service';
import { MemorySyncService } from './services/memory-sync.service';
import { AutosaveService } from './services/autosave.service';
import { getNode } from './data/story';
import { LoginScreenComponent } from './components/screens/login-screen.component';
import { MenuScreenComponent } from './components/screens/menu-screen.component';
import { CharacterCreationScreenComponent } from './components/screens/character-creation-screen.component';
import { GameScreenComponent } from './components/screens/game-screen.component';
import { DeathScreenComponent } from './components/screens/death-screen.component';
import { CutsceneEngineComponent } from './components/cutscene/cutscene-engine.component';
import { buildIntroCutscene } from './data/cutscenes/intro';
import { GameState } from './types/game';

type ScreenState = 'login' | 'menu' | 'character-creation' | 'intro' | 'game' | 'death';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [
    LoginScreenComponent,
    MenuScreenComponent,
    CharacterCreationScreenComponent,
    GameScreenComponent,
    DeathScreenComponent,
    CutsceneEngineComponent,
    AmbiencePlayerComponent
  ],
  template: `
    <app-ambience-player [src]="appAmbience()" />
    @if (isInitializing()) {
      <div class="w-full h-full flex items-center justify-center bg-[#0d0f0c] text-terminal-green font-mono crt-flicker">
        Inicializando Sistema...
      </div>
    } @else if (auth.isLoading() && currentScreen() !== 'login') {
      <div class="w-full h-full flex items-center justify-center bg-[#0d0f0c] text-terminal-green font-mono crt-flicker">
        Sincronizando com o terminal central...
      </div>
    } @else {
      @switch (currentScreen()) {
        @case ('login') {
          <app-login-screen class="block w-full h-full" (loginSuccess)="handleLoginSuccess()" />
        }
        @case ('menu') {
          <app-menu-screen
            class="block w-full h-full"
            [saveSummary]="savedGame()?.saveSummary ?? null"
            [hasSave]="!!savedGame()"
            [progressPlace]="progressPlace()"
            (resumeClick)="handleResume()"
            (continueClick)="handleContinue()"
            (newGameClick)="handleNewGame()"
          />
        }
        @case ('character-creation') {
          <app-character-creation-screen class="block w-full h-full" (characterCreated)="handleCharacterCreationComplete()" />
        }
        @case ('intro') {
          <app-cutscene-engine
            class="block w-full h-full"
            [cutscene]="introCutscene()"
            (cutsceneComplete)="handleCutsceneComplete()"
          />
        }
        @case ('game') {
          <app-game-screen class="block w-full h-full" (returnToMenu)="localScreen.set('menu')" />
        }
        @case ('death') {
          <app-death-screen class="block w-full h-full" (returnToMenu)="localScreen.set('menu')" />
        }
      }
    }
  `,
})
export class AppComponent implements OnInit {
  readonly game = inject(GameService);
  readonly auth = inject(AuthService);
  private readonly memorySync = inject(MemorySyncService);
  private readonly autosave = inject(AutosaveService);
  /** Onde parou a partida guardada neste navegador (null = não há). */
  readonly progressPlace = computed(() => {
    const progress = this.autosave.progress();
    return progress && (getNode(progress.currentNodeId)?.location ?? null);
  });
  /** Abertura com o texto do personagem criado (nome, herdeiro/herdeira/herdeire...). */
  readonly introCutscene = computed(() => buildIntroCutscene(this.game.playerProfile()));
  /** Save do servidor, lido ao entrar no menu (null = não há save). */
  readonly savedGame = signal<GameState | null>(null);
  private readonly sfx = inject(SfxService);

  /** Lendo do servidor o que os personagens lembram: os outros botões do menu esperam. */
  private isContinuing = false;
  readonly isInitializing = signal(true);
  readonly localScreen = signal<ScreenState>('login');

  readonly currentScreen = computed<ScreenState>(() => {
    // Override por morte
    if (this.game.stats().hp <= 0 && this.game.currentNodeId() !== 'cap1_republica_start') {
      return 'death';
    }

    if (!this.auth.isAuthenticated() && this.localScreen() !== 'login') {
      return 'login';
    }
    if (this.auth.isAuthenticated() && this.localScreen() === 'login') {
      return 'menu';
    }
    
    return this.localScreen();
  });

  /** Trilha das telas fora do jogo (o jogo tem o próprio player por cena). */
  readonly appAmbience = computed<string | undefined>(() => {
    switch (this.currentScreen()) {
      case 'intro': return 'abertura.ogg';
      case 'game': return undefined;
      case 'death': return undefined; // a morte é silêncio
      default: return 'menu.ogg';
    }
  });

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent) {
    const el = event.target as HTMLElement | null;
    if (el?.closest('button, a, [role="button"]')) this.sfx.play('clique', 0.5);
  }

  constructor() {
    // Ao chegar no menu, lê o save para mostrar "Continuar" com o resumo
    effect(() => {
      if (this.currentScreen() !== 'menu') return;
      untracked(() => this.refreshSave());
    });
    // Morrer apaga o andamento: dali só se volta pelo Caçula ou pelo orelhão
    effect(() => {
      if (this.currentScreen() === 'death') untracked(() => this.autosave.clear());
    });
  }

  ngOnInit() {
    this.isInitializing.set(false);
  }

  private async refreshSave() {
    this.autosave.refresh();
    this.savedGame.set(await this.auth.loadGame());
  }

  handleLoginSuccess() {
    this.localScreen.set('menu');
  }

  handleResume() {
    const progress = this.autosave.progress();
    if (!progress || this.isContinuing) return;
    this.game.loadState(progress);
    this.localScreen.set('game');
  }

  async handleContinue() {
    if (this.isContinuing) return;
    const saved = this.savedGame();
    if (!saved) {
      this.handleNewGame();
      return;
    }
    if (this.progressPlace() && !confirm('Voltar ao orelhão? O que você fez depois de salvar será perdido.')) return;
    this.isContinuing = true;
    this.game.loadState({ ...saved, freeActionsLeft: undefined, diceSeed: undefined });
    // De outra partida, o servidor só guarda lembranças que este save não viveu
    if (this.autosave.isOtherGame()) await this.memorySync.clear();
    else await this.memorySync.pull();
    this.isContinuing = false;
    this.autosave.markOtherGame(false);
    if (!this.game.hasCreatedCharacter()) this.localScreen.set('character-creation');
    else if (!this.game.hasSeenIntroCutscene()) this.localScreen.set('intro');
    else this.localScreen.set('game');
  }

  handleNewGame() {
    if (this.isContinuing) return;
    // o save do servidor só é trocado quando o jogador salvar de novo no orelhão
    this.game.resetToInitialState();
    void this.memorySync.clear();
    this.autosave.markOtherGame(true);
    this.localScreen.set('character-creation');
  }

  handleCharacterCreationComplete() {
    if (!this.game.hasSeenIntroCutscene()) {
      this.localScreen.set('intro');
    } else {
      this.localScreen.set('game');
    }
  }

  handleCutsceneComplete() {
    this.game.setHasSeenIntroCutscene(true);
    this.localScreen.set('game');
  }
}
