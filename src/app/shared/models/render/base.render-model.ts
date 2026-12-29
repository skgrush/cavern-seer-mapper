import { Group, MathUtils, Mesh, Object3D, Vector3 } from 'three';
import { BaseMaterialService } from '../../services/materials/base-material.service';
import { FileModelType } from '../model-type.enum';
import { Observable, Subject } from 'rxjs';
import { ISimpleVector3 } from '../simple-types';
import { BaseModelManifest } from '../model-manifest';
import { BaseAnnotation } from '../annotations/base.annotation';
import { AnnotationBuilderService } from '../../services/annotation-builder.service';
import { ModelChangeType } from '../model-change-type.enum';
import { ModelDatum } from '../model-datum';
import { filterErrors, filterSuccesses } from '../result';
import { IMapperUserData } from '../user-data';
import { markSceneOfItemForReRender } from '../../functions/mark-scene-of-item-for-rerender';
import type { Font } from 'three/examples/jsm/loaders/FontLoader.js';

export abstract class BaseRenderModel<T extends FileModelType> {

  abstract readonly type: T;
  abstract readonly childOrPropertyChanged$: Observable<ModelChangeType>;
  abstract readonly identifier: string;
  abstract readonly position: Readonly<Vector3>;
  abstract readonly rotation: number;
  abstract readonly rendered: boolean;
  abstract readonly comment: string | null;

  abstract readonly font: Font | null;

  abstract rename(name: string): boolean;
  abstract setComment(comment: string | null): boolean;
  abstract serialize(): Blob | null;

  abstract addToGroup(group: Group): void;
  abstract removeFromGroup(group: Group): void;

  abstract dispose(): void;

  setFromManifest(manifest: BaseModelManifest, path: string, annoBuilder: AnnotationBuilderService, font: Font): Error[] {
    return [];
  }

  *getModelData(): Iterable<ModelDatum> {
    yield {
      label: 'Comment',
      value: this.comment,
    };
  }
}

export abstract class BaseVisibleRenderModel<T extends FileModelType> extends BaseRenderModel<T> {
  abstract readonly visible: boolean;
  protected abstract readonly _group: Group;
  protected abstract readonly _hasCustomTexture: boolean;

  abstract getAnnotations(): readonly BaseAnnotation[];

  /**
   * Try to add the annotation; return false if this isn't the correct group.
   * If `toGroup` is undefined, will be added to this group.
   */
  abstract addAnnotation(anno: BaseAnnotation, toGroup?: Group): boolean;
  /**
   * Try to remove these annotations.
   * the implementation should mutate the original set if they are removed.
   */
  abstract removeAnnotations(annosToDelete: Set<BaseAnnotation>): void;

  abstract setPosition(pos: ISimpleVector3): boolean;
  abstract setRotation(degrees: number): boolean;
  abstract setVisibility(visible: boolean): void;

  protected static _rotate(
    angle: number,
    obj: Object3D,
    childOrPropertyChanged: Subject<ModelChangeType>,
  ) {
    angle = MathUtils.euclideanModulo(angle, 360);

    const radz = angle / 180 * Math.PI;
    obj.setRotationFromAxisAngle(new Vector3(0, 1, 0), radz);
    childOrPropertyChanged.next(ModelChangeType.PositionChanged); // TODO
    markSceneOfItemForReRender(obj, ngDevMode && 'model rotation changed');
    return true;
  }
  protected static _readRotation(obj: Object3D) {
    const deg = MathUtils.radToDeg(
      2 * Math.acos(
        MathUtils.clamp(
          obj.quaternion.w,
          -1,
          1
        )
      )
    );

    const factor = 1_000_000;

    return Math.round(
      (deg + Number.EPSILON) * factor
    ) / factor;
  }

  /**
   * Default implementation traverses the meshes and calls `material.updateMesh`
   * on all meshes which are annotated with {@link IMapperUserData.fromSerializedModel}.
   */
  setMaterial(material: BaseMaterialService<any>): void {
    if (this._hasCustomTexture) {
      return;
    }
    this._group.traverse(child => {
      if (child instanceof Mesh && (child.userData as IMapperUserData).fromSerializedModel) {
        material.updateMesh(child);
      }
    });
  }

  override setFromManifest(manifest: BaseModelManifest, path: string, annoBuilder: AnnotationBuilderService, font: Font): Error[] {
    const pos = manifest.getPosition(path);
    const rotation = manifest.getRotation(path);
    const annoResults = manifest.getAnnotations(path, annoBuilder, font);

    const errors: Error[] = [];

    if (pos) {
      this.setPosition(pos);
    }
    if (rotation) {
      this.setRotation(rotation);
    }
    if (annoResults) {
      errors.push(...filterErrors(annoResults).map(r => r.error));
      for (const anno of filterSuccesses(annoResults).map(r => r.result)) {
        this.addAnnotation(anno);
      }
    }

    errors.push(...super.setFromManifest(manifest, path, annoBuilder, font));

    return errors;
  }
}

export function findFontInModels(models: Iterable<BaseRenderModel<any>>): Font {
  const font = Iterator.from(models)
    .map(m => m.font)
    .find(f => !!f);

  if (!font) {
    throw new Error('Failed to find font in models');
  }
  return font;
}
