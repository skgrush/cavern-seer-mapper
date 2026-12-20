import { Font } from 'three/examples/jsm/loaders/FontLoader.js';
import {
  catchError,
  combineLatest,
  defer,
  firstValueFrom,
  from,
  map,
  NEVER,
  Observable,
  of,
  OperatorFunction,
  pipe,
  shareReplay,
  switchMap,
  tap,
} from 'rxjs';


export class CSMFontLoader<TLoaded extends boolean = boolean> {

  #loadedFont: Font | undefined;

  readonly loaded$: Observable<CSMFontLoader<true>>;

  get promise() {
    return firstValueFrom(this.loaded$);
  }

  get loaded(): (
    | (TLoaded extends true ? Font : never)
    | (TLoaded extends false ? undefined : never)
  ) {
    return this.#loadedFont as never;
  }

  constructor(
    loader: Promise<Font> | (() => Promise<Font>)
  ) {

    const op = pipe(
      shareReplay<Font>({ refCount: false, bufferSize: 1 }),
      map(() => this as CSMFontLoader<true>),
    );
    if (loader instanceof Promise) {
      loader
        .catch(() => undefined)
        .then(v => this.#loadedFont = v);
      this.loaded$ = from(loader).pipe(op);
    } else if (typeof loader === 'function') {
      this.loaded$ = defer(loader).pipe(
        catchError(() => NEVER),
        tap(v => this.#loadedFont = v),
        op,
      );
    } else {
      throw new Error(`CSMFontLoader received bad argument: ${loader}`);
    }
  }

  andLoadFont$<T>(): OperatorFunction<T, { readonly font: CSMFontLoader<true>, readonly result: T }> {
    return switchMap(result => combineLatest({
      result: of(result),
      font: this.loaded$,
    }));
  }

  static fromUrl(url: string) {
    const req = new Request(url, {
      mode: 'same-origin',
      headers: {
        Accept: 'application/json',
      },
    });

    const promise = fetch(req)
      .then(res => res.json())
      .then(json => new Font(json));

    return new CSMFontLoader(promise);
  }
}



export const droidSansFont = CSMFontLoader.fromUrl(
  'assets/fonts/droid_sans_bold.typeface.json',
);
