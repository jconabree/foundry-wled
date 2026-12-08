import { addLedConfigControl, type HeaderControl } from './header-control.js';
import { guard } from './guard.js';
import { onActorUpdate, onCombatDelete, onCombatUpdate, warnIfNoUri } from './encounter.js';
import { registerSettings } from './settings.js';

const onInit = guard(() => {
    registerSettings({ onEnableChange: (enabled) => enabled && warnIfNoUri() });
});
const onReady = guard(() => {
    warnIfNoUri();
});
const combatUpdate = guard(onCombatUpdate);
const combatDelete = guard(onCombatDelete);
const actorUpdate = guard(onActorUpdate);
const headerControls = guard(addLedConfigControl);

Hooks.once('init', () => {
    void onInit();
});

Hooks.once('ready', () => {
    void onReady();
});

// Handlers gate on isWriter() when they run, so only the active GM's client touches the device.
Hooks.on('combatStart', (combat, update) => {
    void combatUpdate(combat, update);
});
Hooks.on('combatTurn', (combat, update) => {
    void combatUpdate(combat, update);
});
Hooks.on('combatRound', (combat, update) => {
    void combatUpdate(combat, update);
});
Hooks.on('deleteCombat', (combat) => {
    void combatDelete(combat);
});
Hooks.on('updateActor', (actor, changes) => {
    void actorUpdate(actor, changes);
});
Hooks.on('getHeaderControlsApplicationV2', (app, controls) => {
    void headerControls(app, controls as HeaderControl[]);
});
