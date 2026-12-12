// HTML SHA256 d3ba6248516eb7afd38f03e89f433d55726d98e22d3fe51b2b732571378c18d3
const CFG={nsp1:5.39,nsp2:0.4,bodyRadius:14.8,foodValuePerSize:0.0026};
module.exports=class World {
      updateScale(s) {
        s.sc = Math.min(6, 1 + (s.tl - 2) / 106);
        s.scang = 0.13 + 0.87 * Math.pow((7 - s.sc) / 6, 2);
        s.ssp = CFG.nsp1 + CFG.nsp2 * s.sc;
        s.fsp = s.ssp + 0.1;
      }

      radius(s) { return CFG.bodyRadius * s.sc; }
      eat() {
        for (const s of this.snakes) {
          if (!s.alive) continue;
          const reach = this.radius(s) * 0.98 + 14;
          this.forEachSectorNear(s.x, s.y, reach, sec => {
            for (const f of sec.foods) {
              if (!f.alive) continue;
              const dx = f.x - s.x;
              const dy = f.y - s.y;
              const r = this.radius(s) * 0.98 + f.sz;
              if (dx * dx + dy * dy < r * r) {
                f.alive = false;
                if (!f.drop) f.respawnAt = this.time + 15 + Math.random() * 28;
                s.tl += f.val * (s.player ? 1 : 0.65);
                s.eatPulse = Math.min(1, s.eatPulse + (f.drop ? 0.85 : 0.45));
                if (s.player) {
                  if (f.drop) this.playerEatBurst++;
                  this.sfx?.eat(f.drop);
                }
                this.updateScale(s);
                this.eatFx.push({ x: f.x, y: f.y, tx: s.x, ty: s.y, f: 0, cv: f.cv, sz: f.sz, snake: s });
              }
            }
          }, s.player);
}
}}
