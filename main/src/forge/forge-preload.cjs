'use strict';
// Preload factory for window.exilado.forge — keeps preload.cjs down to a single-line hook.
module.exports = function createForgePreload(ipcRenderer, on) {
  return {
    getCharacter: () => ipcRenderer.invoke('forge:char-get'),
    upstreamStatus: () => ipcRenderer.invoke('forge:char-upstream-status'),
    importUpstream: () => ipcRenderer.invoke('forge:char-import-upstream'),
    listGggCharacters: (accountName) => ipcRenderer.invoke('forge:char-list-ggg', String(accountName ?? '')),
    importGggCharacter: (opts) => ipcRenderer.invoke('forge:char-import-ggg', opts),
    importNinjaCharacter: (opts) => ipcRenderer.invoke('forge:char-import-ninja', opts),
    importCharacterInput: (input) => ipcRenderer.invoke('forge:char-import-input', String(input ?? '')),
    importCharacterXmlFile: () => ipcRenderer.invoke('forge:char-import-xml-file'),
    refreshCharacter: () => ipcRenderer.invoke('forge:char-refresh'),
    setCharacterSlot: (slot, item) => ipcRenderer.invoke('forge:char-set-slot', String(slot ?? ''), item ?? null),
    setCharacterMeta: (patch) => ipcRenderer.invoke('forge:char-set-meta', patch),
    evaluateCharacterPob: (itemText) => ipcRenderer.invoke('forge:char-evaluate-pob', String(itemText ?? '')),
    clearCharacter: () => ipcRenderer.invoke('forge:char-clear'),
    onCharacterChanged: on('forge:char-changed'),
  };
};
