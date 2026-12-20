'use strict';
// Single entry point for the Build Forge modular plugin in the Electron main process.
const { registerForgeCharacterIpc } = require('./forge-character-ipc.cjs');

function registerForgeIpc() {
  registerForgeCharacterIpc();
}

Object.assign(exports, { registerForgeIpc });
