export type HostMetadata = {
  node: string;
  v8: string;
  platform: string;
  cpu: string;
};

export type RuntimeMetadata = HostMetadata & Record<string, number | string>;
