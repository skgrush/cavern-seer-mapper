import { Component, input } from '@angular/core';
import { ModelDatum } from '../../shared/models/model-datum';
import { MatButton } from '@angular/material/button';
import { BytesPipe } from '../../shared/pipes/bytes.pipe';

@Component({
  imports: [
    MatButton,
    BytesPipe,
  ],
  selector: 'div[mapperDataListEntry]',
  styleUrl: './data-list-entry.component.scss',
  templateUrl: './data-list-entry.component.html',
})
export class DataListEntryComponent {

  readonly datum = input.required<ModelDatum>({ alias: 'mapperDataListEntry' });

  protected async download<T extends ModelDatum['value']>(e: Event, v: T, anchor: HTMLAnchorElement | MatButton) {
    if (!(anchor instanceof HTMLAnchorElement)) {
      anchor = anchor._elementRef.nativeElement as HTMLAnchorElement;
    }

    if (anchor.href) {
      return;
    }
    e.preventDefault();

    if (!v || typeof v !== 'object' || v.type !== 'image') {
      return;
    }


    if (v.url) {
      anchor.href = v.url.toString();
      setTimeout(() => anchor.click(), 200);
      return;
    }

    anchor.href = 'blob:void';

    const buffer = await v.getBytes();

    const dataUrl = await new Promise<string>((resolve, reject) => {
      const blob = new Blob([buffer], { type: v.mimeType });
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });

    anchor.href = dataUrl;
    anchor.click();
  }
}
