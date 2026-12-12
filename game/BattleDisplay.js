{
  let lastBattle = null;
  const resolveBattle = finishBattle;
  const readSnapshot = nativeGame.snapshot;
  const requestAction = nativeGame.request;
  const restoreSave = nativeGame.restoreJSON;

  finishBattle = result => {
    const stage = state.stage;
    const {chapter,chapterName,name} = campaignDescriptor(stage);
    const frame = battle.frames[battle.i];
    lastBattle = {
      stage, chapter,
      attempt: state.attempt,
      chapterName,
      enemyName: name,
      gate: battle.opponent.gate,
      outcome: result.outcome,
      hp: result.hp ?? frame.hp / 100,
      enemyHp: result.enemyHp ?? frame.enemyHp / 100,
      maxHp: battle.stats.hp,
      maxEnemyHp: battle.opponent.hp,
      criticalCount: result.crits ?? frame.crits,
    };
    resolveBattle(result);
  };

  nativeGame.snapshot = () => {
    const data = readSnapshot();
    if (battle || !lastBattle) return data;
    const snapshot = JSON.parse(data);
    snapshot.lastBattle = lastBattle;
    return JSON.stringify(snapshot);
  };

  nativeGame.request = (action, value) => {
    const accepted = requestAction(action, value);
    if (accepted && action === 'sample') lastBattle = null;
    return accepted;
  };

  nativeGame.restoreJSON = json => {
    const restored = restoreSave(json);
    if (restored) lastBattle = null;
    return restored;
  };
}
