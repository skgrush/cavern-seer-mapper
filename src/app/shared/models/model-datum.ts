
export type ModelDatum = {
  readonly label: string;
  readonly value:
    | string
    | boolean
    | null
    | number | bigint
    | { type: 'date', value: Date }
    | { type: 'bytes', value: number }
    | { type: 'image', size?: number, mimeType: string, getBytes: () => Promise<ArrayBuffer>, url?: never }
    | { type: 'image', size?: number, mimeType: string, url: URL & { protocol: 'blob' | 'data' }, getBytes?: never }
    | { type: 'subData', data: readonly ModelDatum[] }
  ;
};
