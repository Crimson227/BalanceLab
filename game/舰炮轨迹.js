{
  let lastMotion = null;
  let sideMotion = null;
  let sideSerial = 0;
  const resolveBattle = finishBattle;
  const readSnapshot = nativeGame.snapshot;
  const requestAction = nativeGame.request;
  const tick = nativeGame.tick;
  const restoreSave = nativeGame.restoreJSON;

  function recordedShots(sortie, chargeMs, duration) {
    const shots = [];
    for (const frame of sortie.frames) {
      if (frame.t > duration) break;
      if (frame.outgoing > 0) {
        shots.push({at:frame.t, side:'player', cents:frame.outgoing,
          critical:frame.critical, heavy:false, armedAt:0, breaks:frame.enemyHp===0});
      }
      if (frame.incoming > 0) {
        const heavy = chargeMs>0 && frame.t>=chargeMs;
        shots.push({at:frame.t, side:'enemy', cents:frame.incoming,
          critical:false, heavy, armedAt:heavy ? chargeMs : 0, breaks:frame.hp===0});
      }
    }
    return shots;
  }

  finishBattle = result => {
    lastMotion = battle.motion ? {...battle.motion, ms:battle.ms, ended:true} : null;
    resolveBattle(result);
  };

  nativeGame.snapshot = () => {
    const raw = readSnapshot();
    const motion = battle ? battle.motion && {...battle.motion, ms:battle.ms} : lastMotion;
    if (!motion && !sideMotion) return raw;
    const snapshot = JSON.parse(raw);
    if (motion) snapshot.combatMotion = motion;
    if (sideMotion) snapshot.sortieMotion = sideMotion;
    return JSON.stringify(snapshot);
  };

  nativeGame.request = (action, value) => {
    const accepted = requestAction(action,value);
    if (!accepted) return accepted;
    if (action==='sample') lastMotion = null;
    if (['wreckFight','wreckTry','contractFight'].includes(action)) {
      const live = wreckBattle ?? contractBattle;
      const round = wreckBattle?.id ?? contractStore().active.next+1;
      sideMotion = {stage:round, attempt:++sideSerial, chargeMs:0, ms:0, duration:live.duration,
        ended:false, shots:recordedShots(live,0,live.duration)};
    } else if (['fight','wreckStop','contractStop','contractStart','sample'].includes(action)) {
      sideMotion = null;
    }
    return accepted;
  };

  nativeGame.tick = delta => {
    const live = wreckBattle ?? contractBattle;
    tick(delta);
    if (live && sideMotion) {
      sideMotion.ms = live.ms;
      sideMotion.ended = !wreckBattle && !contractBattle;
    }
  };

  nativeGame.restoreJSON = json => {
    const restored = restoreSave(json);
    if (restored) { lastMotion = null; sideMotion = null; }
    return restored;
  };

  nativeGame.attachMotion = sortie => {
    const {stage, chargeMs=0} = sortie.opponent;
    const duration = Math.round(sortie.result.seconds*1000);
    sortie.motion = {stage, attempt:state.attempt+1, chargeMs,
      ms:sortie.ms, duration, ended:false, shots:recordedShots(sortie,chargeMs,Infinity)};
  };
}
