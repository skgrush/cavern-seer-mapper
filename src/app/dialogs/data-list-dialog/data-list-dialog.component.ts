import { Component, inject } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { BaseRenderModel } from '../../shared/models/render/base.render-model';
import { DataListEntryComponent } from './data-list-entry.component';

export type IDataListDialogData = {
  model: BaseRenderModel<any>
}

@Component({
  imports: [
    DataListEntryComponent,
  ],
  selector: 'mapper-data-list-dialog',
  styleUrl: './data-list-dialog.component.scss',
  templateUrl: './data-list-dialog.component.html',
})
export class DataListDialogComponent {

  static open(
    dialog: MatDialog,
    data: IDataListDialogData,
  ) {
    return dialog.open(DataListDialogComponent, {
      data,
    });
  }

  readonly #dialogRef = inject<MatDialogRef<DataListDialogComponent, void>>(MatDialogRef);
  readonly #dialogData: IDataListDialogData = inject(MAT_DIALOG_DATA);

  readonly modelData = Array.from(this.#dialogData.model.getModelData());
}

