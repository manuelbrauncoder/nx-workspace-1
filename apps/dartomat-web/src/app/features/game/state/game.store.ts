import { computed, inject, Service, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { GamesRepository } from '@api/games/games.repository';
import { toFailure } from '@core/failure/to-failure';
import { AsyncState, asyncState, failed, idle, loading, success } from '@core/state/async-state';
import { firstValueFrom, Observable } from 'rxjs';
import { DartThrow, Game, Player } from '../model/game';

export interface Standing extends Player {
  rank: number;
  isWinner: boolean;
}

/** The game on `/game/:id`. Provided in the feature routes, so it lives as long as the feature. */
@Service({ autoProvided: false })
export class GameStore {
  private readonly _gamesRepository = inject(GamesRepository);

  private readonly _id = signal<string | undefined>(undefined);
  private readonly _game = rxResource({
    params: () => this._id(),
    stream: ({ params: id }) => this._gamesRepository.getById(id),
  });
  // Darts follow each other, so one write at a time is enough.
  private readonly _mutationState = signal<AsyncState>(idle());

  // `value()` of a failed resource throws, so every read checks `hasValue()` first.
  readonly game = computed(() => (this._game.hasValue() ? this._game.value() : undefined));
  readonly gameState = asyncState(this._game);
  /** The API does not know the game, or the id in the link is not one at all. */
  readonly isNotFound = computed(() => {
    const kind = this.gameState().failure?.kind;
    return kind === 'not-found' || kind === 'bad-request';
  });

  /** State of the most recent dart, undo or change. */
  readonly mutationState = this._mutationState.asReadonly();
  /** A write is on its way; further taps wait for it. */
  readonly isBusy = computed(() => this._mutationState().loadingState === 'loading');

  readonly isFinished = computed(() => this.game()?.status === 'finished');
  readonly currentPlayer = computed(() => {
    const game = this.game();
    return game?.players[game.currentPlayerIdx];
  });
  readonly winner = computed(() => {
    const game = this.game();
    return game?.winnerIdx != null ? game.players[game.winnerIdx] : undefined;
  });
  /** Lowest score first; ties keep the throwing order. */
  readonly standings = computed<Standing[]>(() => {
    const game = this.game();
    if (!game) {
      return [];
    }
    return game.players
      .map((player, idx) => ({ player, idx }))
      .sort((a, b) => a.player.score - b.player.score || a.idx - b.idx)
      .map(({ player, idx }, i) => ({ ...player, rank: i + 1, isWinner: idx === game.winnerIdx }));
  });

  select(id: string): void {
    this._id.set(id);
    this._mutationState.set(idle());
  }

  reload(): void {
    this._game.reload();
  }

  throwDart(dart: DartThrow): Promise<Game | undefined> {
    return this._write((id) => this._gamesRepository.throwDart(id, dart));
  }

  undo(): Promise<Game | undefined> {
    return this._write((id) => this._gamesRepository.undo(id));
  }

  /** Same players, every score back to the start. Also after the game is won. */
  restart(): Promise<Game | undefined> {
    return this._write((id) => this._gamesRepository.restart(id));
  }

  setDoubleOut(doubleOut: boolean): Promise<Game | undefined> {
    return this._write((id) => this._gamesRepository.setDoubleOut(id, doubleOut));
  }

  /** Every answer carries the whole game, it replaces the loaded one. */
  private async _write(operation: (id: string) => Observable<Game>): Promise<Game | undefined> {
    const id = this._id();
    if (!id || this.isBusy()) {
      return undefined;
    }

    this._mutationState.set(loading());
    try {
      const game = await firstValueFrom(operation(id));
      this._game.set(game);
      this._mutationState.set(success());
      return game;
    } catch (error) {
      this._mutationState.set(failed(toFailure(error)));
      return undefined;
    }
  }
}
