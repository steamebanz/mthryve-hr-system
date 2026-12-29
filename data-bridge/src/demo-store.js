const STORAGE_KEY = 'mthryve-data-bridge-demo-v1';

function makeInitialState() {
  const now = new Date().toISOString();
  const source = {
    id: 'demo-source-ojt',
    accountId: 'demo-google-account',
    accountEmail: 'demo-account@mthryve.invalid',
    spreadsheetName: 'Sample workforce intake',
    spreadsheetRef: 'DEMO-SPREADSHEET-NOT-CONNECTED',
    worksheetName: 'Incoming',
    moduleId: 'ojt-information',
    status: 'connected',
    lastSuccessfulFetch: now,
    createdAt: now
  };
  const batch = {
    id: 'demo-batch-initial',
    sourceId: source.id,
    moduleId: source.moduleId,
    idempotencyKey: 'demo-seed-v1',
    status: 'blocked',
    createdAt: now,
    submissionStatus: 'not-submitted',
    records: [1, 2, 3].map(index => ({
      id: `demo-row-${index}`,
      sourceRowNumber: index + 1,
      sourceRow: {
        source_column_1: `Sample record ${String(index).padStart(3, '0')}`,
        source_column_2: 'Example only',
        source_column_3: 'Not connected to a live sheet'
      },
      normalizedPayload: null,
      validationIssues: ['Target fields and the existing import workflow have not been verified.'],
      status: 'blocked'
    }))
  };
  return { version: 1, accounts: [{ id: source.accountId, email: source.accountEmail }], sources: [source], batches: [batch], activities: [] };
}

export function createDemoStore(storage = globalThis.localStorage) {
  function read() {
    try {
      const saved = storage.getItem(STORAGE_KEY);
      if (!saved) return makeInitialState();
      const state = JSON.parse(saved);
      if (state?.version !== 1 || !Array.isArray(state.sources) || !Array.isArray(state.batches) || !Array.isArray(state.accounts)) {
        throw new Error('The saved demo workspace has an unsupported format. Reset it from Settings.');
      }
      return state;
    } catch (error) {
      if (error instanceof SyntaxError) throw new Error('The saved demo workspace could not be read. Reset it from Settings.');
      throw error;
    }
  }

  let state = read();
  return {
    getState() {
      return structuredClone(state);
    },
    update(updater) {
      const nextState = updater(structuredClone(state));
      storage.setItem(STORAGE_KEY, JSON.stringify(nextState));
      state = nextState;
      return structuredClone(state);
    },
    reset() {
      state = makeInitialState();
      storage.removeItem(STORAGE_KEY);
      return structuredClone(state);
    }
  };
}
