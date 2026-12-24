import { addLedConfigControl, type HeaderControl } from './header-control.js';
import { guard } from './guard.js';
import { onActorUpdate, onCombatDelete, onUpdateCombat, warnIfNoUri } from './encounter.js';
import { registerSettings } from './settings.js';

const onInit = guard(() => {
    registerSettings({
        onEnableChange: (isEnabled) => {
            if (isEnabled) warnIfNoUri();
        },
    });
});
const onReady = guard(() => {
    warnIfNoUri();
});
const updateCombat = guard(onUpdateCombat);
const combatDelete = guard(onCombatDelete);
const actorUpdate = guard(onActorUpdate);
const headerControls = guard(addLedConfigControl);

Hooks.once('init', () => {
    void onInit();
});

Hooks.once('ready', () => {
    void onReady();
});

// updateCombat fires on every client (combatTurn etc. only on the initiator); handlers gate on isWriter().
Hooks.on('updateCombat', (combat, changed) => {
    void updateCombat(combat, changed);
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
