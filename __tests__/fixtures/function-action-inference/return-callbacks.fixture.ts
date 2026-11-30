// Shared inputs for compiler and lint tests. Each callback returns a custom member through `this`.
export const returnCallbacks = [
  {name: 'abortDispatch', args: '', result: 'boolean', body: 'return this.amount < 0;'},
  {name: 'discardQueueOnError', args: 'error', result: 'boolean', body: 'return this.meuMetodo() > 0;'},
  {name: 'hasInternet', args: '', result: 'Promise<boolean>', body: 'return Promise.resolve(this.amount > 0);'},
  {name: 'toString', args: '', result: 'string', body: 'return this.description();'},
  ...['nonReentrantKeyParams', 'computeNonReentrantKey', 'debounceLockBuilder', 'ignoreOldKeyParams',
    'computeIgnoreOldKey', 'throttleLockBuilder', 'freshKeyParams', 'computeFreshKey',
    'sequentialKeyParams', 'pollingKeyParams', 'computePollingKey'].map(name => ({
    name, args: '', result: 'string', body: 'return this.userId;',
  })),
];
