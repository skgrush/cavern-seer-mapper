import { GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { BaseVisibleRenderModel } from "./base.render-model";
import { FileModelType } from "../model-type.enum";
import { BoxHelper, Camera, Group, Material, Mesh, Object3D, Object3DEventMap, Texture, Vector3 } from 'three';
import { Subject } from "rxjs";
import { ISimpleVector3 } from "../simple-types";
import { UploadFileModel } from "../upload-file-model";
import { BaseAnnotation } from "../annotations/base.annotation";
import { ModelChangeType } from "../model-change-type.enum";
import { IMapperUserData } from "../user-data";
import {markSceneOfItemForReRender} from "../../functions/mark-scene-of-item-for-rerender";
import { ModelDatum } from '../model-datum';

export class GltfRenderModel extends BaseVisibleRenderModel<FileModelType.gLTF> {
  override readonly type = FileModelType.gLTF;
  readonly #childOrPropertyChanged = new Subject<ModelChangeType>();
  override readonly childOrPropertyChanged$ = this.#childOrPropertyChanged.asObservable();
  override identifier: string;
  override comment: string | null;
  override readonly rendered = true;
  override readonly font = null;

  override get position(): Readonly<Vector3> {
    return this.#gltf.scene.position;
  }
  override get rotation() {
    return BaseVisibleRenderModel._readRotation(this.#gltf.scene);
  }
  override get visible() {
    return this.#gltf.scene.visible;
  }

  protected override get _group() {
    return this.#gltf.scene;
  }
  protected override readonly _hasCustomTexture: boolean;

  readonly #blob: Blob;
  readonly #gltf: GLTF;

  readonly #boxHelper: BoxHelper;
  readonly #annotations = new Set<BaseAnnotation>();

  constructor(
    identifier: string,
    blob: Blob,
    gltf: GLTF,
    comment: string | null,
  ) {
    super();
    this.identifier = identifier;
    this.#blob = blob;
    this.#gltf = gltf;
    this.comment = comment;
    this._hasCustomTexture = GltfRenderModel._checkForCustomTextures(gltf.scene);

    const object = gltf.scene;
    this.#boxHelper = new BoxHelper(object);
    (object.userData as IMapperUserData).fromSerializedModel = true;
    object.traverse(child => {
      if (child instanceof Camera) {
        console.warn('Found camera in GLTF', identifier, '; unsupported behavior.');
      }

      (child.userData as IMapperUserData).fromSerializedModel = true;
    })
  }

  static _checkForCustomTextures(
    obj: (
      | (Group & { isTexture?: false; isMaterial?: false; isMesh?: false })
      | (Mesh & { isGroup?: false; isTexture?: false; isMaterial?: false })
      | (Material & { isGroup?: false; isTexture?: false; isMesh?: false })
      | Texture & { isGroup?: false; isMesh?: false }
    )
  ): boolean {
    if (!obj) {
      return false;
    }
    if (obj.isGroup) {
      return obj.children.some(c => this._checkForCustomTextures(c as any));
    }
    if (obj.isTexture) {
      debugger;
      return true; // TODO
    }
    if (obj.isMaterial) {
      if ('map' in obj) {
        return this._checkForCustomTextures(obj.map as any);
      }
      return false;
    }
    if (obj.isMesh) {
      if (Array.isArray(obj.material)) {
        return obj.material.some(m => this._checkForCustomTextures(m));
      }
      return this._checkForCustomTextures(obj.material);
    }
    return false;
  }

  static fromUploadModel(uploadModel: UploadFileModel, object: GLTF) {
    const { identifier, blob, comment } = uploadModel;
    return new GltfRenderModel(
      identifier,
      blob,
      object,
      comment,
    );
  }

  override serialize() {
    return this.#blob;
  }

  override rename(name: string): boolean {
    this.identifier = name;
    this.#childOrPropertyChanged.next(ModelChangeType.MetadataChanged);
    return true;
  }

  override setComment(comment: string | null) {
    this.comment = comment;
    this.#childOrPropertyChanged.next(ModelChangeType.MetadataChanged);
    return true;
  }

  override setPosition({ x, y, z }: ISimpleVector3): boolean {
    this.#gltf.scene.position.set(x, y, z);
    this.#childOrPropertyChanged.next(ModelChangeType.PositionChanged);
    markSceneOfItemForReRender(this.#gltf.scene, ngDevMode && 'gltf model position changed');
    return true;
  }

  override setRotation(degrees: number): boolean {
    return BaseVisibleRenderModel._rotate(degrees, this.#gltf.scene, this.#childOrPropertyChanged);
  }

  override setVisibility(visible: boolean) {
    this.#gltf.scene.visible = visible;
    markSceneOfItemForReRender(this.#gltf.scene, ngDevMode && 'gltf model set visibility');
  }

  override addToGroup(group: Group<Object3DEventMap>): void {
    if (this.#gltf.scene.parent !== null) {
      throw new Error('attempt to add GltfRenderModel to group while model already has a parent');
    }
    group.add(this.#gltf.scene);
  }

  override removeFromGroup(group: Group<Object3DEventMap>): void {
    group.remove(this.#gltf.scene);
  }

  override dispose(): void {
    this.#boxHelper.dispose();
  }

  override getAnnotations(): readonly BaseAnnotation[] {
    return [...this.#annotations];
  }

  override addAnnotation(anno: BaseAnnotation, toGroup?: Group): boolean {
    if (toGroup && this.#gltf.scene !== toGroup) {
      return false;
    }

    anno.addToGroup(this.#gltf.scene);
    this.#annotations.add(anno);
    this.#childOrPropertyChanged.next(ModelChangeType.EntityAdded);
    return true;
  }

  override removeAnnotations(annosToDelete: Set<BaseAnnotation>): void {
    for (const anno of annosToDelete) {
      const deleted = this.#annotations.delete(anno);
      if (!deleted) {
        continue;
      }

      anno.removeFromGroup(this.#gltf.scene);
      this.#childOrPropertyChanged.next(ModelChangeType.EntityRemoved);

      annosToDelete.delete(anno);
    }
  }

  override *getModelData(): Iterable<ModelDatum> {
    yield *super.getModelData();

    yield {
      label: 'File size',
      value: {
        type: 'bytes',
        value: this.#blob.size,
      },
    };

    yield {
      label: 'Has custom texture',
      value: this._hasCustomTexture,
    };

    const assetInfo = Object.entries(this.#gltf.asset);
    if (assetInfo.length) {
      yield {
        label: 'gLTF asset properties',
        value: {
          type: 'subData',
          data: assetInfo.map(([k, v]) => {
            if (typeof v === 'string') {
              return {
                label: k,
                value: v,
              };
            }
            return {
              label: k,
              value: `Has properties ${JSON.stringify(Object.keys(v))}`,
            };
          })
        }
      }
    }

    for (const [k, v] of Object.entries(this.#gltf.parser.json)) {
      if (Array.isArray(v)) {
        yield {
          label: `${k} count`,
          value: v.length,
        };
      }
    }
  }
}
