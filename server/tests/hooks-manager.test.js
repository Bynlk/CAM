const fs = require('fs');
const path = require('path');

// Mock fs to control settings file
const mockSettingsPath = path.join(require('os').homedir(), '.claude', 'settings.json');
let mockFiles = {};

jest.mock('fs', () => {
  const actual = jest.requireActual('fs');
  return {
    ...actual,
    existsSync: (p) => {
      if (p === mockSettingsPath) return mockFiles[p] !== undefined;
      return actual.existsSync(p);
    },
    readFileSync: (p, enc) => {
      if (mockFiles[p] !== undefined) return mockFiles[p];
      return actual.readFileSync(p, enc);
    },
    writeFileSync: (p, data) => {
      if (p === mockSettingsPath) { mockFiles[p] = data; return; }
      return actual.writeFileSync(p, data);
    },
    mkdirSync: () => {},
  };
});

const { autoSetupHooks, removeCamHooks, CAM_MARKER } = require('../src/hooks-manager');

beforeEach(() => {
  mockFiles = {};
});

describe('Hooks Manager', () => {
  test('removeCamHooks preserves non-CAM hooks', () => {
    const settings = {
      hooks: {
        PreToolUse: [
          {
            hooks: [
              { type: 'command', command: 'my-prettier-hook', timeout: 10 },
            ],
          },
          {
            hooks: [
              { type: 'command', command: 'cam-hook', timeout: 5, [CAM_MARKER]: true },
            ],
          },
        ],
        PostToolUse: [
          {
            hooks: [
              { type: 'command', command: 'another-custom-hook', timeout: 5 },
            ],
          },
          {
            hooks: [
              { type: 'command', command: 'cam-hook', timeout: 5, [CAM_MARKER]: true },
            ],
          },
        ],
        Stop: [
          {
            hooks: [
              { type: 'command', command: 'cam-hook', timeout: 5, [CAM_MARKER]: true },
            ],
          },
        ],
      },
    };
    mockFiles[mockSettingsPath] = JSON.stringify(settings);

    removeCamHooks();

    const result = JSON.parse(mockFiles[mockSettingsPath]);
    // PreToolUse should keep the non-CAM hook
    expect(result.hooks.PreToolUse).toBeDefined();
    expect(result.hooks.PreToolUse.length).toBe(1);
    expect(result.hooks.PreToolUse[0].hooks[0].command).toBe('my-prettier-hook');
    // PostToolUse should keep the non-CAM hook
    expect(result.hooks.PostToolUse).toBeDefined();
    expect(result.hooks.PostToolUse.length).toBe(1);
    expect(result.hooks.PostToolUse[0].hooks[0].command).toBe('another-custom-hook');
    // Stop should be removed entirely (only had CAM hooks)
    expect(result.hooks.Stop).toBeUndefined();
  });

  test('removeCamHooks handles missing hooks key', () => {
    mockFiles[mockSettingsPath] = JSON.stringify({ other: 'data' });
    removeCamHooks();
    const result = JSON.parse(mockFiles[mockSettingsPath]);
    expect(result.hooks).toBeUndefined();
  });

  test('removeCamHooks handles missing settings file', () => {
    removeCamHooks();
  });

  test('removeCamHooks removes all CAM hooks across events', () => {
    const settings = {
      hooks: {
        PreToolUse: [
          { hooks: [{ type: 'command', command: 'cam1', timeout: 5, [CAM_MARKER]: true }] },
          { hooks: [{ type: 'command', command: 'cam2', timeout: 5, [CAM_MARKER]: true }] },
        ],
        PostToolUse: [
          { hooks: [{ type: 'command', command: 'cam3', timeout: 5, [CAM_MARKER]: true }] },
        ],
      },
    };
    mockFiles[mockSettingsPath] = JSON.stringify(settings);

    removeCamHooks();

    const result = JSON.parse(mockFiles[mockSettingsPath]);
    expect(result.hooks.PreToolUse).toBeUndefined();
    expect(result.hooks.PostToolUse).toBeUndefined();
  });

  test('autoSetupHooks adds hooks to settings', () => {
    mockFiles[mockSettingsPath] = JSON.stringify({});

    autoSetupHooks(3900, 'test-token');

    const result = JSON.parse(mockFiles[mockSettingsPath]);
    expect(result.hooks.PreToolUse).toBeDefined();
    expect(result.hooks.PostToolUse).toBeDefined();
    expect(result.hooks.Stop).toBeDefined();
    expect(result.hooks.PreToolUse.length).toBe(1);
    expect(result.hooks.PreToolUse[0].hooks[0][CAM_MARKER]).toBe(true);
  });

  test('autoSetupHooks does not duplicate existing CAM hooks', () => {
    mockFiles[mockSettingsPath] = JSON.stringify({});

    autoSetupHooks(3900, 'test-token');
    autoSetupHooks(3900, 'test-token');

    const result = JSON.parse(mockFiles[mockSettingsPath]);
    expect(result.hooks.PreToolUse.length).toBe(1);
    expect(result.hooks.PostToolUse.length).toBe(1);
    expect(result.hooks.Stop.length).toBe(1);
  });
});
