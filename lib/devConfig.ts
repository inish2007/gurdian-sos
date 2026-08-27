export interface DevConfig {
  internetAvailable: boolean;
  noRelayAvailable: boolean;
}

const defaultDevConfig: DevConfig = {
  internetAvailable: true,
  noRelayAvailable: false,
};

const globalForDev = globalThis as unknown as { __devConfigInstance?: DevConfig | undefined };

let currentConfig: DevConfig = globalForDev.__devConfigInstance ?? { ...defaultDevConfig };
if (process.env["NODE_ENV"] !== "production") {
  globalForDev.__devConfigInstance = currentConfig;
}

export function getDevConfig(): DevConfig {
  return { ...currentConfig };
}

export function setDevConfig(updates: Partial<DevConfig>): DevConfig {
  currentConfig = {
    ...currentConfig,
    ...updates,
  };
  if (process.env["NODE_ENV"] !== "production") {
    globalForDev.__devConfigInstance = currentConfig;
  }
  return { ...currentConfig };
}

export function resetDevConfig(): DevConfig {
  currentConfig = { ...defaultDevConfig };
  if (process.env["NODE_ENV"] !== "production") {
    globalForDev.__devConfigInstance = currentConfig;
  }
  return { ...currentConfig };
}
