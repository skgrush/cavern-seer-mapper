import { AsyncPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  input,
  OnInit,
  untracked,
  output,
} from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { AbstractControl, FormControl, FormGroup, ReactiveFormsModule, ValidatorFn, Validators } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import {
  debounceTime,
  distinctUntilChanged,
  filter,
  firstValueFrom,
  startWith,
  switchMap,
  tap,
} from 'rxjs';
import { zeroVector3 } from '../../constants/zero-vectors';
import { simpleVector3Equality } from '../../functions/vector-equality';
import { BaseRenderModel, BaseVisibleRenderModel } from '../../models/render/base.render-model';
import { ISimpleVector3 } from '../../models/simple-types';
import { LocalizeService } from '../../services/localize.service';
import { MatIconModule } from '@angular/material/icon';
import { ignoreNullish } from '../../operators/ignore-nullish';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatTooltip } from '@angular/material/tooltip';
import { MatDialog } from '@angular/material/dialog';
import { FileTypeService } from '../../services/file-type.service';
import { ConfirmationDialogService } from '../../../dialogs';
import { ModelManagerService } from '../../services/model-manager.service';


@Component({
  selector: 'mapper-model-detail-form',
  imports: [MatInputModule, MatFormFieldModule, MatInputModule, ReactiveFormsModule, MatIconModule, MatIconButton, AsyncPipe, MatTooltip, MatButton],
  templateUrl: './model-detail-form.component.html',
  styleUrl: './model-detail-form.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ModelDetailFormComponent implements OnInit {
  readonly #destroyRef = inject(DestroyRef);
  readonly #localize = inject(LocalizeService);
  readonly #dialog = inject(MatDialog);
  readonly #fileTypeService = inject(FileTypeService);
  readonly #confirm = inject(ConfirmationDialogService);
  readonly #modelManager = inject(ModelManagerService);

  readonly model = input.required<BaseRenderModel<any>>();

  readonly #model$ = toObservable(this.model);

  readonly modelDeleted = output<void>();

  readonly formGroup = new FormGroup({
    position: new FormGroup({
      x: new FormControl(0, { nonNullable: true, validators: [Validators.required] }),
      y: new FormControl(0, { nonNullable: true, validators: [Validators.required] }),
      z: new FormControl(0, { nonNullable: true, validators: [Validators.required] }),
    }),
    rotation: new FormControl(0, { nonNullable: true, validators: [Validators.required] }),
    visible: new FormControl<boolean | null>(null),
  });

  ngOnInit(): void {
    this.#model$.pipe(
      takeUntilDestroyed(this.#destroyRef),
      switchMap(model => model.childOrPropertyChanged$.pipe(startWith(undefined))),
      startWith(undefined),
      tap(() => {
        const model = untracked(this.model);
        this.formGroup.reset({
          position: this.#localize.vectorMetersToLocalLength(model.position),
          visible: model instanceof BaseVisibleRenderModel ? model.visible : null,
          rotation: model.rotation,
        }, {
          emitEvent: false,
        });
      }),
    ).subscribe();

    this.formGroup.controls.position.valueChanges.pipe(
      takeUntilDestroyed(this.#destroyRef),
      debounceTime(50),
      filter(() => this.formGroup.controls.position.valid),
      distinctUntilChanged(simpleVector3Equality),
      tap((position) => {
        if (!(this.model instanceof BaseVisibleRenderModel)) {
          return;
        }
        const positionVector = { ...zeroVector3, ...(position) as ISimpleVector3 };
        this.model.setPosition(this.#localize.vectorLocalLengthToMeters(positionVector));
      })
    ).subscribe();

    this.formGroup.controls.rotation.valueChanges.pipe(
      takeUntilDestroyed(this.#destroyRef),
      debounceTime(50),
      filter(() => this.formGroup.controls.rotation.valid),
      distinctUntilChanged(),
      tap((rotation) => {
        if (!(this.model instanceof BaseVisibleRenderModel)) {
          return;
        }
        this.model.setRotation(rotation);
      }),
    ).subscribe();

    this.formGroup.controls.visible.valueChanges.pipe(
      ignoreNullish(),
      takeUntilDestroyed(this.#destroyRef),
      debounceTime(20),
    ).subscribe(visible => {
      if (!(this.model instanceof BaseVisibleRenderModel)) {
        console.debug('bad visibility switch:', { visible, model: this.model });
        return;
      }

      this.model.setVisibility(visible);
    });
  }

  async rename() {
    const model = untracked(this.model);
    const currentExt = this.#fileTypeService.getFileExtension(model.identifier);

    const renameValidator: ValidatorFn = (control: AbstractControl<string>) => {
      const newName = control.value;
      if (!newName) {
        return null;
      }
      if (this.#fileTypeService.getFileExtension(newName) !== currentExt) {
        return { [`Must end with the same extension: ${currentExt}`]: true };
      }
      return null;
    }

    const { TextInputDialogComponent } = await import('../../../dialogs/text-input-dialog/text-input-dialog.component');

    const dialogResult = await firstValueFrom(
      TextInputDialogComponent.open(
        this.#dialog,
        {
          title: 'Rename a model',
          submitText: 'Rename',
          cancelText: 'Cancel',
          fieldLabel: `Rename ${model.identifier}`,
          inputType: 'text',
          validators: [Validators.required, renameValidator],
        }
      ).afterClosed()
    );

    if (!dialogResult) {
      return;
    }

    untracked(this.model).rename(dialogResult);
  }

  async info() {
    const model = untracked(this.model);

    debugger;

    const { DataListDialogComponent } = await import('../../../dialogs/data-list-dialog/data-list-dialog.component');

    DataListDialogComponent.open(this.#dialog, {
      model,
    });
  }

  delete() {
    const model = untracked(this.model);

    this.#confirm.open({
      title: 'Delete a model?',
      body: `Confirm deletion of ${model.identifier}`,
      confirmText: 'Delete',
      cancelText: 'Cancel',
    }).pipe(
      filter(confirmed => confirmed),
    ).subscribe(() => {
      this.#modelManager.removeModel(model);
      this.modelDeleted.emit();
    })
  }
}
