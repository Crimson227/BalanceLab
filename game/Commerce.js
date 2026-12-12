const hasDirectSupply=()=>['directSupply','fleetBundle','wreckRoute'].some(owns);
const nativeProducts = {
  expedition: {stage:17},
  directSupply: {stage:1},
  fleetBundle: {stage:17},
};

function nativeOrder(product,priceYuan,details={}){
  const at=Date.now();
  return {commerceVersion:3,priceYuan,number:'MX-'+at.toString(36).toUpperCase()+'-'+(state.orders.length+1),product,at,...details};
}

function upgradeGoldQuote(){
  const stage=state.stage;
  const gold=stage===16 ? nextPrice(0)+nextPrice(1)+nextPrice(2) : nextPrice(0);
  const bought=state.orders.some(order=>order.product==='upgradeGold'&&order.stage===stage);
  const wallet=funds()+gold;
  if(!enemy()||!Number.isSafeInteger(wallet)||!Number.isSafeInteger(gold))return {stage,status:'unavailable',gold:0,upgrades:0};
  if(bought)return {stage,status:'purchased',gold:0,upgrades:0};
  if(!wreckReady())return {stage,status:'unavailable',gold,upgrades:0};
  let remaining=wallet,upgrades=0;
  while(remaining>=nextPrice(upgrades)){remaining-=nextPrice(upgrades);upgrades++;}
  return {stage,status:'available',gold,upgrades};
}

function purchaseUpgradeGold(selection){
  const quote=upgradeGoldQuote();
  if(quote.status!=='available'||selection.stage!==quote.stage||selection.gold!==quote.gold)return false;
  const prior=state;
  const order=nativeOrder('upgradeGold',3,{stage:quote.stage,gold:quote.gold});
  state={...state,wallet:funds()+quote.gold,orders:[order,...state.orders],log:[...state.log]};
  note('强化金币到账 +'+quote.gold+' 金币');
  if(save())return true;
  state=prior;
  return false;
}

function purchaseNativeProduct(selection) {
  const product = typeof selection==='string' ? selection : selection?.product;
  if (typeof product!=='string') return false;
  if (product==='upgradeGold') return purchaseUpgradeGold(selection);
  const item = Object.hasOwn(nativeProducts, product) ? nativeProducts[product] : null;
  if (!item || state.stage < item.stage || (product==='expedition'?state.dutyOwned:product==='directSupply'?hasDirectSupply():state.dutyOwned&&hasDirectSupply())) return false;
  if (state.stage > campaignTotal && (product==='directSupply' || product==='fleetBundle')) return false;
  const refit = selection?.refit;
  const grantsGear=product==='expedition'||product==='fleetBundle';
  if(grantsGear&&(!wreckReady()||!isWreckRefit(refit)))return false;

  const prior = state;
  const wreck = grantsGear ? fittedWreck(refit) : null;
  const priceYuan=product==='expedition'?(hasDirectSupply()?4:6):product==='directSupply'?(state.dutyOwned?16:18):(state.dutyOwned?16:hasDirectSupply()?4:22);
  const order = nativeOrder(product,priceYuan,wreck?{refit}:{});
  state = {...state,orders:[order,...state.orders]};
  if (wreck) Object.assign(state,{dutyOwned:true,wreck});
  if (save()) return true;
  state = prior;
  return false;
}

function claimExpeditionRefit(refit) {
  if (!state.dutyOwned || state.stage < nativeProducts.expedition.stage || !wreckReady() ||
      !isWreckRefit(refit) || wreckProgress().refit) return false;
  return saveWreck(fittedWreck(refit));
}

function claimDirectSupply() {
  if (!hasDirectSupply()) return false;
  const {offer} = assessVideoSupply();
  if (!offer?.directAvailable) return false;
  ad = offer;
  return settleNativeVideo(true, offer.watch, {direct:true});
}

const requestBeforeCommerce = nativeGame.request;
nativeGame.request = (action,value) => {
  if (action === 'purchase' || action === 'directSupply') {
    if (ad || wreckBattle) return false;
    return action === 'purchase' ? purchaseNativeProduct(value) : claimDirectSupply();
  }
  if (action === 'claimExpeditionRefit') return claimExpeditionRefit(value);
  return requestBeforeCommerce(action,value);
};

const snapshotBeforeCommerce=nativeGame.snapshot;
nativeGame.snapshot=()=>{
  const data=JSON.parse(snapshotBeforeCommerce());
  data.upgradeGold=upgradeGoldQuote();
  return JSON.stringify(data);
};
