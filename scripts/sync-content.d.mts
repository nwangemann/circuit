export declare const FOLDERS: string[];
export declare function sync(
  source: string,
  target: string,
): { kind: 'added' | 'changed' | 'deleted'; path: string }[];
