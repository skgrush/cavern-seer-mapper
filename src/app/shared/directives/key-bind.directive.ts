import { Directive, effect, inject, Injectable, input, untracked } from '@angular/core';
import { KeyBindService, KeyBindString } from '../services/key-bind.service';
import { map, ReplaySubject, switchMap } from 'rxjs';
import { outputFromObservable } from '@angular/core/rxjs-interop';

@Injectable()
export class KeyBindContext {
  readonly #keyBindString$ = new ReplaySubject<KeyBindString>(1);
  public keyBindString$ = this.#keyBindString$.asObservable();

  public changeKeyBind(keybind: KeyBindString) {
    this.#keyBindString$.next(keybind);
  }
}

@Directive({
  selector: '[mapperKeyBind]',
  standalone: true,
  providers: [KeyBindContext],
})
export class KeyBindDirective {
  readonly #keyBindService = inject(KeyBindService);

  readonly #keyBindContext = inject(KeyBindContext);

  /**
   * The keybinding that should trigger a click.
   */
  readonly mapperKeyBind = input.required<KeyBindString>();

  /**
   * Duplicate the builtin click handler so we can emulate a click
   * if the mapped keybinding is clicked.
   */
  readonly clickCallback = outputFromObservable(
    this.#keyBindContext.keyBindString$.pipe(
      switchMap(kb => this.#keyBindService.registerStr$(kb)),
      map(() => undefined),
    ),
    {
      alias: 'click',
    }
  );

  readonly #fx = void {
    keyBindChange: effect(() => {
      const kb = this.mapperKeyBind();

      untracked(() => this.#keyBindContext.changeKeyBind(kb));
    }),
  }
}
