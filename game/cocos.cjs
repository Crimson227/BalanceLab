// Desktop Web build SHA256 0172e96a4147a5de84d3d57cb6d7ab09426dba8a63e1f6634c29192ca078e99a
// Cocos bundle iterator bridge, CFG and extracted prototype methods
const s = { nsp1: 5.39, nsp2: 0.4, bodyRadius: 14.8, msl: 42 };
function a(xs) {
  const it = xs[Symbol.iterator]();
  return () => it.next();
}
class World {}
const t = World.prototype;
((t.updateScale = function (t) {
  ((t.sc = Math.min(6, 1 + (t.tl - 2) / 106)),
    (t.scang = 0.13 + 0.87 * Math.pow((7 - t.sc) / 6, 2)),
    (t.ssp = s.nsp1 + s.nsp2 * t.sc),
    (t.fsp = t.ssp + 0.1));
}),
  (t.bodyLength = function (t) {
    return (t.tl + 0.4) * s.msl;
  }),
  (t.radius = function (t) {
    return s.bodyRadius * t.sc;
  }));
t.eat = function () {
  for (
    var t,
      i = this,
      e = function () {
        var e = t.value;
        if (!e.alive) return 1;
        var s = 0.98 * i.radius(e) + 14;
        i.forEachSectorNear(
          e.x,
          e.y,
          s,
          function (t) {
            for (var s, r = a(t.foods); !(s = r()).done;) {
              var n = s.value;
              if (n.alive) {
                var o = n.x - e.x,
                  h = n.y - e.y,
                  l = 0.98 * i.radius(e) + n.sz;
                if (o * o + h * h < l * l) {
                  var v;
                  if (
                    ((n.alive = !1),
                    n.drop || (n.respawnAt = i.time + 15 + 28 * i.rand()),
                    (e.tl += n.val),
                    (e.eatPulse = Math.min(1, e.eatPulse + (n.drop ? 0.85 : 0.45))),
                    e.player)
                  )
                    (n.drop && i.playerEatBurst++, null == (v = i.sfx) || v.eat(n.drop));
                  (i.updateScale(e),
                    i.eatFx.push({
                      x: n.x,
                      y: n.y,
                      tx: e.x,
                      ty: e.y,
                      f: 0,
                      cv: n.cv,
                      sz: n.sz,
                      snake: e,
                    }));
                }
              }
            }
          },
          e.player,
        );
      },
      s = a(this.snakes);
    !(t = s()).done;
  )
    e();
};
module.exports = World;
