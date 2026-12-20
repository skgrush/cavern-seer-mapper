import { Timer } from 'three';
import { DestroyRef, DOCUMENT, inject, Injectable } from '@angular/core';
import { animationFrames, share } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

@Injectable({ providedIn: 'root' })
export class TimeService {
  readonly #timer = new Timer();

  readonly frames$ = animationFrames().pipe(
    takeUntilDestroyed(),
    share(),
  )

  constructor() {
    try {
      this.#timer.connect(inject(DOCUMENT));
    } catch {}

    const destroyRef = inject(DestroyRef);

    this.frames$
      .subscribe(({timestamp}) => this.#timer.update(timestamp));

    destroyRef.onDestroy(() => this.#timer.dispose());
  }

  getDelta() {
    return this.#timer.getDelta();
  }
}
